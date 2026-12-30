"""Settings, read from environment variables."""

import os
from pathlib import Path

DEFAULT_CONTENT_DIR = Path(__file__).resolve().parent.parent / "content"


def get_content_dir() -> Path:
    """Folder that holds the posts and the profile. CONTENT_DIR overrides it, for tests."""
    return Path(os.environ.get("CONTENT_DIR") or DEFAULT_CONTENT_DIR)


def show_placeholders() -> bool:
    """Whether to serve sample posts and [bracketed] text.

    Off unless asked for, so a missing setting can never publish made-up content. Vercel sets
    VERCEL_ENV to "production" on the live site and "preview" everywhere else.
    """
    return os.environ.get("SHOW_PLACEHOLDERS") == "1" or os.environ.get("VERCEL_ENV") == "preview"
