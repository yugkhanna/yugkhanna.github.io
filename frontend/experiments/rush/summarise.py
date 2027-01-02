"""Turn the recordings of real.py into measured.json, and print them.

python3 summarise.py <folder of recordings>
"""

import json
import statistics
import sys
from pathlib import Path


def summary(file: Path) -> dict[str, object]:
    run = json.loads(file.read_text())
    settings = run["settings"]
    before, during, after = (float(x) for x in settings["phases"].split(","))
    end = before + during + after
    minutes = []
    for start in range(0, int(end), 60):
        done = [x for x in run["steps"] if start <= x["asked"] + x["took"] < start + 60]
        # The text that the server had already seen. The newest 250 words are always new.
        seen = sum(x["tokens"] - 250 for x in done if x["step"])
        minutes.append(
            {
                "seconds": round(statistics.mean(x["took"] for x in done), 2) if done else None,
                "kept": round(sum(x["kept"] for x in done) / seen, 2) if seen else None,
                "steps": len(done),
            }
        )
    waits = {}
    for group, members in (
        ("cheat", lambda team: team < settings["cheats"]),
        ("others", lambda team: team >= settings["cheats"]),
    ):
        late = [x for x in run["agents"] if members(x["team"]) and x["arrived"] >= before]
        # Whoever is still at the entrance has waited as well.
        waited = [
            (x["entered"] if x["entered"] >= 0 else end)
            - x["arrived"]
            + x.get("again", 0)
            + (end - x["sent_back"] if "sent_back" in x else 0)
            for x in late
        ]
        waits[group] = round(statistics.mean(waited), 1) if waited else None
    keys = ("rule", "cheats", "fake", "places", "seed", "rate", "rush", "phases")
    return {k: settings.get(k, False) for k in keys} | {"waits": waits, "minutes": minutes}


def main() -> None:
    runs = [summary(x) for x in sorted(Path(sys.argv[1]).glob("*.json"))]
    words = json.dumps({"runs": runs}, indent=1) + "\n"
    Path(__file__).with_name("measured.json").write_text(words)
    for run in runs:
        print(run["rule"], run["cheats"], run["seed"], run["waits"])
        print("  ", *(f"{m['seconds']}/{m['kept']}/{m['steps']}" for m in run["minutes"]))


if __name__ == "__main__":
    main()
