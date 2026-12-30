import { useMemo, useState } from "react";
import { Button } from "../components/Button";
import type { ProgramName } from "../lib/api";
import { Plate } from "../stack/Plate";
import { BoxList } from "../stack/boxes";
import { SIZE } from "../stack/grid";
import { Simulation } from "../stack/simulation";
import styles from "./Figure.module.css";

const PAGES: ProgramName[] = ["test", "waves", "sort"];
const STEPS = [
  {
    name: "Step",
    text: "The program moves on by one step. All it knows is a grid of 576 blocks.",
  },
  {
    name: "List",
    text: "Every value becomes a box: ten numbers for its place, size, glow, shadow and colour. With the slab underneath, that is 577 boxes in one list.",
  },
  {
    name: "Draw",
    text: "One instruction draws the whole list on a surface nobody sees. The canvases on the page are still empty.",
  },
  {
    name: "Copy",
    text: "The finished picture is copied to the plate's own canvas. That canvas is an ordinary one, and browsers allow plenty of those.",
  },
  {
    name: "Repeat",
    text: "The hidden surface is wiped and used again for the next plate on the screen. A page of any length needs one surface.",
  },
];

export default function OneFrame() {
  const [step, setStep] = useState(0);
  const [simulations] = useState(() =>
    PAGES.map((name) => new Simulation(name)),
  );
  const [first] = simulations;
  const boxes = useMemo(() => {
    const list = new BoxList();
    if (first) list.addPlate(first, 2);
    return list;
  }, [first]);
  const filled = step < 3 ? 0 : step === 3 ? 1 : PAGES.length;
  const drawing = step === 4 ? PAGES.length - 1 : 0;

  return (
    <>
      <ol className={styles.steps}>
        {STEPS.map(({ name }, index) => (
          <li key={name} aria-current={index === step ? "step" : undefined}>
            {name}
          </li>
        ))}
      </ol>
      <div className={styles.scene}>
        {step === 0 && first && (
          <svg
            viewBox="0 0 24 24"
            className={styles.values}
            role="img"
            aria-label="A flat grid of 24 by 24 squares. The stronger the square, the higher its value."
          >
            {Array.from(first.height, (height, cell) => (
              <rect
                key={cell}
                x={(cell % SIZE) + 0.05}
                y={Math.floor(cell / SIZE) + 0.05}
                width={0.9}
                height={0.9}
                fill="var(--ink)"
                fillOpacity={0.06 + height}
              />
            ))}
          </svg>
        )}
        {step === 1 && (
          <div className={styles.numbers} tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {["Box", "x", "y", "z", "Width", "Height", "Glow"].map(
                    (name) => (
                      <th key={name}>{name}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {[0, 26, 27, 28, 576].map((index) => {
                  const box = boxes.at(index);
                  return (
                    <tr key={index}>
                      <td>{index + 1}</td>
                      {[
                        box.x,
                        box.y,
                        box.z,
                        box.width,
                        box.height,
                        box.glow,
                      ].map((value, column) => (
                        <td key={column}>{value.toFixed(2)}</td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {step >= 2 && (
          <div className={styles.surfaces}>
            <div className={styles.hidden}>
              <p>The hidden surface</p>
              <Plate
                key={drawing}
                program={PAGES[drawing] ?? "waves"}
                {...(simulations[drawing]
                  ? { simulation: simulations[drawing] }
                  : {})}
                label="A plate, drawn on the hidden surface."
              />
            </div>
            <div className={styles.pages}>
              <p>The page</p>
              {PAGES.map((program, index) => (
                <div key={program} className={styles.page}>
                  {index < filled && (
                    <Plate
                      program={program}
                      isCopy={index === drawing}
                      {...(simulations[index]
                        ? { simulation: simulations[index] }
                        : {})}
                      label={`Canvas ${String(index + 1)}, filled in.`}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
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
          {step === STEPS.length - 1 ? "Next frame" : "Next"}
        </Button>
      </div>
    </>
  );
}
