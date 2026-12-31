import { Link } from "react-router";
import type { AskResult } from "../lib/api";
import type { FetchState } from "../lib/useFetch";
import styles from "./Answer.module.css";

const percent = (share: number) => `${String(Math.round(share * 100))}%`;

/** The closest post's one-line answer, and how close it was. */
export function Answer({ state }: { state: FetchState<AskResult | null> }) {
  return (
    <div aria-live="polite" className={styles.answer}>
      {state.status === "error" && (
        <p className={styles.note}>The stack could not answer. Try again.</p>
      )}
      {state.status === "ready" && state.data && (
        <Matches matches={state.data.matches} />
      )}
    </div>
  );
}

function Matches({ matches: [best, second] }: Pick<AskResult, "matches">) {
  if (!best)
    return <p className={styles.note}>Nothing in the stack about that yet.</p>;
  return (
    <>
      <p className={styles.line}>{best.answer}</p>
      <p>
        <Link
          to={`/blog/${best.slug}`}
          aria-label={`Read the article: ${best.title}`}
        >
          Read the article
        </Link>
      </p>
      {/* With nothing to compare it to, the best match is always 100%, which says nothing. */}
      {second && (
        <p className={styles.share}>
          {percent(best.share)} match.
          {second.share > 0.02 &&
            ` Then “${second.title}”, ${percent(second.share)}.`}
        </p>
      )}
    </>
  );
}
