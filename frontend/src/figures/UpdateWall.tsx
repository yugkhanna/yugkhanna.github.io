import { useState } from "react";
import { Button } from "../components/Button";
import styles from "./Figure.module.css";
import reach from "./Reach.module.css";
import {
  type Release,
  count,
  describePower,
  isToolChange,
  servers,
  totals,
} from "./reach";

const QUESTIONS = [
  {
    ask: "Did any file change?",
    test: ({ update }: Release) => update?.files === true,
  },
  { ask: "Did the tools or their words change?", test: isToolChange },
  {
    ask: "Did it reach for something new?",
    test: ({ update }: Release) => (update?.fresh.length ?? 0) > 0,
  },
];
const NEW_POWER = 2;

const wall = servers.map(({ id, name, releases }) => ({
  id,
  name,
  updates: releases.filter(({ update }) => update !== null),
}));

function Wall({ question }: { question: number }) {
  const test = QUESTIONS[question]?.test ?? (() => false);
  const lit = wall.flatMap(({ updates }) => updates.filter(test)).length;
  return (
    <>
      <p className={reach.count} aria-live="polite">
        {lit} of {totals.updates} updates
      </p>
      <div className={reach.wall} aria-hidden="true">
        {wall.map(({ id, name, updates }) => (
          <div key={id} className={reach.row}>
            {name}
            <div className={reach.tiles}>
              {updates.map((release) => (
                <i
                  key={release.version}
                  title={`${name} ${release.version}`}
                  className={
                    test(release) ? `${reach.tile} ${reach.lit}` : reach.tile
                  }
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/** The alarm that a content lock rings. */
export function EveryAlarm() {
  return <Wall question={0} />;
}

/** The same updates, asked three different questions. */
export function QuietAlarm() {
  const [question, setQuestion] = useState(NEW_POWER);
  return (
    <>
      <div
        role="group"
        aria-label="What to ask of each update"
        className={styles.controls}
      >
        {QUESTIONS.map(({ ask }, index) => (
          <Button
            key={ask}
            aria-pressed={index === question}
            onClick={() => {
              setQuestion(index);
            }}
          >
            {ask}
          </Button>
        ))}
      </div>
      <Wall question={question} />
      <ul className={reach.list} hidden={question !== NEW_POWER}>
        {wall.flatMap(({ name, updates }) =>
          updates
            .filter(QUESTIONS[NEW_POWER]?.test ?? (() => false))
            .map(({ version, update }) => (
              <li key={name + version}>
                <strong>
                  {name} {version}
                </strong>
                : {update?.fresh.map(describePower).join(", ")}
              </li>
            )),
        )}
      </ul>
      <p hidden={question === NEW_POWER}>
        {count(totals.updates, "update")} of {count(wall.length, "server")}, and
        somebody has to read every lit one.
      </p>
    </>
  );
}
