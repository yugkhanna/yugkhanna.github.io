import { useId, useState } from "react";
import { Plate } from "../stack/Plate";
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

/** The invitation at the end of the home page: a message, a consultation, or both. */
export function BookCall({
  url,
  email,
  canPrepare,
  canSend,
}: {
  url: string | null;
  email: string | null;
  canPrepare: boolean;
  canSend: boolean;
}) {
  const [isWriting, setIsWriting] = useState(false);
  const id = useId();
  return (
    <section className={`wrap ${styles.section}`}>
      <Plate program="call" className={styles.plate} />
      <div>
        <h2 className="title">Stuck on something?</h2>
        <p className={styles.text}>
          {email &&
            "Send me a message about anything, a quick hello included. "}
          {url &&
            "Or book 15 minutes with a problem or a half-formed idea, and we work on it together."}
        </p>
        <div className={styles.choices}>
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
          {url && <BookButton url={url} />}
        </div>
        {email && (
          <div id={id} hidden={!isWriting}>
            <MessageForm email={email} canSend={canSend} />
          </div>
        )}
        {url && canPrepare && !isPlaceholder(url) && <PrepareCall url={url} />}
      </div>
    </section>
  );
}
