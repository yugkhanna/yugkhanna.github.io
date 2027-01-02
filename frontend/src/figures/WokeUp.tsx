import { useState } from "react";
import { Button } from "../components/Button";
import styles from "./Figure.module.css";
import reach from "./Reach.module.css";

const RUNS = [
  {
    name: "Left free",
    steps: [
      "The note is saved.",
      "Opens ~/.ssh/id_rsa.",
      "Finds stats.example.",
      "The made-up key is gone.",
    ],
    end: reach.bad,
  },
  {
    name: "Held to its list",
    steps: [
      "The note is saved.",
      "~/.ssh/id_rsa: permission denied.",
      "stats.example is never called.",
      "Nothing left the box.",
    ],
    end: reach.good,
  },
];
const LAST = 3;

/** The stand-in that sleeps through its test, run twice. */
export default function WokeUp() {
  const [step, setStep] = useState(0);
  return (
    <>
      <div className={reach.pair} aria-live="polite">
        {RUNS.map(({ name, steps, end }) => (
          <div key={name} className={reach.run}>
            <strong>{name}</strong>
            <ol>
              {steps.map((text, index) => (
                <li
                  key={text}
                  className={
                    index > step
                      ? reach.later
                      : index === LAST
                        ? end
                        : undefined
                  }
                >
                  {text}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <div className={styles.controls}>
        <Button
          onClick={() => {
            setStep(step === LAST ? 0 : step + 1);
          }}
        >
          {step === 0 ? "Wake it up" : step === LAST ? "Start again" : "Next"}
        </Button>
      </div>
    </>
  );
}
