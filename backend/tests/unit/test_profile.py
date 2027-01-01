from pathlib import Path

import pytest

from app.config import DEFAULT_CONTENT_DIR, show_placeholders
from app.profile import InvalidProfileError, has_placeholder, load_profile

FIXTURES = Path(__file__).parent.parent / "fixtures"


def test_placeholders_are_left_out() -> None:
    profile = load_profile(FIXTURES)
    assert profile.about == ["Summary used by tests only."]
    assert profile.booking_url == "https://example.com/book"
    assert [link.label for link in profile.links] == ["GitHub"]


def test_placeholders_are_kept_when_asked_for() -> None:
    profile = load_profile(FIXTURES, include_placeholders=True)
    assert profile.about[1] == "Before this I [did something]."
    assert [link.label for link in profile.links] == ["GitHub", "Email"]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("I [did something].", True),
        ("See [my work](https://example.com).", False),
        ("See [my work](https://example.com) and [more].", True),
        ("See [my work]([address]).", True),
        ("See [my work](TBD).", True),
        ("See [my work](http://example.com).", True),
        ("See [my work](//example.com).", True),
        ("[Say more about [my work](https://example.com) here].", True),
        ("Talk [to\nme](/consulting).", False),
    ],
)
def test_links_are_not_placeholders(text: str, expected: bool) -> None:
    assert has_placeholder(text) is expected


def test_a_placeholder_booking_link_is_left_out(tmp_path: Path) -> None:
    text = (FIXTURES / "profile.yaml").read_text(encoding="utf-8")
    (tmp_path / "profile.yaml").write_text(
        text.replace("https://example.com/book", '"[link]"'), encoding="utf-8"
    )
    assert load_profile(tmp_path).booking_url is None


def test_the_real_profile_has_no_placeholders_once_live() -> None:
    profile = load_profile(DEFAULT_CONTENT_DIR)
    texts = [profile.booking_url or ""]
    texts += [text for link in profile.links for text in (link.label, link.url)]
    assert not [text for text in texts if "[" in text]
    assert profile.about == load_profile(DEFAULT_CONTENT_DIR, include_placeholders=True).about


def test_rejects_a_malformed_profile(tmp_path: Path) -> None:
    (tmp_path / "profile.yaml").write_text("name: Only a name", encoding="utf-8")
    with pytest.raises(InvalidProfileError):
        load_profile(tmp_path)


@pytest.mark.parametrize(
    ("variables", "shown"),
    [
        ({}, False),
        ({"VERCEL_ENV": "production"}, False),
        ({"VERCEL_ENV": "preview"}, True),
        ({"SHOW_PLACEHOLDERS": "1"}, True),
    ],
)
def test_placeholders_are_hidden_unless_asked_for(
    monkeypatch: pytest.MonkeyPatch, variables: dict[str, str], shown: bool
) -> None:
    for name in ("VERCEL_ENV", "SHOW_PLACEHOLDERS"):
        monkeypatch.delenv(name, raising=False)
    for name, value in variables.items():
        monkeypatch.setenv(name, value)
    assert show_placeholders() is shown
