import type { Topic } from "../lib/api";
import { topicColour } from "../lib/topics";
import styles from "./TopicDot.module.css";

export function TopicDot({ topic }: { topic: Topic }) {
  return (
    <span className={styles.dot} style={{ background: topicColour(topic) }} />
  );
}
