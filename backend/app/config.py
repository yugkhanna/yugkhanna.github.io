"""Settings, read from environment variables."""

import os
from pathlib import Path

DEFAULT_CONTENT_DIR = Path(__file__).resolve().parent.parent / "content"


def get_posts_dir() -> Path:
    """Folder that holds the blog posts. CONTENT_DIR overrides it, for tests."""
    return Path(os.environ.get("CONTENT_DIR") or DEFAULT_CONTENT_DIR) / "posts"
