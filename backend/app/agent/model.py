"""What the agent needs from an AI model, whoever provides it.

No provider has been chosen yet. To add one, write a class with the two methods of `Model` and
return it from `get_model`. Nothing else has to change.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Annotated, Any, Literal, Protocol

from fastapi import Depends
from pydantic import BaseModel

Reason = Literal["limit", "declined", "unavailable"]


class AgentError(Exception):
    """The model gave no usable answer. The reason is safe to show to a visitor."""

    def __init__(self, reason: Reason) -> None:
        super().__init__(reason)
        self.reason: Reason = reason


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    parameters: dict[str, Any]


@dataclass(frozen=True)
class ToolCall:
    id: str
    name: str
    arguments: object


@dataclass(frozen=True)
class ToolResult:
    call: ToolCall
    text: str
    is_error: bool


@dataclass(frozen=True)
class Turn:
    """One reply. It either calls tools or is the finished answer."""

    text: str
    calls: list[ToolCall]
    tokens_in: int
    tokens_out: int
    raw: Any  # the provider's own form, which goes back to it unchanged


@dataclass(frozen=True)
class Exchange:
    """A turn that called tools, and what the tools returned."""

    turn: Turn
    results: list[ToolResult]


class Model(Protocol):
    """Raises AgentError for every failure, and never logs what the visitor wrote."""

    # Dollars for a million tokens.
    input_price: float
    output_price: float

    async def reply(
        self,
        system: str,
        question: str,
        history: Sequence[Exchange],
        tools: Sequence[Tool],
        *,
        may_use_tools: bool,
        timeout: float,
    ) -> Turn:
        """The next turn. Raises AgentError when there is none."""

    async def fill[T: BaseModel](
        self, system: str, prompt: str, shape: type[T], *, timeout: float
    ) -> T:
        """A filled-in `shape`. Raises AgentError when there is none."""


def get_model() -> Model | None:
    """The model to use. None means that visitors get the site's own search instead."""
    return None


CurrentModel = Annotated[Model | None, Depends(get_model)]
