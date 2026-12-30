from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app

FIXTURES = Path(__file__).parent.parent / "fixtures"


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setenv("CONTENT_DIR", str(FIXTURES))
    monkeypatch.delenv("SHOW_PLACEHOLDERS", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    with TestClient(app) as test_client:
        yield test_client


def test_health(client: TestClient) -> None:
    assert client.get("/api/health").json() == {"status": "ok"}


def test_lists_published_posts_newest_first(client: TestClient) -> None:
    posts = client.get("/api/posts").json()
    assert [post["slug"] for post in posts] == ["newer-post", "older-post"]
    assert posts[0]["published_at"] == "2026-06-20"
    assert "body_markdown" not in posts[0]


def test_samples_are_only_served_when_asked_for(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("SHOW_PLACEHOLDERS", "1")
    posts = client.get("/api/posts").json()
    assert [post["slug"] for post in posts] == ["sample-post", "newer-post", "older-post"]


def test_reads_one_post_and_the_one_below_it(client: TestClient) -> None:
    newer = client.get("/api/posts/newer-post").json()
    assert newer["body_markdown"].startswith("Newer body.")
    assert newer["older"]["slug"] == "older-post"
    assert "body_markdown" not in newer["older"]
    assert client.get("/api/posts/older-post").json()["older"] is None


@pytest.mark.parametrize("slug", ["missing", "draft-post", "sample-post"])
def test_unknown_draft_and_sample_posts_are_404(client: TestClient, slug: str) -> None:
    assert client.get(f"/api/posts/{slug}").status_code == 404


def test_asks_the_stack(client: TestClient) -> None:
    result = client.get("/api/ask", params={"q": "How do agents work?"}).json()
    assert result["question"] == "How do agents work?"
    assert result["matches"][0]["slug"] == "newer-post"


@pytest.mark.parametrize("question", ["", "x" * 201])
def test_refuses_empty_and_very_long_questions(client: TestClient, question: str) -> None:
    assert client.get("/api/ask", params={"q": question}).status_code == 422


def test_reads_the_profile(client: TestClient) -> None:
    profile = client.get("/api/profile").json()
    assert profile["name"] == "Test Person"
    assert "[" not in str(profile["links"][0])
