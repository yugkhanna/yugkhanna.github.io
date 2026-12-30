from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app

FIXTURES = Path(__file__).parent.parent / "fixtures"


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setenv("CONTENT_DIR", str(FIXTURES))
    with TestClient(app) as test_client:
        yield test_client


def test_health(client: TestClient) -> None:
    assert client.get("/api/health").json() == {"status": "ok"}


def test_lists_published_posts_newest_first(client: TestClient) -> None:
    posts = client.get("/api/posts").json()
    assert [post["slug"] for post in posts] == ["newer-post", "older-post"]
    assert posts[0]["published_at"] == "2026-06-20"
    assert "body_markdown" not in posts[0]


def test_reads_one_post(client: TestClient) -> None:
    assert client.get("/api/posts/older-post").json()["body_markdown"] == "Older body."


@pytest.mark.parametrize("slug", ["missing", "draft-post"])
def test_unknown_and_draft_posts_are_404(client: TestClient, slug: str) -> None:
    assert client.get(f"/api/posts/{slug}").status_code == 404
