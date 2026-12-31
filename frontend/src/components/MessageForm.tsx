import { type FormEvent, useId, useState } from "react";
import { MAX_MESSAGE_LENGTH, sendMessage, toMailto } from "../lib/messages";
import bookCall from "./BookCall.module.css";
import styles from "./form.module.css";

interface Props {
  /** Yug's address. */
  email: string;
  /** Whether the site can send it. If not, it opens in the visitor's own email app. */
  canSend: boolean;
}

export function MessageForm({ email, canSend }: Props) {
  const [status, setStatus] = useState<
    "writing" | "sending" | "sent" | "failed"
  >("writing");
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
    setStatus("sending");
    try {
      await sendMessage({
        message: message.trim(),
        name: read("name"),
        email: read("email"),
        website: read("website"),
      });
      setMessage("");
      setStatus("sent");
    } catch {
      setStatus("failed");
    }
  };

  return (
    <>
      <div role="status">
        {status === "sent" && (
          <p className={styles.sent}>Sent. Thank you for writing!</p>
        )}
      </div>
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
                required
                maxLength={80}
                pattern=".*\S.*"
                title="Your name"
                readOnly={status === "sending"}
              />
              <label htmlFor={`${id}-email`}>
                Your email, if you’d like a reply
              </label>
              <input
                id={`${id}-email`}
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                pattern="[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+"
                title="An address like name@example.com"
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
        {status === "failed" && (
          <p className={styles.small}>
            That didn’t send. Try again, or{" "}
            <a href={mailto.href}>send it from your email app</a>.
            {!mailto.fits && " It’s too long to fill in, so copy it first."}
          </p>
        )}
      </div>
    </>
  );
}
