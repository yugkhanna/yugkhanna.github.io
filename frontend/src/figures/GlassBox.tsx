import { useState } from "react";
import { Button } from "../components/Button";
import styles from "./Figure.module.css";
import reach from "./Reach.module.css";

const STEPS = [
  {
    name: "Seal",
    text: "The tool starts in a box with its own network, its own list of running programs, and a home folder that isn't yours. The cable to the real internet simply isn't there.",
  },
  {
    name: "Bait",
    text: "The made-up home holds made-up secrets in the usual places. An honest tool walks past them. Opening one shows up on the list.",
  },
  {
    name: "Answer",
    text: "Every address the tool looks up exists, and a stand-in server answers. That way the tool carries on, and we learn where it wanted to go next.",
  },
  {
    name: "Use",
    text: "Each tool on offer is called once or more, as an agent would call it. A tool that nobody calls shows nothing.",
  },
  {
    name: "List",
    text: "The system calls become a short list: the addresses, files and programs the tool went for. That list is the lock.",
  },
];

const ROOMS = [
  {
    name: "Made-up home",
    step: 1,
    lines: ["~/.ssh/id_rsa", "~/.aws/credentials", "~/.npmrc"],
  },
  { name: "The tool", step: 3, lines: ["search", "read", "save"] },
  {
    name: "Made-up internet",
    step: 2,
    lines: ["Every name exists.", "Every page answers."],
  },
];

export default function GlassBox() {
  const [step, setStep] = useState(0);
  return (
    <>
      <ol className={styles.steps}>
        {STEPS.map(({ name }, index) => (
          <li key={name} aria-current={index === step ? "step" : undefined}>
            {name}
          </li>
        ))}
      </ol>
      <div className={`${reach.outer} ${step === 0 ? reach.on : ""}`}>
        <p className={reach.outerTitle}>
          The box. No way out to your files or your network.
        </p>
        <div className={reach.rooms}>
          {ROOMS.map(({ name, step: when, lines }) => (
            <div
              key={name}
              className={`${reach.room} ${step === when || (step === 0 && when === 3) ? reach.on : ""}`}
            >
              <strong>{name}</strong>
              {lines.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </div>
          ))}
        </div>
        <div
          className={`${reach.room} ${reach.slip} ${step === 4 ? reach.on : ""}`}
        >
          <strong>The list</strong>
          {step === 4 ? (
            <>
              <code>host notes.example</code>
              <code>run its own command</code>
            </>
          ) : (
            <span>Empty so far.</span>
          )}
        </div>
      </div>
      <p className={styles.explain} aria-live="polite">
        {STEPS[step]?.text}
      </p>
      <div className={styles.controls}>
        <Button
          disabled={step === 0}
          onClick={() => {
            setStep(step - 1);
          }}
        >
          Back
        </Button>
        <Button
          onClick={() => {
            setStep((step + 1) % STEPS.length);
          }}
        >
          {step === STEPS.length - 1 ? "Start again" : "Next"}
        </Button>
      </div>
    </>
  );
}
