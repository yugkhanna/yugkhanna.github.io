import { useOutletContext } from "react-router";
import type { ProfileState } from "../components/Layout";
import type { Profile } from "../lib/api";
import { Plate } from "../stack/Plate";
import styles from "./WorkPage.module.css";

export function WorkPage() {
  const state = useOutletContext<ProfileState>();
  return (
    <>
      <title>Work | Yug Khanna</title>
      {state.status === "loading" && <p className="wrap">Loading…</p>}
      {state.status === "error" && (
        <p role="alert" className="wrap">
          Could not load this page.
        </p>
      )}
      {state.status === "ready" && <Work profile={state.data} />}
    </>
  );
}

function Work({ profile: { projects, roles, skills } }: { profile: Profile }) {
  return (
    <>
      <h1 className={`wrap display ${styles.heading}`}>
        {projects.length > 0 ? "What I built" : "My work"}
      </h1>
      {projects.length > 0 && (
        <ul className={`plain-list ${styles.projects}`}>
          {projects.map(({ name, summary, program, url }, index) => (
            <li key={index}>
              <Plate program={program} className={styles.projectPlate} />
              <div className={styles.projectText}>
                <h2>{url ? <a href={url}>{name}</a> : name}</h2>
                {summary && <p>{summary}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {roles.length > 0 && (
        <section className={`wrap ${styles.section}`}>
          <h2 className="title">Where I was</h2>
          <ol className={`plain-list ${styles.roles}`}>
            {roles.map(({ title, place, years }) => (
              <li key={title}>
                <h3>{title}</h3>
                <span>{place}</span>
                <span className={styles.years}>{years}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {skills.length > 0 && (
        <section className={`wrap ${styles.section}`}>
          <h2 className="title">What I build with</h2>
          <ul className={`plain-list ${styles.skills}`}>
            {skills.map(({ name, detail, program }) => (
              <li key={name}>
                <Plate
                  program={program}
                  label=""
                  className={styles.skillPlate}
                />
                <h3>{name}</h3>
                {detail && <p>{detail}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
