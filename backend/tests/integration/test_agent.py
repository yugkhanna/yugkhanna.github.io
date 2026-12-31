"""The agent's endpoints, with a stand-in for the AI model."""

import json
from collections.abc import Callable, Iterator, Sequence
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.agent.answer import MAX_TURNS
from app.agent.model import AgentError, Exchange, Reason, Tool, ToolCall, Turn, get_model
from app.main import app

FIXTURES = Path(__file__).parent.parent / "fixtures"
QUESTION = {"question": "Is Python nice?"}
NEWER = {"slug": "newer-post", "title": "Newer test post"}

type Json = dict[str, Any]


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setenv("CONTENT_DIR", str(FIXTURES))
    for name in ("SHOW_PLACEHOLDERS", "FEATURE_AGENT", "FEATURE_CALL_PREP"):
        monkeypatch.setenv(name, "1")
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def use(name: str, **arguments: object) -> ToolCall:
    return ToolCall(id=f"call_{name}", name=name, arguments=arguments)


def turn(*calls: ToolCall, text: str = "") -> Turn:
    return Turn(text=text, calls=list(calls), tokens_in=1000, tokens_out=100, raw=None)


class FakeModel:
    """Answers with `next_turn`, and keeps what it was sent."""

    input_price = 0.10
    output_price = 0.50

    def __init__(self, next_turn: Callable[[bool], Turn], draft: Json | None = None) -> None:
        self.next_turn = next_turn
        self.draft = draft
        self.prompts: list[str] = []
        self.histories: list[list[Exchange]] = []

    async def reply(
        self,
        system: str,
        question: str,
        history: Sequence[Exchange],
        tools: Sequence[Tool],
        *,
        may_use_tools: bool,
        timeout: float,
    ) -> Turn:
        assert 0 < timeout <= 20
        self.prompts.append(question)
        self.histories.append(list(history))
        return self.next_turn(may_use_tools)

    async def fill[T: BaseModel](
        self, system: str, prompt: str, shape: type[T], *, timeout: float
    ) -> T:
        self.prompts.append(prompt)
        return shape.model_validate(self.draft)


def install(model: FakeModel) -> FakeModel:
    app.dependency_overrides[get_model] = lambda: model
    return model


def script(*turns: Turn) -> FakeModel:
    remaining = iter(turns)
    return install(FakeModel(lambda _: next(remaining)))


def run(client: TestClient, body: Json = QUESTION) -> list[Json]:
    response = client.post("/api/agent/ask", json=body)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/x-ndjson")
    return [json.loads(line) for line in response.text.splitlines()]


def test_is_off_until_a_flag_is_set(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    assert client.get("/api/features").json() == {
        "agent": True,
        "call_prep": True,
        "messages": False,
    }
    model = script()
    monkeypatch.delenv("FEATURE_AGENT")
    monkeypatch.setenv("FEATURE_CALL_PREP", "0")
    assert client.get("/api/features").json() == {
        "agent": False,
        "call_prep": False,
        "messages": False,
    }
    assert client.post("/api/agent/ask", json=QUESTION).status_code == 404
    assert client.post("/api/agent/prepare", json={"problem": "Help"}).status_code == 404
    assert model.prompts == []


def test_reports_each_step_and_then_the_answer(client: TestClient) -> None:
    model = script(
        turn(use("search_posts", query="agents")),
        turn(use("read_post", slug="newer-post"), use("read_about_yug")),
        turn(text=" It is, says the post. "),
    )
    *events, usage = run(client)
    assert events == [
        {"type": "step", "tool": "search_posts", "detail": "agents", "posts": [NEWER]},
        {"type": "step", "tool": "read_post", "detail": "Newer test post", "posts": [NEWER]},
        {"type": "step", "tool": "read_about_yug", "detail": "Test Person", "posts": []},
        {"type": "answer", "text": "It is, says the post.", "posts": [NEWER]},
    ]
    assert (usage["steps"], usage["tokens"], usage["dollars"]) == (3, 3300, 0.00045)
    read, about = model.histories[-1][1].results
    assert "Newer body." in read.text
    assert "Summary used by tests only." in about.text
    # Placeholders show on this server, but the model never gets them.
    assert "[" not in about.text


def test_lists_the_best_match_first_even_when_it_is_older(client: TestClient) -> None:
    script(turn(use("search_posts", query="older python")), turn(text="Done."))
    assert [post["slug"] for post in run(client)[0]["posts"]] == ["older-post", "newer-post"]


def test_tells_the_model_about_mistakes_without_showing_a_step(client: TestClient) -> None:
    bad_arguments = ToolCall(id="1", name="read_post", arguments="not a dictionary")
    model = script(
        turn(
            use("read_post", slug="draft-post"),
            use("search_posts", query=3),
            use("delete_everything"),
            bad_arguments,
        ),
        turn(text="Not covered yet."),
    )
    assert [event["type"] for event in run(client)] == ["answer", "usage"]
    assert all(result.is_error for result in model.histories[-1][0].results)


def test_makes_an_agent_that_keeps_searching_answer(client: TestClient) -> None:
    search = turn(use("search_posts", query="python"))
    model = install(FakeModel(lambda may_search: search if may_search else turn(text="Done.")))
    assert run(client)[-2]["text"] == "Done."
    assert len(model.prompts) == MAX_TURNS


def test_answers_before_time_runs_out(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    now = 0.0

    def slow(may_use_tools: bool) -> Turn:
        nonlocal now
        now += 19
        return turn(use("read_about_yug")) if may_use_tools else turn(text="Done.")

    monkeypatch.setattr("app.agent.answer.time.monotonic", lambda: now)
    model = install(FakeModel(slow))
    *_, answered, usage = run(client)
    assert (answered["text"], usage["seconds"]) == ("Done.", 57)
    assert len(model.prompts) == 3


def test_limits_how_many_tools_one_turn_can_use(client: TestClient) -> None:
    script(turn(*[use("search_posts", query="python")] * 20), turn(text="Done."))
    assert run(client)[-1]["steps"] == 8


@pytest.mark.parametrize("reason", ["limit", "declined", "unavailable"])
def test_says_why_there_is_no_answer(client: TestClient, reason: Reason) -> None:
    def fail(_: bool) -> Turn:
        raise AgentError(reason)

    install(FakeModel(fail))
    assert run(client) == [{"type": "error", "reason": reason}]


@pytest.mark.parametrize("last", [turn(), turn(use("read_about_yug"))])
def test_never_shows_an_empty_answer(client: TestClient, last: Turn) -> None:
    install(FakeModel(lambda _: last))
    assert run(client)[-1] == {"type": "error", "reason": "unavailable"}


def test_works_without_a_model(client: TestClient) -> None:
    assert run(client) == [{"type": "error", "reason": "unavailable"}]
    response = client.post("/api/agent/prepare", json={"problem": "Help"})
    assert (response.status_code, response.json()) == (503, {"detail": "unavailable"})


def test_replays_a_saved_run_without_the_model(client: TestClient) -> None:
    model = script()
    events = run(client, {"question": " how do agents work? "})
    assert events[0] == {"type": "replay", "recorded_at": "2026-06-21"}
    assert events[-2]["text"] == "The recorded test answer."
    assert model.prompts == []


def test_other_sites_cannot_start_a_run(client: TestClient) -> None:
    """A browser sends these types to another site without asking. JSON needs its permission."""
    model = script()
    for kind in ("text/plain", "application/x-www-form-urlencoded", ""):
        response = client.post(
            "/api/agent/ask", content=json.dumps(QUESTION), headers={"content-type": kind}
        )
        assert response.status_code == 422
    preflight = client.options(
        "/api/agent/ask",
        headers={"origin": "https://example.com", "access-control-request-method": "POST"},
    )
    assert "access-control-allow-origin" not in preflight.headers
    assert model.prompts == []


@pytest.mark.parametrize("text", ["", "  ", "x" * 1201])
def test_refuses_empty_and_very_long_text(client: TestClient, text: str) -> None:
    assert client.post("/api/agent/ask", json={"question": text}).status_code == 422
    assert client.post("/api/agent/prepare", json={"problem": text}).status_code == 422


def test_prepares_a_call(client: TestClient) -> None:
    model = script()
    model.draft = {
        "summary": "Our Python agent repeats itself.",
        "agenda": ["Where it repeats", " ", "What we tried", "What to log", "One too many"],
        "question": "What did it do last time?",
        "related_posts": ["older-post", "made-up-post", "newer-post", "older-post"],
        "answered_by": "newer-post",
    }
    plan = client.post("/api/agent/prepare", json={"problem": "Our Python agent loops"}).json()
    assert plan == {
        "summary": "Our Python agent repeats itself.",
        "agenda": ["Where it repeats", "What we tried", "What to log"],
        "question": "What did it do last time?",
        "posts": [{"slug": "older-post", "title": "Older test post"}],
        "answered_by": NEWER,
    }
    assert "Newer body." in model.prompts[0]
