"""reachlock record | check | run"""

from __future__ import annotations

import argparse
import json
import os
import signal
import sys
from pathlib import Path
from typing import Any

from .box import hold, record, writable
from .powers import Powers, is_inside, new_powers, show
from .room import BoxError, steps


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="reachlock", description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for name, text in (
        ("record", "watch a tool in the box, and write down what it reaches for"),
        ("check", "record again, and fail if it reaches for anything new"),
        ("run", "run the tool for real, held to its list"),
    ):
        one = commands.add_parser(name, help=text)
        one.add_argument("--lock", type=Path, default=Path("reach.lock"))
        one.add_argument("--code", default=".", help="the folder that holds the tool's own code")
        one.add_argument("--env", action="append", default=[], metavar="NAME")
        if name == "run":
            one.add_argument("--work", help="a folder it may change, instead of an empty one")
            one.add_argument(
                "--private",
                action="append",
                default=[],
                metavar="HOST",
                help="a listed host that is on your own network",
            )
        else:
            one.add_argument("--calls", type=Path, help="JSON: a list of arguments for each tool")
        one.add_argument("command", nargs="+")
    return parser


def _watch(options: argparse.Namespace) -> tuple[Powers, set[str]]:
    """What the tool reached for, and the names of its tools that did nothing in the recording."""
    calls: Any = json.loads(options.calls.read_text()) if options.calls else None
    powers, result = record(options.command, options.code, calls, options.env)
    # An empty list would look like a harmless tool, so a failed recording is never accepted.
    if not result["tools"]:
        raise BoxError("the server listed no tools, so this recording can't be trusted")
    if not result["complete"]:
        raise BoxError("not every tool was listed and called, so this recording can't be trusted")
    untested = {name for name, x in result["calls"].items() if x not in ("ok", "reached")}
    if not result["stopped"]:
        # What it does later, on its way out, isn't in the recording.
        untested.add("(stopping, which took too long)")
    print(f"{len(result['tools'])} tools, {len(untested)} of them did nothing that could be seen")
    return powers, untested


def main() -> int:
    options = _parser().parse_args()
    for stop in (
        signal.SIGTERM,
        signal.SIGHUP,
        signal.SIGINT,
    ):  # So that what it made in /tmp goes too.
        signal.signal(stop, lambda *_: sys.exit(143))
    try:
        if options.action == "record":
            powers, untested = _watch(options)
            # Big programs such as browsers don't do the same thing every time.
            again, still = _watch(options)
            for kind, names in vars(again).items():
                getattr(powers, kind).update(names)
            untested &= still
            text = {"version": 1, **powers.as_dict(), "untested": sorted(untested)}
            options.lock.write_text(json.dumps(text, indent=2) + "\n")
            lines = sorted(powers.lines()) + [f"untested {x}" for x in sorted(untested)]
            print(*map(show, lines), sep="\n")
            if untested:
                print("Nobody knows yet what the untested ones reach for. --calls can help.")
            return 0
        approved = json.loads(options.lock.read_text())
        locked = Powers.from_dict(approved)
        if options.action == "run":
            may_change = writable(locked, options.work)
            # Also where the links to it lie, as the tool could point one of those elsewhere.
            links, end = steps(os.path.abspath(options.lock))
            places = [end, *(place for place, _ in links)]
            if any(is_inside(x, folder) for x in places for folder in may_change):
                raise BoxError(
                    "the tool could change its own list. Move the list or the work folder"
                )
            return hold(
                options.command,
                options.code,
                locked,
                options.work,
                options.env,
                private=options.private,
            )
        powers, untested = _watch(options)
        fresh = new_powers(locked, powers)
        fresh += [f"untested {x}" for x in sorted(untested - set(approved.get("untested", [])))]
    except (BoxError, OSError, ValueError) as error:
        print(f"reachlock: {error}", file=sys.stderr)
        return 2
    if fresh:
        print("New since you approved it:", *map(show, fresh), sep="\n  ")
        return 1
    print("Nothing new")
    return 0


if __name__ == "__main__":
    sys.exit(main())
