from app.config import DEFAULT_CONTENT_DIR
from app.models import RecordedRun, StepEvent, UsageEvent
from app.posts import load_posts


def test_saved_runs_only_name_published_posts() -> None:
    slugs = {post.slug for post in load_posts(DEFAULT_CONTENT_DIR / "posts")}
    for path in (DEFAULT_CONTENT_DIR / "runs").glob("*.json"):
        run = RecordedRun.model_validate_json(path.read_text(encoding="utf-8"))
        named = [
            ref.slug
            for event in run.events
            if not isinstance(event, UsageEvent)
            for ref in event.posts
        ]
        assert set(named) <= slugs, path.name
        assert any(isinstance(event, StepEvent) for event in run.events), path.name
