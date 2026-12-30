from datetime import date

import pytest

from app.ask import ask
from app.config import DEFAULT_CONTENT_DIR
from app.models import Post
from app.posts import load_posts


def make_post(slug: str, title: str, tags: list[str], body: str = "") -> Post:
    return Post(
        slug=slug,
        title=title,
        summary="",
        answer=f"Answer from {slug}",
        published_at=date(2026, 1, 1),
        topic="agents",
        program="ask",
        tags=tags,
        suggestion=None,
        sample=False,
        reading_minutes=1,
        body_markdown=body,
    )


POSTS = [
    make_post("tests", "Reading a failing build", ["testing", "ci"]),
    make_post("agents", "When to stop", ["agents", "safety"], body="Agents run tests too."),
]


def test_best_match_comes_first_and_shares_add_up() -> None:
    matches = ask("How do you keep agents safe during tests?", POSTS).matches
    assert [match.slug for match in matches] == ["agents", "tests"]
    assert matches[0].answer == "Answer from agents"
    assert sum(match.share for match in matches) == pytest.approx(1, abs=0.001)


def test_a_related_word_beats_a_mention_in_the_text() -> None:
    assert [match.slug for match in ask("tests", POSTS).matches] == ["tests", "agents"]


def test_plurals_match() -> None:
    assert ask("one agent", POSTS).matches[0].slug == "agents"


@pytest.mark.parametrize("question", ["", "???", "how do you do it", "sourdough"])
def test_no_match(question: str) -> None:
    assert ask(question, POSTS).matches == []


def test_a_very_long_question_does_not_overflow() -> None:
    tags = [f"word{number}" for number in range(2000)]
    matches = ask(" ".join(tags), [make_post("long", "Long", tags), *POSTS]).matches
    assert [match.slug for match in matches] == ["long"]


def test_every_suggested_question_finds_its_own_post() -> None:
    posts = load_posts(DEFAULT_CONTENT_DIR / "posts", include_samples=True)
    for post in posts:
        if post.suggestion:
            assert ask(post.suggestion.question, posts).matches[0].slug == post.slug
