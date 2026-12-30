import { Link } from "react-router";
import type { PostSummary } from "../lib/api";

/** Plain list for now. The agreed date visual will replace what this renders. */
export function PostList({ posts }: { posts: PostSummary[] }) {
  if (posts.length === 0) return <p>No posts yet.</p>;
  return (
    <ol>
      {posts.map((post) => (
        <li key={post.slug}>
          <time dateTime={post.published_at}>{post.published_at}</time>{" "}
          <Link to={`/blog/${post.slug}`}>{post.title}</Link>
        </li>
      ))}
    </ol>
  );
}
