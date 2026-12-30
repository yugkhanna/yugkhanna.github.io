from pathlib import Path

import pytest

from app.config import DEFAULT_CONTENT_DIR, show_placeholders
from app.profile import InvalidProfileError, load_profile

FIXTURES = Path(__file__).parent.parent / "fixtures"


def test_placeholders_are_left_out() -> None:
    profile = load_profile(FIXTURES)
    assert [(project.name, project.summary) for project in profile.projects] == [
        ("Real project", None)
    ]
    assert profile.roles[0].place == "Somewhere"
    assert profile.roles[0].years is None
    assert [link.label for link in profile.links] == ["GitHub"]


def test_placeholders_are_kept_when_asked_for() -> None:
    profile = load_profile(FIXTURES, include_placeholders=True)
    assert len(profile.projects) == 2
    assert profile.roles[0].years == "[Year] to now"


def test_the_real_profile_has_no_brackets_once_live() -> None:
    assert "[" not in "".join(
        str(value)
        for entries in load_profile(DEFAULT_CONTENT_DIR).model_dump().values()
        if isinstance(entries, list)
        for entry in entries
        for value in entry.values()
    )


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
