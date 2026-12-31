import { Plate } from "../stack/Plate";
import styles from "./BookCall.module.css";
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

/** The invitation at the end of the home page. */
export function BookCall({
  url,
  canPrepare,
}: {
  url: string;
  canPrepare: boolean;
}) {
  return (
    <section className={`wrap ${styles.section}`}>
      <Plate program="call" className={styles.plate} />
      <div>
        <h2 className="title">Stuck on something?</h2>
        <p className={styles.text}>
          Bring me a problem or a half-formed idea. We take 15 minutes and work
          on it together.
        </p>
        <BookButton url={url} />
        {canPrepare && !isPlaceholder(url) && <PrepareCall url={url} />}
      </div>
    </section>
  );
}
