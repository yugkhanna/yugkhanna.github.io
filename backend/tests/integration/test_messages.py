"""Sending a visitor's message, with a stand-in for Resend."""

import json
import shutil
from collections.abc import Iterator
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock
from urllib.error import URLError

import pytest
from fastapi.testclient import TestClient

from app import messages
from app.main import app

FIXTURES = Path(__file__).parent.parent / "fixtures"
MESSAGE = {"message": "Hello there", "name": "Sam", "email": "sam@example.com"}


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[TestClient]:
    shutil.copytree(FIXTURES, tmp_path, dirs_exist_ok=True)
    text = (tmp_path / "profile.yaml").read_text(encoding="utf-8")
    (tmp_path / "profile.yaml").write_text(
        f"{text}\n  - label: Mail\n    url: mailto:yug@example.com\n", encoding="utf-8"
    )
    monkeypatch.setenv("CONTENT_DIR", str(tmp_path))
    monkeypatch.setenv("RESEND_API_KEY", "test-key\n")
    monkeypatch.delenv("MESSAGES_FROM", raising=False)
    monkeypatch.setattr("app.main.limit", messages.Limit())
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def resend(monkeypatch: pytest.MonkeyPatch) -> MagicMock:
    fake = MagicMock()
    monkeypatch.setattr(messages, "urlopen", fake)
    return fake


def sent(resend: MagicMock) -> dict[str, Any]:
    body: dict[str, Any] = json.loads(resend.call_args.args[0].data)
    return body


def test_emails_the_message_to_the_site_owner(client: TestClient, resend: MagicMock) -> None:
    assert client.get("/api/features").json()["messages"] is True
    assert client.post("/api/messages", json=MESSAGE).status_code == 204
    assert resend.call_args.args[0].get_header("Authorization") == "Bearer test-key"
    email = sent(resend)
    assert email["to"] == "yug@example.com"
    assert email["subject"] == "Website message from sam@example.com (Sam)"
    assert email["text"] == "Name: Sam\nEmail: sam@example.com\n\nHello there"
    assert email["reply_to"] == "sam@example.com"


@pytest.mark.parametrize("field", ["message", "name", "email"])
def test_every_field_is_needed(client: TestClient, resend: MagicMock, field: str) -> None:
    message = {name: text for name, text in MESSAGE.items() if name != field}
    assert client.post("/api/messages", json=message).status_code == 422
    assert client.post("/api/messages", json=MESSAGE | {field: ""}).status_code == 422
    resend.assert_not_called()


@pytest.mark.parametrize(
    "change",
    [
        {"name": "李"},
        {"name": "Zoë O'Neill-Smith 3rd"},
        {"message": "👍"},
        {"email": " first.last+tag@mail.example.co.uk "},
        {"email": "s@x-y.q.io"},
        {"email": "sam@xn--e1afmkfd.xn--p1ai"},
    ],
)
def test_accepts_unusual_but_real_ones(
    client: TestClient, resend: MagicMock, change: dict[str, str]
) -> None:
    assert client.post("/api/messages", json=MESSAGE | change).status_code == 204
    resend.assert_called_once()


def test_cleans_up_what_was_pasted(client: TestClient, resend: MagicMock) -> None:
    pasted = {"name": "Sam\t \u202eSmith", "email": "\u200bsam@example.com\u202c"}
    assert client.post("/api/messages", json=MESSAGE | pasted).status_code == 204
    assert sent(resend)["subject"] == "Website message from sam@example.com (Sam Smith)"
    assert sent(resend)["reply_to"] == "sam@example.com"


@pytest.mark.parametrize(
    "change",
    [
        {"message": "  "},
        {"message": "x" * 2001},
        {"name": " "},
        {"email": "not an address"},
        {"email": "a@example.com, b@example.com"},
        {"email": "a@example.com\nBcc: b@example.com"},
        {"name": "Sam\nBcc: b@example.com"},
        {"message": "\u200b\u200b"},
        {"name": "\u200b"},
        {"name": "."},
        {"email": "sam@example"},
        {"email": "sam@example..com"},
        {"email": "sam@example.c"},
        {"email": "sam..smith@example.com"},
        {"email": ".sam@example.com"},
        {"email": "sam.@example.com"},
        {"email": "sam@-example.com"},
        {"email": "sam@example-.com"},
        {"email": "sam\u0000@example.com"},
        {"email": 5},
        {"name": 5},
    ],
)
def test_refuses_what_is_not_a_message(
    client: TestClient, resend: MagicMock, change: dict[str, object]
) -> None:
    assert client.post("/api/messages", json=MESSAGE | change).status_code == 422
    resend.assert_not_called()


def test_drops_messages_from_bots(client: TestClient, resend: MagicMock) -> None:
    answer = client.post("/api/messages", json=MESSAGE | {"website": "https://spam.example"})
    assert answer.status_code == 204
    resend.assert_not_called()


def test_limits_each_visitor_and_everyone(client: TestClient, resend: MagicMock) -> None:
    def write(address: str) -> int:
        headers = {"x-real-ip": address}
        return client.post("/api/messages", json=MESSAGE, headers=headers).status_code

    assert [write("1.1.1.1") for _ in range(6)] == [204] * 5 + [429]
    others = [write(f"2.2.2.{number}") for number in range(46)]
    assert others == [204] * 45 + [429]
    assert resend.call_count == messages.MAX_FROM_EVERYONE


def test_failed_messages_count_too(client: TestClient, resend: MagicMock) -> None:
    resend.side_effect = URLError("down")
    failed = [client.post("/api/messages", json=MESSAGE).status_code for _ in range(8)]
    assert failed == [503] * 5 + [429] * 3


def test_one_ipv6_connection_is_one_visitor() -> None:
    limit = messages.Limit()
    assert [limit.allows(f"2001:db8::{n}") for n in range(1, 7)] == [True] * 5 + [False]
    assert limit.allows("2001:db8:0:1::1")
    assert messages.get_network("::ffff:1.1.1.1") == messages.get_network("1.1.1.1")


def test_the_limit_wears_off(monkeypatch: pytest.MonkeyPatch) -> None:
    now = 0.0
    monkeypatch.setattr("app.messages.time.monotonic", lambda: now)
    limit = messages.Limit()
    assert [limit.allows("a") for _ in range(6)] == [True] * 5 + [False]
    now = messages.WINDOW_SECONDS
    assert limit.allows("a")


def test_says_when_sending_failed(client: TestClient, resend: MagicMock) -> None:
    resend.side_effect = URLError("offline")
    assert client.post("/api/messages", json=MESSAGE).status_code == 503


def test_is_off_without_a_key(
    client: TestClient, resend: MagicMock, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("RESEND_API_KEY")
    assert client.get("/api/features").json()["messages"] is False
    assert client.post("/api/messages", json=MESSAGE).status_code == 404
    resend.assert_not_called()
