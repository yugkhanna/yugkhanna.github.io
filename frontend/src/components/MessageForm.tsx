import { type FormEvent, useId, useState } from "react";
import { ApiError } from "../lib/api";
import { MAX_MESSAGE_LENGTH, sendMessage, toMailto } from "../lib/messages";
import bookCall from "./BookCall.module.css";
import { Button } from "./Button";
import styles from "./form.module.css";

interface Props {
  /** Yug's address. */
  email: string;
  /** Whether the site can send it. If not, it opens in the visitor's own email app. */
  canSend: boolean;
}

export function MessageForm({ email, canSend }: Props) {
  const [status, setStatus] = useState<
    "writing" | "sending" | "sent" | "refused" | "failed"
  >("writing");
  const [sentFrom, setSentFrom] = useState("");
  const [message, setMessage] = useState("");
  const id = useId();
  const mailto = toMailto(email, message);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!message.trim() || status === "sending") return;
    if (!canSend) {
      window.location.assign(mailto.href);
      return;
    }
    const data = new FormData(event.currentTarget);
    const read = (field: string) => {
      const value = data.get(field);
      return typeof value === "string" ? value.trim() : "";
    };
    const from = read("email");
    setStatus("sending");
    try {
      await sendMessage({
        message: message.trim(),
        name: read("name"),
        email: from,
        website: read("website"),
      });
      setMessage("");
      setSentFrom(from);
      setStatus("sent");
    } catch (error) {
      const isRefused = error instanceof ApiError && error.status === 422;
      setStatus(isRefused ? "refused" : "failed");
    }
  };

  return (
    <>
      <div role="status">
        {status === "sent" && (
          <>
            <p className={styles.sent}>Sent. Thank you for writing!</p>
            <p className={styles.small}>Replies will go to {sentFrom}.</p>
          </>
        )}
      </div>
      {status === "sent" && (
        <Button
          onClick={() => {
            setStatus("writing");
          }}
        >
          Write another message
        </Button>
      )}
      {status !== "sent" && (
        <form
          className={styles.form}
          onSubmit={(event) => {
            void submit(event);
          }}
        >
          {canSend && (
            <>
              <label htmlFor={`${id}-name`}>Your name</label>
              <input
                id={`${id}-name`}
                name="name"
                autoComplete="name"
                // "Write another message" disappears, so the keyboard continues here.
                autoFocus={sentFrom !== ""}
                required
                maxLength={80}
                pattern=".*\p{L}.*"
                title="Your name"
                readOnly={status === "sending"}
              />
              <label htmlFor={`${id}-email`}>Your email</label>
              <input
                id={`${id}-email`}
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                pattern="[^\s@<>,;.]+(\.[^\s@<>,;.]+)*@([^\s@<>,;.\-]([^\s@<>,;.]*[^\s@<>,;.\-])?\.)+[^\s@<>,;.\-][^\s@<>,;.]*[^\s@<>,;.\-]"
                title="An address like name@example.com"
                onChange={({ target }) => {
                  // Copied addresses can bring invisible characters, which browsers refuse.
                  const clean = target.value.replace(/\p{Cf}/gu, "");
                  if (clean !== target.value) target.value = clean;
                }}
                readOnly={status === "sending"}
              />
            </>
          )}
          <label htmlFor={`${id}-message`}>What’s on your mind?</label>
          <textarea
            id={`${id}-message`}
            rows={4}
            required
            maxLength={MAX_MESSAGE_LENGTH}
            readOnly={status === "sending"}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
            }}
          />
          {canSend ? (
            <>
              {/* A trap for bots, which fill in every field. */}
              <input
                name="website"
                hidden
                tabIndex={-1}
                autoComplete="off"
                aria-label="Leave this empty"
              />
            </>
          ) : (
            <p className={styles.small}>
              {mailto.fits
                ? "This opens your email app, with your message filled in."
                : "This opens your email app. Your message is too long to fill in, so copy it first."}{" "}
              No email app? Write to {email}.
            </p>
          )}
          <button
            type="submit"
            className={`${bookCall.button} ${styles.submit}`}
            disabled={status === "sending"}
          >
            {!canSend
              ? "Continue in your email app"
              : status === "sending"
                ? "Sending"
                : "Send"}
          </button>
        </form>
      )}
      <div role="alert">
        {(status === "refused" || status === "failed") && (
          <p className={styles.small}>
            That didn’t send.{" "}
            {status === "refused"
              ? "Check your name, email address and message"
              : "Try again"}
            , or <a href={mailto.href}>send it from your email app</a>.
            {!mailto.fits && " It’s too long to fill in, so copy it first."}
          </p>
        )}
      </div>
    </>
  );
}
