"""Reads blog posts from Markdown files. The file name is the post's slug."""

import math
from pathlib import Path

import yaml
from pydantic import ValidationError

from app.models import Post, PostMetadata

WORDS_PER_MINUTE = 200


class InvalidPostError(ValueError):
    """A post file has missing or malformed front matter."""


def parse_post(slug: str, text: str) -> tuple[PostMetadata, Post]:
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        raise InvalidPostError(f"{slug}: must start with a '---' front matter block")
    try:
        end = next(i for i, line in enumerate(lines[1:], start=1) if line.strip() == "---")
    except StopIteration:
        raise InvalidPostError(f"{slug}: front matter block is never closed") from None

    try:
        metadata = PostMetadata.model_validate(yaml.safe_load("\n".join(lines[1:end])))
    except (yaml.YAMLError, ValidationError) as error:
        raise InvalidPostError(f"{slug}: {error}") from error

    body = "\n".join(lines[end + 1 :]).strip()
    post = Post(
        slug=slug,
        **metadata.model_dump(exclude={"draft"}),
        reading_minutes=max(1, math.ceil(len(body.split()) / WORDS_PER_MINUTE)),
        body_markdown=body,
    )
    return metadata, post


def load_posts(posts_dir: Path, *, include_samples: bool = False) -> list[Post]:
    """Published posts, newest first. Drafts are always left out."""
    posts = []
    for path in posts_dir.glob("*.md"):
        metadata, post = parse_post(path.stem, path.read_text(encoding="utf-8"))
        if not metadata.draft and (include_samples or not metadata.sample):
            posts.append(post)
    return sorted(posts, key=lambda post: (post.published_at, post.slug), reverse=True)
