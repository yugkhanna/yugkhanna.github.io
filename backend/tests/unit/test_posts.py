from datetime import date

import pytest

from app.config import DEFAULT_CONTENT_DIR
from app.posts import InvalidPostError, load_posts, parse_post

FRONT_MATTER = "---\ntitle: T\nsummary: S\npublished_at: 2026-01-02\n---\n"


def test_parses_front_matter_and_body() -> None:
    _, post = parse_post("a-post", FRONT_MATTER + "Hello\n\n---\n\nworld")
    assert post.slug == "a-post"
    assert post.published_at == date(2026, 1, 2)
    assert post.tags == []
    assert post.body_markdown == "Hello\n\n---\n\nworld"


@pytest.mark.parametrize(("words", "minutes"), [(0, 1), (200, 1), (201, 2)])
def test_reading_time_rounds_up(words: int, minutes: int) -> None:
    _, post = parse_post("a-post", FRONT_MATTER + "word " * words)
    assert post.reading_minutes == minutes


@pytest.mark.parametrize(
    "text",
    [
        "",
        "No front matter",
        "---\ntitle: never closed",
        "---\ntitle: missing the rest\n---\n",
        "---\ntitle: [bad yaml\n---\n",
        FRONT_MATTER.replace("summary: S", "summary: S\ntypo: x"),
    ],
)
def test_rejects_bad_front_matter(text: str) -> None:
    with pytest.raises(InvalidPostError, match="bad-post"):
        parse_post("bad-post", text)


def test_every_real_post_is_valid() -> None:
    load_posts(DEFAULT_CONTENT_DIR / "posts")
