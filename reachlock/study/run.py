"""Record the releases in releases.json, and compare each one with all the releases before it.

Run it as a user with nothing worth reading, because it runs other people's code:

    setpriv --reuid 65534 --regid 65534 --clear-groups python3 study/run.py /tmp/study

Then, as yourself, add --compare to read the recordings and write the results.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from reachlock.box import record  # noqa: E402
from reachlock.powers import Powers  # noqa: E402
from reachlock.room import BoxError  # noqa: E402

# Beside the article's other experiments, so that its visuals can read it.
OUT = HERE.parents[1] / "frontend/experiments/reach/updates.json"
SERVERS: dict[str, Any] = json.loads((HERE / "servers.json").read_text())


# A browser starts through several files and looks around the machine a lot. Where one ran, these
# lines are about the browser of the test machine, and count as one.
STARTS_BROWSER = re.compile(r"run .*(browser|chrome)")
BROWSER = re.compile(r"read /(usr/bin|opt/pw-browsers|etc/opt/chrome|sys|dev/dri)(/|$|_)")


def fingerprint(folder: Path) -> str:
    total = hashlib.sha256()
    for file in sorted(folder.rglob("*")):
        if file.is_file() and file.name != ".package-lock.json":
            total.update(str(file.relative_to(folder)).encode() + file.read_bytes())
    return total.hexdigest()


def one(package: str, version: str, before: str, root: Path, repeat: int = 1) -> None:
    saved = root / "recordings" / re.sub(r"[/@]", "_", package) / f"{version}.{repeat}.json"
    if saved.exists() and json.loads(saved.read_text()).get("complete"):
        return
    unfinished = saved.with_suffix(".part")
    saved.parent.mkdir(parents=True, exist_ok=True)
    folder = root / "code" / f"{re.sub(r'[/@]', '_', package)}-{version}-{repeat}"
    shutil.rmtree(folder, ignore_errors=True)  # Left behind by a run that was stopped.
    folder.mkdir(parents=True)
    about = SERVERS[package]
    try:
        (folder / "package.json").write_text("{}")
        # --before rebuilds the release as it was, with the dependencies of that day.
        # --ignore-scripts keeps the install itself from running anything outside the box.
        install = ["npm", "install", "--ignore-scripts", "--no-audit", "--no-fund", "--silent"]
        home = {"PATH": os.environ["PATH"], "HOME": str(root / "npm")}
        home |= {k: v for k, v in os.environ.items() if k.lower().endswith("_proxy") or "CA" in k}
        subprocess.run(
            [*install, f"--before={before}", f"{package}@{version}"],
            cwd=folder, env=home, check=True, timeout=300,
        )  # fmt: skip
        modules = folder / "node_modules"
        main = json.loads((modules / package / "package.json").read_text())["bin"]
        main = main if isinstance(main, str) else next(iter(main.values()))
        entry: dict[str, Any] = {"package": package, "version": version, "before": before}
        for arguments in (about.get("args", []), about.get("other_args")):
            if arguments is None:
                continue
            powers, seen = record(
                ["node", str(modules / package / main), *arguments],
                str(folder),
                about.get("calls"),
                # For the browser of the test machine, which would otherwise choose its own home.
                extra={"CHROMIUM_KEEP_HOME": "1", **about.get("env", {})},
                fake_reply=about.get("reply", "{}"),
            )
            if seen["tools"]:
                break
        entry |= {"content": fingerprint(modules), "powers": powers.as_dict()}
        entry |= {x: seen[x] for x in ("complete", "tools", "calls")}
        unfinished.write_text(json.dumps(entry))
        unfinished.replace(saved)
        print(package, version, len(seen["tools"]), sorted(powers.hosts), flush=True)
    except (subprocess.SubprocessError, BoxError, OSError) as error:
        print("failed", package, version, error, flush=True)
    finally:
        shutil.rmtree(folder, ignore_errors=True)


def load(root: Path, package: str, version: str, repeat: int) -> dict[str, Any] | None:
    file = root / "recordings" / re.sub(r"[/@]", "_", package) / f"{version}.{repeat}.json"
    found = json.loads(file.read_text()) if file.exists() else None
    # No tools, or some that were never used, means the recording failed. It would look harmless.
    return found if found and found["tools"] and found.get("complete") else None


def lines(recording: dict[str, Any]) -> set[str]:
    found = Powers.from_dict(recording["powers"]).lines()
    if not any(STARTS_BROWSER.match(x) for x in found):
        return found
    return {"run a browser" if STARTS_BROWSER.match(x) or BROWSER.match(x) else x for x in found}


def compare(root: Path) -> dict[str, Any]:
    """Something counts as new when both recordings of a release show it, and no earlier one did."""
    servers, totals = [], {"updates": 0, "files": 0, "tools": 0, "powers": 0}
    answered = {"ok": 0, "reached": 0, "all": 0}
    steady = {"same": 0, "recorded_twice": 0}
    for package in SERVERS:
        releases: list[dict[str, Any]] = []
        before: dict[str, Any] | None = None
        known: set[str] = set()
        for name, version, day in json.loads((HERE / "releases.json").read_text()):
            if name != package:
                continue
            now, again = (load(root, package, version, i) for i in (1, 2))
            if not now or not again:
                releases.append({"version": version, "day": day[:10], "recorded": False})
                continue
            both = lines(now) & lines(again)
            steady["recorded_twice"] += 1
            steady["same"] += lines(now) == lines(again)
            now["tools"] = {tool["name"]: tool for tool in now["tools"]}
            outcomes = list(now["calls"].values())
            item = {"version": version, "day": day[:10], "recorded": True}
            item |= {"tools": len(now["tools"]), "powers": sorted(both)}
            answered["ok"] += outcomes.count("ok")
            answered["reached"] += outcomes.count("reached")
            answered["all"] += len(now["tools"])
            if before:
                old, new = before["tools"], now["tools"]
                changes = {
                    "files": now["content"] != before["content"],
                    "added": sorted(new.keys() - old.keys()),
                    "removed": sorted(old.keys() - new.keys()),
                    "reworded": sorted(k for k, v in new.items() if old.get(k, v) != v),
                    "new": sorted(both - known),
                }
                item |= changes
                totals["updates"] += 1
                totals["files"] += bool(changes["files"])
                totals["tools"] += old != new
                totals["powers"] += bool(changes["new"])
            known |= lines(now) | lines(again)
            before = now
            releases.append(item)
        servers.append({"package": package, "releases": releases})
    return {"totals": totals, "calls": answered, "steady": steady, "servers": servers}


def main() -> None:
    root = Path(sys.argv[1]).resolve()
    if "--compare" in sys.argv:
        result = compare(root)
        if not result["totals"]["updates"]:
            sys.exit(f"{root} holds no recordings to compare")
        OUT.write_text(json.dumps(result, indent=1) + "\n")
        print(result["totals"], result["calls"])
        return
    jobs = json.loads((HERE / "releases.json").read_text())
    with ThreadPoolExecutor(int(os.environ.get("AT_ONCE", "2"))) as pool:
        for repeat in (1, 2):
            list(pool.map(lambda job, i=repeat: one(job[0], job[1], job[2], root, i), jobs))


if __name__ == "__main__":
    main()
