import { useId, useState } from "react";
import styles from "./BookCall.module.css";
import { MessageForm } from "./MessageForm";
import { PrepareCall } from "./PrepareCall";

const isPlaceholder = (url: string) => url.startsWith("[");

/** Goes to Yug's booking page. Until there is one, preview sites show it without a link. */
export function BookButton({ url }: { url: string }) {
  return (
    <a
      className={styles.button}
      {...(isPlaceholder(url)
        ? { title: "Needs a booking link", "aria-disabled": true, role: "link" }
        : { href: url })}
    >
      Book a 15 min consultation
    </a>
  );
}

export interface ContactProps {
  url: string | null;
  email: string | null;
  canPrepare: boolean;
  canSend: boolean;
  /** Puts the consultation before the message. */
  bookFirst?: boolean;
}

/** The two ways to reach Yug, each with its form: a message and a consultation. */
export function ContactChoices({
  url,
  email,
  canPrepare,
  canSend,
  bookFirst = false,
}: ContactProps) {
  const [isWriting, setIsWriting] = useState(false);
  const id = useId();
  const bookButton = url && <BookButton url={url} />;
  return (
    <>
      <div className={styles.choices}>
        {bookFirst && bookButton}
        {email && (
          <button
            type="button"
            className={`${styles.button} ${styles.light}`}
            aria-expanded={isWriting}
            aria-controls={id}
            onClick={() => {
              setIsWriting(!isWriting);
            }}
          >
            Send a message
          </button>
        )}
        {!bookFirst && bookButton}
      </div>
      {email && (
        <div id={id} hidden={!isWriting}>
          <MessageForm email={email} canSend={canSend} />
        </div>
      )}
      {url && canPrepare && !isPlaceholder(url) && <PrepareCall url={url} />}
    </>
  );
}
