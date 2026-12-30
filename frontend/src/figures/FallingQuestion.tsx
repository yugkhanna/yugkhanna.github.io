import { type FormEvent, useMemo, useState } from "react";
import { Button } from "../components/Button";
import { MAX_QUESTION_LENGTH } from "../lib/api";
import { Stack } from "../stack/Stack";
import { type Layer } from "../stack/views";
import styles from "./Figure.module.css";

const POSTS: (Layer & { title: string; words: string[] })[] = [
  {
    title: "Agents",
    program: "agents",
    topic: "agents",
    words: ["agent", "tool", "maze", "search", "lost"],
  },
  {
    title: "Caching",
    program: "cache",
    topic: "software",
    words: ["cache", "caching", "slow", "fast", "memory", "remember"],
  },
  {
    title: "Attention",
    program: "attention",
    topic: "models",
    words: ["attention", "model", "word", "language", "remember"],
  },
  {
    title: "Testing",
    program: "test",
    topic: "software",
    words: ["test", "testing", "break", "bug"],
  },
];
const QUESTIONS = [
  "Why is my site slow to remember me?",
  "How do agents use a tool?",
  "What does a model remember?",
];

/** The idea behind backend/app/ask.py, cut down to words that match exactly. */
export function scorePosts(question: string) {
  const asked = new Set(
    (question.toLowerCase().match(/[a-z]+/g) ?? []).map((word) =>
      word.length > 3 ? word.replace(/(?<!s)s$/, "") : word,
    ),
  );
  const found = POSTS.map(({ words }) =>
    words.filter((word) => asked.has(word)),
  );
  // Exponentials make a clear winner stand out.
  const powers = found.map(({ length }) =>
    length > 0 ? Math.exp(1.4 * length) : 0,
  );
  const total = powers.reduce((sum, power) => sum + power, 0);
  return found.map((words, index) => ({
    words,
    share: total > 0 ? (powers[index] ?? 0) / total : 0,
  }));
}

export default function FallingQuestion() {
  const [question, setQuestion] = useState(QUESTIONS[0] ?? "");
  const scores = useMemo(() => scorePosts(question), [question]);
  const aim = useMemo(() => {
    const weights = scores.map(({ share }) => share);
    const best = Math.max(...weights);
    return best > 0 ? { focus: weights.indexOf(best), weights } : null;
  }, [scores]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const asked = new FormData(event.currentTarget).get("figure-question");
    if (typeof asked === "string" && asked.trim()) setQuestion(asked.trim());
  };

  return (
    <>
      <form onSubmit={submit}>
        <label htmlFor="figure-question" className={styles.label}>
          Drop a question through this small stack
        </label>
        <div className={styles.controls}>
          <input
            id="figure-question"
            name="figure-question"
            className={styles.field}
            autoComplete="off"
            maxLength={MAX_QUESTION_LENGTH}
            placeholder={QUESTIONS[0]}
          />
          <Button type="submit">Drop it</Button>
        </div>
      </form>
      <div className={styles.controls}>
        {QUESTIONS.map((suggestion) => (
          <Button
            key={suggestion}
            aria-pressed={suggestion === question}
            onClick={() => {
              setQuestion(suggestion);
            }}
          >
            {suggestion}
          </Button>
        ))}
      </div>
      <div className={styles.columns}>
        <Stack layers={POSTS} aim={aim} className={styles.stack} />
        <div aria-live="polite">
          <p>{aim ? `“${question}”` : "Nothing in this stack about that."}</p>
          <ul className={styles.scores}>
            {POSTS.map(({ title }, index) => {
              const { words = [], share = 0 } = scores[index] ?? {};
              return (
                <li key={title}>
                  <span>
                    <span>
                      {title}
                      {words.length > 0 && `: ${words.join(", ")}`}
                    </span>
                    {`${String(Math.round(share * 100))}%`}
                  </span>
                  <div
                    className={styles.bar}
                    style={{ width: `${String(share * 100)}%` }}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </>
  );
}
