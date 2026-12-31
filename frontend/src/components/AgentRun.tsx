import { Link } from "react-router";
import type { AgentEvent, StepEvent } from "../lib/agent";
import { formatDay } from "../lib/dates";
import type { AgentRun as Run } from "../lib/useAgentRun";
import styles from "./AgentRun.module.css";

const WHY_NOT: Record<string, string> = {
  limit: "The agent has done all it can for now.",
  declined: "The agent won’t answer that one.",
};

const find = <T extends AgentEvent["type"]>(events: AgentEvent[], type: T) =>
  events.find(
    (event): event is Extract<AgentEvent, { type: T }> => event.type === type,
  );

const count = (n: number, thing: string) =>
  `${n.toLocaleString("en")} ${thing}${n === 1 ? "" : "s"}`;

/** Less than a cent needs more digits than money usually gets. */
const price = (dollars: number) =>
  `$${dollars.toFixed(dollars < 0.01 ? 4 : 2)}`;

/** What the agent is doing, one line for each step, and then its answer. */
export function AgentRun({ run: { events, isRunning } }: { run: Run }) {
  const steps = events.filter((event) => event.type === "step");
  const replay = find(events, "replay");
  const answer = find(events, "answer");
  const usage = find(events, "usage");
  const error = find(events, "error");
  return (
    <div aria-live="polite" className={styles.run}>
      {replay && (
        <p className={styles.small}>
          A replay of a real run from {formatDay(replay.recorded_at)}. Ask your
          own question to start a new one.
        </p>
      )}
      <ol className={`plain-list ${styles.steps}`} aria-label="Agent’s steps">
        {steps.map((step, index) => (
          <li key={index}>
            <Step step={step} />
          </li>
        ))}
        {isRunning && !answer && !error && (
          <li className={styles.pending}>
            {steps.length ? "Thinking about that" : "Deciding where to look"}
          </li>
        )}
      </ol>
      {answer && (
        <>
          <p className={styles.answer}>{answer.text}</p>
          {answer.posts.length > 0 && (
            <p>
              From{" "}
              {answer.posts.map(({ slug, title }, index) => (
                <span key={slug}>
                  {index > 0 && ", "}
                  <Link to={`/blog/${slug}`}>{title}</Link>
                </span>
              ))}
            </p>
          )}
          <p className={styles.small}>
            An AI wrote this from what it read here, and it can be wrong.
            {usage &&
              ` It took ${count(usage.steps, "step")}, ${count(usage.tokens, "token")}, ${count(usage.seconds, "second")} and ${price(usage.dollars)}.`}
          </p>
        </>
      )}
      {error && (
        <p className={styles.small}>
          {WHY_NOT[error.reason] ?? "The agent isn’t available right now."} Here
          is a plain word search instead.
        </p>
      )}
    </div>
  );
}

function Step({ step: { tool, detail, posts } }: { step: StepEvent }) {
  if (tool === "read_about_yug") return "Read about Yug";
  if (tool === "read_post") return `Read “${detail}”`;
  return `Searched for “${detail}” and found ${posts.length ? count(posts.length, "post") : "nothing"}`;
}
