"""FastAPI application. Vercel sends every /api/ request here with its path unchanged."""

from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, HTTPException

from app.config import get_posts_dir
from app.models import Post, PostSummary
from app.posts import load_posts

PostsDir = Annotated[Path, Depends(get_posts_dir)]

router = APIRouter(prefix="/api")


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/posts", response_model=list[PostSummary])
def list_posts(posts_dir: PostsDir) -> list[Post]:
    return load_posts(posts_dir)


@router.get("/posts/{slug}")
def get_post(slug: str, posts_dir: PostsDir) -> Post:
    for post in load_posts(posts_dir):
        if post.slug == slug:
            return post
    raise HTTPException(status_code=404, detail="Post not found")


app = FastAPI(
    title="Personal website API",
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)
app.include_router(router)
