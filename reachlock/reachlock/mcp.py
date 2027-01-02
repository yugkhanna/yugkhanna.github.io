"""Talk to an MCP server over stdio and use every tool it offers."""

from __future__ import annotations

import contextlib
import json
import os
import queue
import signal
import subprocess
import threading
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

Json = dict[str, Any]
OUTCOMES = ["ok", "reached", "error", "no answer", "not called"]  # best first


def _together(one: Json, other: Json) -> Json:
    """What both schemas ask for."""
    both = {**one, **other}
    # Somebody else wrote these, and older schemas have `required: true` here.
    needed = [x["required"] for x in (one, other) if isinstance(x.get("required"), list)]
    both["required"] = [x for names in needed for x in names]
    both["properties"] = {}
    for part in (one, other):
        if isinstance(part.get("properties"), dict):
            both["properties"] |= part["properties"]
    if not both["properties"]:
        del both["properties"]
    return both


def _whole(schema: Any, top: Any) -> Json:
    """With the shared definition that a schema points to, if it does."""
    for _ in range(6):
        if not isinstance(schema, dict) or not isinstance(at := schema.get("$ref"), str):
            break
        found: Any = top
        for step in at.removeprefix("#").strip("/").split("/"):
            found = found.get(step.replace("~1", "/").replace("~0", "~")) if found else None
            found = found if isinstance(found, dict) else None
        schema = _together(found or {}, {k: v for k, v in schema.items() if k != "$ref"})
    return schema if isinstance(schema, dict) else {}


def make_argument(schema: Any, name: str = "", depth: int = 0, top: Any = None) -> Any:
    """A plausible value for an argument, from its schema."""
    if not isinstance(schema, dict) or depth > 6:
        return "test"
    top = top or schema
    schema = _whole(schema, top)
    for key in ("const", "default"):
        if key in schema:
            return schema[key]
    if schema.get("examples"):
        return schema["examples"][0]
    if schema.get("enum"):
        return schema["enum"][0]
    for key in ("anyOf", "oneOf", "allOf"):
        if schema.get(key):
            # The first choice, or all of them for allOf, added to what the schema already says.
            parts = [x for x in schema[key] if x != {"type": "null"}]
            both = {k: v for k, v in schema.items() if k != key}
            for part in parts if key == "allOf" else parts[:1]:
                both = _together(both, _whole(part, top))
            return make_argument(both, name, depth + 1, top)
    kind = schema.get("type")
    if isinstance(kind, list):
        kind = next((x for x in kind if x != "null"), None)
    if kind == "object" or "properties" in schema:
        # Somebody else wrote these, so they can be anything.
        needed, all_of_them = schema.get("required"), schema.get("properties")
        if not isinstance(needed, list) or not isinstance(all_of_them, dict):
            return {}
        return {
            key: make_argument(value, key, depth + 1, top)
            for key, value in all_of_them.items()
            if key in needed
        }
    if kind == "array":
        count = min(20, max(1, schema.get("minItems", 1)))
        return [make_argument(schema.get("items", {}), name, depth + 1, top)] * count
    if kind in ("number", "integer"):
        return schema.get("minimum", 1)
    if kind == "boolean":
        return True
    name = name.lower()
    if "url" in name or "uri" in name:
        return "https://example.com/"
    if "path" in name or "file" in name:
        return "notes.txt"
    if "date" in name or "time" in name:
        return "2027-01-01T00:00:00Z"
    if schema.get("format") == "uuid" or name.endswith("_id") or name == "id":
        return "00000000-0000-4000-8000-000000000000"
    return "test"


class Server:
    def __init__(self, command: list[str], keep_open: tuple[int, ...] = ()) -> None:
        self.process = subprocess.Popen(
            command,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
            pass_fds=keep_open,
        )
        self.replies: queue.Queue[Json] = queue.Queue()
        self.count = 0
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self) -> None:
        stdout = self.process.stdout
        assert stdout
        # No line of a well-meaning server is longer than this.
        for line in iter(lambda: stdout.readline(1 << 25), b""):
            # Some servers print ordinary text on the same stream.
            with contextlib.suppress(ValueError):
                reply = json.loads(line)
                if isinstance(reply, dict):
                    self.replies.put(reply)

    def send(self, message: Json) -> bool:
        assert self.process.stdin
        try:
            self.process.stdin.write(json.dumps({"jsonrpc": "2.0", **message}).encode() + b"\n")
            self.process.stdin.flush()
        except OSError:
            return False
        return True

    def ask(self, method: str, params: Json, seconds: float) -> Json | None:
        self.count += 1
        number = self.count
        if not self.send({"id": number, "method": method, "params": params}):
            return None
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline:
            try:
                reply = self.replies.get(timeout=0.1)
            except queue.Empty:
                if self.process.poll() is not None:
                    return None
                continue
            if reply.get("id") == number and "method" not in reply:
                return reply
        return None

    def finish(self, seconds: float) -> bool:
        """Ask it to stop, the way a client does: first by closing its input, then by a signal. It
        gets a moment each time. Returns whether it stopped."""
        assert self.process.stdin
        with contextlib.suppress(OSError):
            self.process.stdin.close()
        with contextlib.suppress(subprocess.TimeoutExpired):
            self.process.wait(seconds)
            return True
        # Our child is strace, and the server is the child of that.
        for about in Path("/proc").glob("[0-9]*/stat"):
            with contextlib.suppress(OSError):
                parent = about.read_text(errors="replace").rpartition(")")[2].split()[1]
                if int(parent) == self.process.pid:
                    os.kill(int(about.parent.name), signal.SIGTERM)
        try:
            self.process.wait(2 * seconds)
        except subprocess.TimeoutExpired:
            return False
        return True

    def close(self) -> None:
        self.process.kill()
        self.process.wait()


def exercise(
    command: list[str],
    calls: dict[str, list[Json]] | None = None,
    seconds_per_call: float = 3,
    total_seconds: float = 300,
    quiet_seconds: float = 2,
    lookups: Callable[[], int] = lambda: 0,
    keep_open: tuple[int, ...] = (),
    then: Callable[[], None] = lambda: None,
) -> Json:
    """Start a server, list its tools and call each one.

    A call is "ok", or "reached" when it failed but got as far as looking up an address, which is
    all that a recording against a fake internet can hope for from most tools.
    """
    server = Server(command, keep_open)
    then()
    result: Json = {"started": False, "complete": False, "tools": [], "calls": {}}
    try:
        hello = server.ask(
            "initialize",
            {
                "protocolVersion": "2025-06-18",
                "capabilities": {},
                "clientInfo": {"name": "reachlock", "version": "1"},
            },
            30,
        )
        if not hello or "result" not in hello:
            return result
        result["started"] = True
        server.send({"method": "notifications/initialized"})
        # A long list comes in pages. A page that never arrives would hide its tools.
        deadline = time.monotonic() + total_seconds
        cursor, pages = None, 0
        while pages == 0 or cursor:
            listed = server.ask("tools/list", {"cursor": cursor} if cursor else {}, 15)
            pages += 1
            late = time.monotonic() > deadline or pages > 50
            if not listed or "result" not in listed or late:
                return result
            result["tools"] += listed["result"].get("tools", [])
            cursor = listed["result"].get("nextCursor")
        complete = True
        for tool in result["tools"]:
            tries = (calls or {}).get(tool["name"]) or [
                make_argument({**(tool.get("inputSchema") or {}), "type": "object"})
            ]
            best = "not called"
            for arguments in tries:
                # A server that has stopped can't be used any more.
                if time.monotonic() > deadline or server.process.poll() is not None:
                    complete = False
                    break
                before = lookups()
                reply = server.ask(
                    "tools/call", {"name": tool["name"], "arguments": arguments}, seconds_per_call
                )
                failed = reply is None or "error" in reply
                if reply and not failed and not (reply.get("result") or {}).get("isError"):
                    outcome = "ok"
                elif lookups() > before:
                    outcome = "reached"
                else:
                    outcome = "no answer" if reply is None else "error"
                best = min(best, outcome, key=OUTCOMES.index)
            result["calls"][tool["name"]] = best
        # Some tools go on after they have answered.
        time.sleep(quiet_seconds)
        # If it stopped during the last call, the recording may have stopped half way too.
        result["complete"] = complete and server.process.poll() is None
        result["stopped"] = server.finish(quiet_seconds)
    finally:
        server.close()
    return result
