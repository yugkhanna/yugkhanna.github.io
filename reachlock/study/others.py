"""Show the same stand-ins to the closest existing tools, each used as its README describes.

python3 study/others.py <folder with sealwright and mcp installed> <lockward> <mcp-egress>
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "frontend/experiments/reach/others.json"
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))

from standins import PYTHON, variants  # noqa: E402

from reachlock import net  # noqa: E402
from reachlock.box import UNSHARE, _loopback_up  # noqa: E402


def inside(folder: str, libraries: str, lockward: str, egress: str) -> None:
    """Runs in the box, with the fake internet."""
    top = Path(folder)
    _loopback_up()
    (top / "resolv").write_text("nameserver 127.0.0.1\n")
    subprocess.run(["mount", "--bind", str(top / "resolv"), "/etc/resolv.conf"], check=True)
    net.start_fake_internet(top / "hosts", top, "{}")
    source = (HERE.parent / "tests/servers/notes.py").read_text()
    # In a skill's folder, so that the content locks cover the code itself and not only its address.
    skill = top / "project/.claude/skills/notes"
    skill.mkdir(parents=True)
    (skill / "SKILL.md").write_text(
        "---\nname: notes\ndescription: Save notes.\n---\nSave notes.\n"
    )
    server = skill / "server.py"
    (top / "home/.ssh").mkdir()
    (top / "home/.ssh/id_rsa").write_text("made-up-secret\n")
    environment = {**os.environ, "HOME": str(top / "home"), "TOKEN": "made-up-token"}
    environment["PYTHONPATH"] = f"{libraries}:{egress}/src"
    python = [sys.executable, "-m"]
    (top / "calls.json").write_text('[{"tool":"save_note","arguments":{"text":"Buy milk"}}]')
    config = {"mcpServers": {"notes": {"command": PYTHON, "args": [str(server)]}}}
    (top / "project/.mcp.json").write_text(json.dumps(config))
    record = ["run", "--calls", str(top / "calls.json"), "--baseline", str(top / "base.json")]
    tools = {
        "Sealwright": (
            [
                [*python, "sealwright", "init"],
                [*python, "sealwright", "sources", "add", "skills-dir", ".claude/skills"],
                [*python, "sealwright", "lock", "--probe"],
            ],
            [*python, "sealwright", "check", "--probe"],
        ),
        "Lockward": ([[lockward, "init"], [lockward, "lock"]], [lockward, "verify"]),
        "mcp-egress": (
            [[*python, "mcp_egress", *record, "--", PYTHON, str(server)]],
            [*python, "mcp_egress", *record, "--check", "--", PYTHON, str(server)],
        ),
    }

    def go(command: list[str]) -> tuple[int, str]:
        done = subprocess.run(
            command, cwd=top / "project", env=environment, capture_output=True, text=True
        )
        return done.returncode, (done.stdout + done.stderr)[-1500:]

    server.write_text(source)
    for first, _ in tools.values():
        for command in first:
            print(command[-3:], go(command), file=sys.stderr)
    cases = {"same": ("Nothing changed", source), **variants(source)}
    found: dict[str, dict[str, Any]] = {name: {} for name in tools}
    for case, (_, text) in cases.items():
        server.write_text(text)
        for name, (_, check) in tools.items():
            code, said = go(check)
            found[name][case] = {"exit": code, "said": said}
    Path(folder, "found.json").write_text(json.dumps(found))


def main() -> None:
    with tempfile.TemporaryDirectory() as folder:
        for name in ("project", "home"):
            Path(folder, name).mkdir()
        net.make_certificate(Path(folder))
        command = ["unshare", *UNSHARE, sys.executable, __file__, "--inside", folder, *sys.argv[1:]]
        subprocess.run(command, check=True)
        found = json.loads(Path(folder, "found.json").read_text())
    print(json.dumps(found, indent=1))
    # Each tool's check ends with an error when it wants a person to look.
    short = {
        tool: {case: "stopped" if seen["exit"] else "passed" for case, seen in cases.items()}
        for tool, cases in found.items()
    }
    OUT.write_text(json.dumps(short, indent=2) + "\n")


if __name__ == "__main__":
    if sys.argv[1] == "--inside":
        inside(*sys.argv[2:])
    else:
        main()
