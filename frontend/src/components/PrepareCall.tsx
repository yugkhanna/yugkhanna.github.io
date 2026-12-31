import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import {
  type CallPlan,
  MAX_NOTES_LENGTH,
  MAX_PROBLEM_LENGTH,
  bookingWithNotes,
  prepareCall,
  toNotes,
} from "../lib/agent";
import bookCall from "./BookCall.module.css";
import { Button } from "./Button";
import styles from "./PrepareCall.module.css";

/** An optional way into a call: describe a problem, get an agenda, change it, then book. */
export function PrepareCall({ url }: { url: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  return (
    <div className={styles.prepare}>
      <Button
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
      >
        Prepare for our call
      </Button>
      <div id={id} hidden={!isOpen}>
        <PrepareForm url={url} />
      </div>
    </div>
  );
}

type Draft =
  | { status: "none" | "loading" }
  | { status: "ready"; plan: CallPlan }
  | { status: "failed" };

function PrepareForm({ url }: { url: string }) {
  const [draft, setDraft] = useState<Draft>({ status: "none" });
  const [notes, setNotes] = useState("");
  /** What a failed draft put in the notes, to tell it from better words. */
  const copied = useRef("");
  const notesField = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const isLoading = draft.status === "loading";
  const hasNotes = draft.status === "ready" || draft.status === "failed";

  useEffect(() => {
    if (hasNotes) notesField.current?.focus();
  }, [hasNotes]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = new FormData(event.currentTarget).get("problem");
    if (isLoading || typeof problem !== "string" || !problem.trim()) return;
    setDraft({ status: "loading" });
    try {
      const plan = await prepareCall(problem.trim());
      setNotes(toNotes(plan));
      setDraft({ status: "ready", plan });
    } catch {
      // The visitor's own words are still useful notes, unless there are better ones already.
      if (notes === copied.current) {
        copied.current = problem.trim();
        setNotes(copied.current);
      }
      setDraft({ status: "failed" });
    }
  };

  return (
    <>
      <form
        className={styles.form}
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        <label htmlFor={`${id}-problem`}>What are you stuck on?</label>
        <textarea
          id={`${id}-problem`}
          name="problem"
          rows={4}
          required
          maxLength={MAX_PROBLEM_LENGTH}
          aria-describedby={`${id}-privacy`}
        />
        <p id={`${id}-privacy`} className={styles.small}>
          An AI model reads this to draft an agenda. This site doesn’t keep it.
          Leave out anything confidential.
        </p>
        <Button type="submit" disabled={isLoading}>
          {isLoading
            ? "Drafting an agenda"
            : hasNotes
              ? "Draft again and replace the notes"
              : "Draft an agenda"}
        </Button>
      </form>
      <div aria-live="polite">
        {draft.status === "failed" && (
          <p className={styles.small}>
            The AI isn’t available right now. You can still write the notes
            below and take them to the booking page.
          </p>
        )}
        {draft.status === "ready" && <Posts plan={draft.plan} />}
      </div>
      <div className={styles.form} hidden={!hasNotes}>
        <label htmlFor={`${id}-notes`}>Notes for the call</label>
        <textarea
          id={`${id}-notes`}
          ref={notesField}
          rows={11}
          maxLength={MAX_NOTES_LENGTH}
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
          }}
        />
        <p className={styles.small}>
          Change anything you like. Yug only sees this if you book.
        </p>
        <a className={bookCall.button} href={bookingWithNotes(url, notes)}>
          Continue to booking
        </a>
      </div>
    </>
  );
}

function Posts({ plan: { answered_by, posts } }: { plan: CallPlan }) {
  return (
    <>
      {answered_by && (
        <p className={styles.found}>
          You may not need the call. This post might already answer it:{" "}
          <Link to={`/blog/${answered_by.slug}`}>{answered_by.title}</Link>
        </p>
      )}
      {posts.length > 0 && (
        <p className={styles.found}>
          Worth reading first:{" "}
          {posts.map(({ slug, title }, index) => (
            <span key={slug}>
              {index > 0 && ", "}
              <Link to={`/blog/${slug}`}>{title}</Link>
            </span>
          ))}
        </p>
      )}
    </>
  );
}
