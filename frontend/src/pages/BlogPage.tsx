import { useState } from "react";
import { Button } from "../components/Button";
import { Timeline } from "../components/Timeline";
import { TopicDot } from "../components/TopicDot";
import { type Topic, fetchPosts } from "../lib/api";
import { TOPICS } from "../lib/topics";
import { useFetch } from "../lib/useFetch";
import styles from "./BlogPage.module.css";

export function BlogPage() {
  const state = useFetch(fetchPosts);
  const [topic, setTopic] = useState<Topic | null>(null);
  const posts = state.status === "ready" ? state.data : [];
  const topics = TOPICS.filter(({ id }) =>
    posts.some((post) => post.topic === id),
  );

  return (
    <>
      <title>Blog | Yug Khanna</title>
      <header className="wrap">
        <h1 className="visually-hidden">Blog</h1>
        {topics.length > 1 && (
          <div role="group" aria-label="Topic" className={styles.topics}>
            <Button
              aria-pressed={topic === null}
              onClick={() => {
                setTopic(null);
              }}
            >
              All
            </Button>
            {topics.map(({ id, label }) => (
              <Button
                key={id}
                aria-pressed={topic === id}
                onClick={() => {
                  setTopic(id);
                }}
              >
                <TopicDot topic={id} />
                {label}
              </Button>
            ))}
          </div>
        )}
      </header>
      {state.status === "loading" && <p className="wrap">Loading posts…</p>}
      {state.status === "error" && (
        <p role="alert" className="wrap">
          Could not load the posts.
        </p>
      )}
      {state.status === "ready" && posts.length === 0 && (
        <p className="wrap">No posts yet.</p>
      )}
      {posts.length > 0 && <Timeline posts={posts} topic={topic} />}
    </>
  );
}
