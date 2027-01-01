import { Plate } from "../stack/Plate";
import styles from "./BookCall.module.css";
import { ContactChoices, type ContactProps } from "./ContactChoices";

/** The invitation at the end of the home page: a message, a consultation, or both. */
export function BookCall(contact: ContactProps) {
  const { url, email } = contact;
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
        <ContactChoices {...contact} />
      </div>
    </section>
  );
}
