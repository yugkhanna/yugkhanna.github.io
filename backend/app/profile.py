"""Reads who Yug is, and what he has done, from content/profile.yaml.

Text in [square brackets] is a placeholder that still needs Yug's own words. It is shown while
the site is being worked on and left out of the live site.
"""

import re
from pathlib import Path
from typing import Any

import yaml
from pydantic import ValidationError

from app.models import Profile

PLACEHOLDER = re.compile(r"\[.*\]", re.DOTALL)

# Without one of these an entry has nothing to show, so the whole entry goes.
REQUIRED_KEYS = ("name", "title", "label", "url")


class InvalidProfileError(ValueError):
    """profile.yaml is malformed."""


def is_placeholder(value: object) -> bool:
    return isinstance(value, str) and PLACEHOLDER.search(value) is not None


def without_placeholders(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {key: value for key, value in entry.items() if not is_placeholder(value)}
        for entry in entries
        if not any(is_placeholder(entry.get(key)) for key in REQUIRED_KEYS)
    ]


def load_profile(content_dir: Path, *, include_placeholders: bool = False) -> Profile:
    try:
        profile = Profile.model_validate(
            yaml.safe_load((content_dir / "profile.yaml").read_text(encoding="utf-8"))
        )
    except (yaml.YAMLError, ValidationError) as error:
        raise InvalidProfileError(f"profile.yaml: {error}") from error
    if include_placeholders:
        return profile
    data = profile.model_dump()
    return Profile.model_validate(
        {
            key: without_placeholders(value) if isinstance(value, list) else value
            for key, value in data.items()
        }
    )
