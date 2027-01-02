"""Shapes returned by the API. Keep frontend/src/lib/api.ts in step with these."""

import re
import unicodedata
from datetime import date
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StringConstraints,
)

NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]

Topic = Literal["agents", "models", "software"]

# Each program is a file in frontend/src/stack/programs/ with the same name.
Program = Literal[
    "agents",
    "ask",
    "attention",
    "cache",
    "call",
    "curve",
    "eval",
    "lamps",
    "life",
    "python",
    "reach",
    "rush",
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


class ProfileLink(ProfileModel):
    label: str
    url: str


class Profile(ProfileModel):
    name: str
    about: list[str] = Field(
        description="A short, informal summary with career highlights, one paragraph per item."
    )
    booking_url: str | None = Field(
        default=None, description="Where anyone can book a 15 minute call with Yug."
    )
    links: list[ProfileLink]


class Features(BaseModel):
    """Which unfinished features this deployment shows."""

    agent: bool
    call_prep: bool
    messages: bool = Field(
        description="Whether /api/messages can send. If not, visitors use their own email app."
    )


def _clean_name(text: object) -> object:
    """Pasted text brings tabs, and marks that can turn the words after them around."""
    if not isinstance(text, str):
        return text
    text = re.sub("[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]", "", text)
    return re.sub(r"[^\S\r\n]+", " ", text)


def _clean_address(text: object) -> object:
    """Copying an address can bring invisible characters along."""
    if not isinstance(text, str):
        return text
    return "".join(character for character in text if unicodedata.category(character) != "Cf")


def _has_letter(text: str) -> str:
    """Refuses text that looks empty or says nothing, such as "." or an invisible space."""
    if not any(character.isalpha() for character in text):
        raise ValueError("must have a letter in it")
    return text


def _is_visible(text: str) -> str:
    """Refuses text made only of characters that nobody can see."""
    if not any(character.isprintable() and not character.isspace() for character in text):
        raise ValueError("must not be blank")
    return text


def _is_all_visible(text: str) -> str:
    if not text.isprintable():
        raise ValueError("must not have hidden characters")
    return text


# Parts of an address. Dots separate words, and a domain's words can't start or end with a hyphen.
_WORD = r"[^\s@<>,;.]"
_EDGE = r"[^\s@<>,;.\-]"


class VisitorMessage(BaseModel):
    """Yug has to be able to tell who wrote, and to reply. MessageForm.tsx asks for the same."""

    message: Annotated[NonBlank, AfterValidator(_is_visible)] = Field(max_length=2000)
    name: Annotated[NonBlank, BeforeValidator(_clean_name), AfterValidator(_has_letter)] = Field(
        max_length=80, pattern=r"^[^\x00-\x1f\x7f-\x9f\u2028\u2029]*$"
    )
    email: Annotated[NonBlank, BeforeValidator(_clean_address), AfterValidator(_is_all_visible)] = (
        Field(
            max_length=254,
            pattern=rf"^{_WORD}+(\.{_WORD}+)*"
            rf"@({_EDGE}({_WORD}*{_EDGE})?\.)+{_EDGE}{_WORD}*{_EDGE}$",
            description="Where to send a reply.",
        )
    )
    website: str = Field(
        default="", max_length=200, description="Leave this empty. People never see the field."
    )


class PostRef(BaseModel):
    slug: str
    title: str


ToolName = Literal["search_posts", "read_post", "read_about_yug"]


class ReplayEvent(BaseModel):
    """Comes first when the rest was saved from an earlier run."""

    type: Literal["replay"] = "replay"
    recorded_at: date


class StepEvent(BaseModel):
    """The agent used a tool."""

    type: Literal["step"] = "step"
    tool: ToolName
    detail: str = Field(description="What it searched for, or the title of what it read.")
    posts: list[PostRef] = Field(description="The posts it found or read.")


class AnswerEvent(BaseModel):
    type: Literal["answer"] = "answer"
    text: str = Field(description="Plain text.")
    posts: list[PostRef] = Field(description="The posts the agent read.")


class UsageEvent(BaseModel):
    type: Literal["usage"] = "usage"
    steps: int
    tokens: int
    seconds: float
    dollars: float


class ErrorEvent(BaseModel):
    """Comes last, in place of an answer."""

    type: Literal["error"] = "error"
    reason: Literal["limit", "declined", "unavailable"]


Event = ReplayEvent | StepEvent | AnswerEvent | UsageEvent | ErrorEvent


class RecordedRun(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str
    recorded_at: date
    events: list[StepEvent | AnswerEvent | UsageEvent]


class AgentQuestion(BaseModel):
    question: NonBlank = Field(max_length=200)


class CallProblem(BaseModel):
    problem: NonBlank = Field(max_length=1200)


class CallPlan(BaseModel):
    """Notes for a call. Nothing is booked, sent or stored."""

    summary: str
    agenda: list[str]
    question: str = Field(description="Something to think about before the call.")
    posts: list[PostRef] = Field(description="Posts about the same problem.")
    answered_by: PostRef | None = Field(description="A post that may already answer it.")
