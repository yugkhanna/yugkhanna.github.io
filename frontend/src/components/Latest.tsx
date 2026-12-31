import { Link } from "react-router";
import type { PostSummary } from "../lib/api";
import { formatDay } from "../lib/dates";
import { topicLabel } from "../lib/topics";
import styles from "./Latest.module.css";

/** The newest post, in a dark band across the whole home page. */
export function Latest({ post }: { post: PostSummary }) {
  const path = `/blog/${post.slug}`;
  return (
    <section className={styles.band}>
      <div>
        <p className={styles.kicker}>Latest article</p>
        <h2>
          <Link to={path}>{post.title}</Link>
        </h2>
      </div>
      <div>
        <p className={styles.summary}>{post.summary}</p>
        <p className={styles.actions}>
          <Link
            to={path}
            className={styles.read}
            aria-label={`Read the article: ${post.title}`}
          >
            Read the article
          </Link>
          <span>
            <time dateTime={post.published_at}>
              {formatDay(post.published_at)}
            </time>
            {`, ${topicLabel(post.topic)}, ${String(post.reading_minutes)} min`}
          </span>
        </p>
      </div>
    </section>
  );
}
