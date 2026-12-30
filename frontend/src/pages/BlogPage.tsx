import { PostList } from "../components/PostList";
import { fetchPosts } from "../lib/api";
import { useFetch } from "../lib/useFetch";

export function BlogPage() {
  const state = useFetch(fetchPosts);
  return (
    <>
      <h1>Blog</h1>
      {state.status === "loading" && <p>Loading posts…</p>}
      {state.status === "error" && (
        <p role="alert">Could not load the posts.</p>
      )}
      {state.status === "ready" && <PostList posts={state.data} />}
    </>
  );
}
