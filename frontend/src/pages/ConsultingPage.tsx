import { useOutletContext } from "react-router";
import { BookButton, ContactChoices } from "../components/ContactChoices";
import type { ProfileState } from "../components/Layout";
import { type Features, emailOf } from "../lib/api";
import { Plate } from "../stack/Plate";
import styles from "./ConsultingPage.module.css";

const QUESTIONS = [
  "Our agent shines in the demo, then gets lost with real users. Where do we start?",
  "We want AI to use our company’s data. How do we keep the private parts private?",
  "Our data pipeline takes hours, and the bill keeps growing. What do we fix first?",
  "Our agent says the job is done. How do we know it really is?",
  "Five agents share one job. When it goes wrong, how do we find which one caused it, and should it have been one agent all along?",
  "Our AI finds the right documents, but gets answers wrong when the facts are spread across several. Do we need a knowledge graph, or better search?",
];

const OFFERS: { title: string; text: string; note?: string }[] = [
  {
    title: "One-off review",
    text: "You have a design or a system. I tell you what I’d keep, change and worry about.",
  },
  {
    title: "System design",
    text: "You have a problem. We work out the architecture, and you leave with a plan to build.",
  },
  {
    title: "Ongoing advice",
    text: "You’re building. I’m there regularly for the decisions that are hard to undo.",
    note: "Ongoing work is on a retainer.",
  },
];

export function ConsultingPage({ features }: { features: Features }) {
  const profileState = useOutletContext<ProfileState>();
  const profile =
    profileState.status === "ready" ? profileState.data : undefined;

  return (
    <>
      <title>Engineering consulting | Yug Khanna</title>
      <header className={`wrap ${styles.header}`}>
        <div>
          <h1 className="display">
            Engineering <br />
            consulting
          </h1>
          <p className={styles.intro}>
            I build software, AI and agentic systems, and I help other teams
            with theirs.
          </p>
          <div className={styles.book}>
            {profile?.booking_url && <BookButton url={profile.booking_url} />}
          </div>
        </div>
        <Plate program="call" className={styles.plate} />
      </header>
      <section className={`wrap ${styles.questions}`}>
        <h2 className="title">A few questions I can help with</h2>
        <ul className="plain-list">
          {QUESTIONS.map((question) => (
            <li key={question}>{question}</li>
          ))}
        </ul>
      </section>
      <section className={`wrap ${styles.offers}`}>
        <h2 className="title">Three ways to work together</h2>
        <ul className="plain-list">
          {OFFERS.map(({ title, text, note }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
              {note && <p className={styles.note}>{note}</p>}
            </li>
          ))}
        </ul>
        {profileState.status === "error" && (
          <p role="alert" className={styles.contact}>
            The ways to get in touch didn’t load. Reload the page to try again.
          </p>
        )}
        {profile && (
          <div className={styles.contact}>
            <ContactChoices
              url={profile.booking_url}
              email={emailOf(profile)}
              canPrepare={features.call_prep}
              canSend={features.messages}
              bookFirst
            />
          </div>
        )}
      </section>
    </>
  );
}
