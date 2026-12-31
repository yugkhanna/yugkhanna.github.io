"""FastAPI application. Vercel sends every /api/ request here with its path unchanged."""

from collections.abc import AsyncIterator, Callable
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import StreamingResponse

from app.agent.answer import answer
from app.agent.model import AgentError, CurrentModel
from app.agent.prepare import prepare
from app.agent.recorded import load_run, replay
from app.ask import ask
from app.config import get_content_dir, is_on, show_placeholders
from app.messages import MessageError, can_send, get_recipient, limit, send
from app.models import (
    AgentQuestion,
    AskResult,
    CallPlan,
    CallProblem,
    Features,
    Post,
    PostPage,
    PostSummary,
    Profile,
    VisitorMessage,
)
from app.posts import load_posts
from app.profile import load_profile


def get_posts() -> list[Post]:
    return load_posts(get_content_dir() / "posts")


def get_profile() -> Profile:
    return load_profile(get_content_dir(), include_placeholders=show_placeholders())


Posts = Annotated[list[Post], Depends(get_posts)]

router = APIRouter(prefix="/api")


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/posts", response_model=list[PostSummary])
def list_posts(posts: Posts) -> list[Post]:
    return posts


@router.get("/posts/{slug}")
def read_post(slug: str, posts: Posts) -> PostPage:
    for index, post in enumerate(posts):
        if post.slug == slug:
            older = posts[index + 1] if index + 1 < len(posts) else None
            return PostPage(
                **post.model_dump(),
                older=PostSummary(**older.model_dump(exclude={"body_markdown"})) if older else None,
            )
    raise HTTPException(status_code=404, detail="Post not found")


@router.get("/ask")
def ask_the_stack(
    q: Annotated[str, Query(min_length=1, max_length=200)], posts: Posts
) -> AskResult:
    return ask(q, posts)


@router.get("/profile")
def read_profile(profile: Annotated[Profile, Depends(get_profile)]) -> Profile:
    return profile


@router.get("/features")
def read_features() -> Features:
    return Features(agent=is_on("agent"), call_prep=is_on("call_prep"), messages=can_send())


@router.post("/messages", status_code=204)
def send_message(
    message: VisitorMessage,
    profile: Annotated[Profile, Depends(get_profile)],
    request: Request,
) -> None:
    """Emails Yug a visitor's message. Yug's reply goes to the visitor's own address."""
    recipient = get_recipient(profile)
    if not can_send() or not recipient:
        raise HTTPException(status_code=404)
    if message.website:
        return  # Only bots fill this in. They don't need to know that nothing was sent.
    # Vercel sets this header itself, so a visitor can't make one up.
    visitor = request.headers.get("x-real-ip") or (request.client.host if request.client else "")
    if not limit.allows(visitor):
        raise HTTPException(status_code=429, detail="Too many messages")
    try:
        send(message, recipient)
    except MessageError as error:
        limit.forget(visitor)
        raise HTTPException(status_code=503, detail="Not sent") from error


def needs(feature: str) -> Callable[[], None]:
    """Hides an endpoint while its feature is off."""

    def check() -> None:
        if not is_on(feature):
            raise HTTPException(status_code=404)

    return check


@router.post("/agent/ask", dependencies=[Depends(needs("agent"))])
async def ask_the_agent(
    asked: AgentQuestion, posts: Posts, model: CurrentModel
) -> StreamingResponse:
    """Streams the agent's steps and its answer, as one JSON event on each line.

    A saved run is served for the questions the site suggests, so only new ones use the model.
    """
    content_dir = get_content_dir()
    recorded = load_run(asked.question, content_dir / "runs")

    async def lines() -> AsyncIterator[str]:
        if recorded:
            for event in replay(recorded):
                yield f"{event.model_dump_json()}\n"
            return
        # Placeholders never go to the model, not even on previews.
        profile = load_profile(content_dir)
        async for event in answer(asked.question, posts, profile, model):
            yield f"{event.model_dump_json()}\n"

    return StreamingResponse(
        lines(), media_type="application/x-ndjson", headers={"Cache-Control": "no-store"}
    )


@router.post("/agent/prepare", dependencies=[Depends(needs("call_prep"))])
async def prepare_call(described: CallProblem, posts: Posts, model: CurrentModel) -> CallPlan:
    """Drafts an agenda for a call. It books nothing and stores nothing."""
    try:
        return await prepare(described.problem, posts, model)
    except AgentError as error:
        raise HTTPException(
            status_code=429 if error.reason == "limit" else 503, detail=error.reason
        ) from error


app = FastAPI(
    title="Personal website API",
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)
app.include_router(router)
