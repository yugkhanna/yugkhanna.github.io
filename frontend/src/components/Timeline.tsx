import { Fragment } from "react";
import { Link } from "react-router";
import type { PostSummary, Topic } from "../lib/api";
import { quietMonths } from "../lib/dates";
import { Plate } from "../stack/Plate";
import { PostMeta } from "./PostMeta";
import styles from "./Timeline.module.css";

interface Props {
  posts: PostSummary[];
  /** Plates about anything else are switched off. */
  topic: Topic | null;
}

/** Posts as layers on a thread. Deeper is older, and a mark stands for a month without one. */
export function Timeline({ posts, topic }: Props) {
  return (
    <div className={styles.timeline}>
      <p className={styles.axis}>
        <svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true">
          <path
            d="M7 1v13M1.5 8.5 7 14l5.5-5.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          />
        </svg>
        Deeper is older
      </p>
      <ol className="plain-list">
        {posts.map((post, index) => {
          const older = posts[index + 1];
          const isOff = topic !== null && post.topic !== topic;
          return (
            <Fragment key={post.slug}>
              <li
                className={
                  isOff ? `${styles.layer} ${styles.off}` : styles.layer
                }
              >
                <Plate
                  program={post.program}
                  topic={post.topic}
                  label=""
                  muted={isOff}
                  className={styles.plate}
                />
                <div className={styles.text}>
                  <Link to={`/blog/${post.slug}`} className={styles.link}>
                    <PostMeta post={post} />
                    <h2>{post.title}</h2>
                  </Link>
                  <p>{post.summary}</p>
                  <Link
                    to={`/blog/${post.slug}`}
                    className={styles.read}
                    aria-label={`Read the article: ${post.title}`}
                  >
                    Read the article
                  </Link>
                </div>
              </li>
              {older &&
                quietMonths(post.published_at, older.published_at).map(
                  (month, gap) => (
                    <li
                      key={`${post.slug} ${String(gap)}`}
                      className={styles.month}
                      aria-hidden="true"
                    >
                      <span>{month}</span>
                    </li>
                  ),
                )}
            </Fragment>
          );
        })}
      </ol>
      <div className={styles.gap} />
      <p className={styles.bedrock}>
        28 December 2018.
        <br />
        Bedrock, my old website.
      </p>
    </div>
  );
}
