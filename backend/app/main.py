"""FastAPI application. Vercel sends every /api/ request here with its path unchanged."""

from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query

from app.ask import ask
from app.config import get_content_dir, show_placeholders
from app.models import AskResult, Post, PostPage, PostSummary, Profile
from app.posts import load_posts
from app.profile import load_profile


def get_posts() -> list[Post]:
    return load_posts(get_content_dir() / "posts", include_samples=show_placeholders())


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


app = FastAPI(
    title="Personal website API",
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)
app.include_router(router)
