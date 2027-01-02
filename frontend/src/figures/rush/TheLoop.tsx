import { useState } from "react";
import { Button } from "../../components/Button";
import figure from "../Figure.module.css";
import { Bars } from "./Bars";
import styles from "./Rush.module.css";
import { realRun } from "./results";

const STEPS = [
  {
    name: "An agent goes off to use a tool.",
    text: "Its conversation is saved on the server, so that the next step only has to read what is new.",
  },
  {
    name: "Somebody else needs the room.",
    text: "The rush brought more agents than the server has room for. The conversation that was used longest ago is dropped.",
  },
  {
    name: "The agent is back. Its work is gone.",
    text: "The server reads the whole conversation again from the first word. On our server that takes about four times as long.",
  },
  {
    name: "Everybody waits longer.",
    text: "Agents stay longer, so more of them are inside at once, so more work is dropped. Nothing in this circle needs the rush any more.",
  },
];

/** Steps a minute, all from the run with an open door. */
const minutes = realRun("none")?.minutes.slice(0, -1) ?? [];
const best = Math.max(...minutes.map(({ steps }) => steps));
const lost = minutes.filter(({ kept }) => kept !== null && kept < 0.01);
const redone = lost.reduce((sum, { steps }) => sum + steps, 0) / lost.length;
/** New agents a second, with 20 steps each. */
const NEEDED = 0.07 * 20 * 60;

export default function TheLoop() {
  const [step, setStep] = useState(0);
  return (
    <>
      <div className={styles.loop}>
        {STEPS.map(({ name }, index) => (
          <div key={name} className={index === step ? styles.now : undefined}>
            {name}
          </div>
        ))}
      </div>
      <p className={figure.explain} aria-live="polite">
        {STEPS[step]?.text}
      </p>
      <div className={figure.controls}>
        <Button
          onClick={() => {
            setStep((step + 1) % STEPS.length);
          }}
        >
          {step === STEPS.length - 1 ? "And round again" : "Next"}
        </Button>
      </div>
      <p className={figure.chartTitle} style={{ marginTop: 22 }}>
        Steps in a minute, on the real server
      </p>
      <Bars
        say={(value) => String(Math.round(value))}
        bars={[
          { name: "Can do, work kept", value: best, kind: "good" },
          { name: "Asked for, no rush", value: NEEDED },
          { name: "Can do, work lost", value: redone, kind: "cheat" },
        ]}
      />
    </>
  );
}
