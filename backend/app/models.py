"""Shapes returned by the API. Keep frontend/src/lib/api.ts in step with these."""

from datetime import date

from pydantic import BaseModel, ConfigDict


class PostSummary(BaseModel):
    slug: str
    title: str
    summary: str
    published_at: date
    tags: list[str]
    reading_minutes: int


class Post(PostSummary):
    body_markdown: str


class PostMetadata(BaseModel):
    """The front matter at the top of a post's Markdown file."""

    model_config = ConfigDict(extra="forbid")

    title: str
    summary: str
    published_at: date
    tags: list[str] = []
    draft: bool = False
