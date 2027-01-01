import { useMemo, useState } from "react";
import { Button } from "../components/Button";
import type { ProgramName } from "../lib/api";
import { topicColour } from "../lib/topics";
import { Stack } from "../stack/Stack";
import { programs } from "../stack/programs";
import styles from "./Figure.module.css";

const POSTS: { title: string; program: ProgramName }[] = [
  { title: "A post on caching", program: "cache" },
  { title: "A post on agents", program: "agents" },
  { title: "A post on testing", program: "test" },
  { title: "A post on training", program: "curve" },
  { title: "A post on attention", program: "attention" },
  { title: "A post on sorting", program: "sort" },
];
const MONTHS =
  "January February March April May June July August September".split(" ");
const START = [true, false, true];

/** A made-up blog that grows a month at a time. True is a month with a post. */
export default function LayersInTime() {
  const [months, setMonths] = useState(START);
  const posts = months.filter(Boolean).length;
  const layers = useMemo(
    () =>
      POSTS.slice(0, posts)
        .map(({ program }) => ({ program, topic: programs[program].topic }))
        .reverse(),
    [posts],
  );
  const aim = useMemo(
    () => ({ focus: 0, weights: layers.map(() => 1) }),
    [layers],
  );
  const isFull = months.length === MONTHS.length;
  const add = (isPost: boolean) => {
    setMonths([...months, isPost]);
  };

  let written = 0;
  const entries = months.map((isPost, index) => ({
    month: MONTHS[index],
    post: isPost ? POSTS[written++] : undefined,
  }));

  return (
    <>
      <div className={styles.columns}>
        <div className={styles.crop}>
          <Stack layers={layers} aim={aim} className={styles.stack} />
        </div>
        <ol className={styles.thread} aria-label="The stack, newest first">
          {entries.reverse().map(({ month, post }) => (
            <li key={month} className={post ? "" : styles.quiet}>
              {post && (
                <i
                  style={{
                    background: topicColour(programs[post.program].topic),
                  }}
                />
              )}
              {post
                ? `${post.title}, ${String(month)}`
                : `${String(month)}, quiet`}
            </li>
          ))}
          <li className={styles.bedrock}>2018, the old site. Bedrock.</li>
        </ol>
      </div>
      <div className={styles.controls}>
        <Button
          disabled={isFull || posts === POSTS.length}
          onClick={() => {
            add(true);
          }}
        >
          Write a post
        </Button>
        <Button
          disabled={isFull}
          onClick={() => {
            add(false);
          }}
        >
          Let a month pass
        </Button>
        <Button
          onClick={() => {
            setMonths(START);
          }}
        >
          Start over
        </Button>
      </div>
    </>
  );
}
