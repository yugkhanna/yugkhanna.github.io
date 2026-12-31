"""Real runs of the agent, saved so that suggested questions cost nothing to show."""

from collections.abc import Iterator
from pathlib import Path

from app.models import Event, RecordedRun, ReplayEvent


def load_run(question: str, runs_dir: Path) -> RecordedRun | None:
    """The saved run for exactly this question, if there is one."""
    wanted = question.strip().casefold()
    for path in sorted(runs_dir.glob("*.json")):
        run = RecordedRun.model_validate_json(path.read_text(encoding="utf-8"))
        if run.question.strip().casefold() == wanted:
            return run
    return None


def replay(run: RecordedRun) -> Iterator[Event]:
    yield ReplayEvent(recorded_at=run.recorded_at)
    yield from run.events
