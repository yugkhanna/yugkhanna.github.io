"""Shapes returned by the API. Keep frontend/src/lib/api.ts in step with these."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Topic = Literal["agents", "models", "software"]

# Each program is a file in frontend/src/stack/programs/ with the same name.
Program = Literal[
    "agents",
    "ask",
    "attention",
    "cache",
    "curve",
    "eval",
    "life",
    "python",
    "small",
    "sort",
    "test",
    "waves",
]


class Suggestion(BaseModel):
    """A question offered as a button on the home page."""

    model_config = ConfigDict(extra="forbid")

    label: str
    question: str


class PostSummary(BaseModel):
    slug: str
    title: str
    summary: str
    answer: str
    published_at: date
    topic: Topic
    program: Program
    tags: list[str]
    suggestion: Suggestion | None
    sample: bool
    reading_minutes: int


class Post(PostSummary):
    body_markdown: str


class PostPage(Post):
    """A post, plus the next older one to read after it."""

    older: PostSummary | None


class PostMetadata(BaseModel):
    """The front matter at the top of a post's Markdown file."""

    model_config = ConfigDict(extra="forbid")

    title: str
    summary: str
    answer: str
    published_at: date
    topic: Topic
    program: Program
    tags: list[str] = []
    suggestion: Suggestion | None = None
    draft: bool = False
    sample: bool = False


class Match(BaseModel):
    slug: str
    title: str
    answer: str
    share: float = Field(description="This post's part of the total match, from 0 to 1.")


class AskResult(BaseModel):
    question: str
    matches: list[Match] = Field(description="Best match first. Empty when nothing fits.")


class ProfileModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Project(ProfileModel):
    name: str
    summary: str | None = None
    program: Program
    url: str | None = None


class Role(ProfileModel):
    title: str
    place: str | None = None
    years: str | None = None


class Skill(ProfileModel):
    name: str
    detail: str | None = None
    program: Program


class ProfileLink(ProfileModel):
    label: str
    url: str


class Profile(ProfileModel):
    name: str
    intro: str
    projects: list[Project]
    roles: list[Role]
    skills: list[Skill]
    links: list[ProfileLink]
