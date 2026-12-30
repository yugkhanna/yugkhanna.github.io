import { useCallback } from "react";
import { useParams } from "react-router";
import { ApiError, fetchPost } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { NotFoundPage } from "./NotFoundPage";

export function PostPage() {
  const { slug = "" } = useParams();
  const load = useCallback(
    (signal: AbortSignal) => fetchPost(slug, signal),
    [slug],
  );
  const state = useFetch(load);

  if (state.status === "loading") return <p>Loading post…</p>;
  if (state.status === "error") {
    if (state.error instanceof ApiError && state.error.status === 404)
      return <NotFoundPage />;
    return <p role="alert">Could not load this post.</p>;
  }
  const post = state.data;
  return (
    <article>
      <h1>{post.title}</h1>
      <time dateTime={post.published_at}>{post.published_at}</time>
      {/* Raw Markdown until the reading page is designed. */}
      <div style={{ whiteSpace: "pre-wrap" }}>{post.body_markdown}</div>
    </article>
  );
}
