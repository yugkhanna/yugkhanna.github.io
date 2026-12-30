import { useCallback, useRef } from "react";
import { Link, useParams } from "react-router";
import { BackToTop } from "../components/BackToTop";
import { Demo } from "../components/Demo";
import { PostMeta } from "../components/PostMeta";
import { Prose } from "../components/Prose";
import { ApiError, fetchPost } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { Plate } from "../stack/Plate";
import { NotFoundPage } from "./NotFoundPage";
import styles from "./PostPage.module.css";

export function PostPage() {
  const { slug = "" } = useParams();
  const load = useCallback(
    (signal: AbortSignal) => fetchPost(slug, signal),
    [slug],
  );
  const state = useFetch(load);
  const title = useRef<HTMLHeadingElement>(null);

  if (state.status === "loading")
    return <p className={styles.column}>Loading post…</p>;
  if (state.status === "error") {
    if (state.error instanceof ApiError && state.error.status === 404)
      return <NotFoundPage />;
    return (
      <p role="alert" className={styles.column}>
        Could not load this post.
      </p>
    );
  }
  const post = state.data;
  return (
    <div className={styles.column}>
      <title>{`${post.title} | Yug Khanna`}</title>
      <meta name="description" content={post.summary} />
      <article>
        <PostMeta post={post} />
        <h1 ref={title} tabIndex={-1} className={styles.title}>
          {post.title}
        </h1>
        <Demo key={post.slug} post={post} />
        <Prose>{post.body_markdown}</Prose>
      </article>
      {post.older && (
        <section className={styles.older}>
          <h2>One layer down</h2>
          <Plate
            program={post.older.program}
            topic={post.older.topic}
            label=""
            className={styles.olderPlate}
          />
          <Link to={`/blog/${post.older.slug}`}>
            <PostMeta post={post.older} />
            <strong>{post.older.title}</strong>
          </Link>
        </section>
      )}
      <BackToTop
        onUse={() => {
          title.current?.focus({ preventScroll: true });
        }}
      />
    </div>
  );
}
