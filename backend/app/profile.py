"""Reads who Yug is, and what Yug has built, from content/profile.yaml.

Text in [square brackets] is a placeholder that still needs Yug's own words. It is shown while
the site is being worked on and left out of the live site.
"""

import re
from pathlib import Path

import yaml
from pydantic import ValidationError

from app.models import Profile

# A link in the summary, [words](address). TextWithLinks.tsx turns the same addresses into links.
LINK = re.compile(r"\[[^\[\]]+\]\((?:/(?!/)|https://)[^()\[\]\s]*\)")


class InvalidProfileError(ValueError):
    """profile.yaml is malformed."""


def is_placeholder(value: object) -> bool:
    return isinstance(value, str) and "[" in value


def has_placeholder(paragraph: str) -> bool:
    """Whether brackets are left once the links in a paragraph of the summary are taken out."""
    return is_placeholder(LINK.sub("", paragraph))


def load_profile(content_dir: Path, *, include_placeholders: bool = False) -> Profile:
    try:
        profile = Profile.model_validate(
            yaml.safe_load((content_dir / "profile.yaml").read_text(encoding="utf-8"))
        )
    except (yaml.YAMLError, ValidationError) as error:
        raise InvalidProfileError(f"profile.yaml: {error}") from error
    if include_placeholders:
        return profile
    return Profile(
        name=profile.name,
        about=[text for text in profile.about if not has_placeholder(text)],
        booking_url=None if is_placeholder(profile.booking_url) else profile.booking_url,
        links=[
            link
            for link in profile.links
            if not is_placeholder(link.label) and not is_placeholder(link.url)
        ],
    )
