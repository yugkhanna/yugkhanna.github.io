"""Saves a real run of the agent, to replay for a question that the site suggests.

    uv run python -m scripts.record_run https://yugkhanna-dev.vercel.app "How was this built?" name

Writes content/runs/name.json. Read the answer before you commit it. Record it again when the
posts it read have changed, after deleting the old file and deploying without it.
"""

import json
import sys
from datetime import UTC, datetime

import httpx2

from app.config import DEFAULT_CONTENT_DIR
from app.models import RecordedRun


def main(site: str, question: str, name: str) -> None:
    response = httpx2.post(f"{site}/api/agent/ask", json={"question": question}, timeout=90)
    response.raise_for_status()
    events = [json.loads(line) for line in response.text.splitlines()]
    if not events or events[0]["type"] == "replay" or events[-1]["type"] != "usage":
        sys.exit(f"Not a finished live run: {events[:1] + events[-1:]}")
    run = RecordedRun(question=question, recorded_at=datetime.now(UTC).date(), events=events)
    path = DEFAULT_CONTENT_DIR / "runs" / f"{name}.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(run.model_dump_json(indent=2) + "\n", encoding="utf-8")
    print(f"Saved {path}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
