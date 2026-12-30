import type { PostSummary } from "../lib/api";
import { formatDay } from "../lib/dates";
import { topicLabel } from "../lib/topics";
import styles from "./PostMeta.module.css";
import { TopicDot } from "./TopicDot";

/** The small line with a post's date, topic and length. */
export function PostMeta({ post }: { post: PostSummary }) {
  return (
    <span className={styles.meta}>
      <TopicDot topic={post.topic} />
      <time dateTime={post.published_at}>{formatDay(post.published_at)}</time>
      {`, ${topicLabel(post.topic)}, ${String(post.reading_minutes)} min`}
    </span>
  );
}
