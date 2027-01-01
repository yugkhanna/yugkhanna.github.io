import { useMemo, useState } from "react";
import { Button } from "../components/Button";
import type { ProgramName } from "../lib/api";
import { Plate } from "../stack/Plate";
import { SIZE, cellAt } from "../stack/grid";
import type { Program } from "../stack/programs";
import { Simulation } from "../stack/simulation";
import { stage } from "../stack/stage";
import styles from "./Figure.module.css";
import { Slider } from "./Slider";

interface Shape {
  rings: number;
  height: number;
  speed: number;
}

/** A program with three numbers the reader can change while it runs. */
export const ripples = (shape: Shape): Program => ({
  topic: "software",
  label: "Rings that spread from the middle of the plate.",
  start() {
    let time = 0;
    return (height, glow) => {
      time += shape.speed / 10;
      for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
          const far = Math.hypot(x - 11.5, y - 11.5) / SIZE;
          const wave =
            (1 + Math.sin(far * shape.rings * 2 * Math.PI - time)) / 2;
          height[cellAt(x, y)] = 0.03 + shape.height * wave;
          glow[cellAt(x, y)] = wave > 0.75 ? wave : 0;
        }
    };
  },
});

const BOARDS: { name: string; program: ProgramName; code: string }[] = [
  {
    name: "A maze",
    program: "agents",
    code: `for (const wall of walls) height[wall] = 0.2;
for (const tool of tools) height[tool] = 0.85;
height[agent] = 0.5;
glow[agent] = 1;`,
  },
  {
    name: "A wave",
    program: "waves",
    code: `// Each block is pulled towards its neighbours.
speed[cell] += 0.22 * (around - 4 * level[cell]);
level[cell] += speed[cell];
height[cell] = 0.24 + 0.9 * level[cell];`,
  },
  {
    name: "A queue",
    program: "python",
    code: `// The track is one long line, folded to fit.
for (let i = 0; i < length; i++) {
  const cell = track[(time - i) % track.length];
  height[cell] = i < 3 ? 0.62 : 0.24;
}`,
  },
];

export default function OneBoard() {
  const [chosen, setChosen] = useState(0);
  const [shape, setShape] = useState<Shape>({
    rings: 2,
    height: 0.5,
    speed: 4,
  });
  // The running program reads this object, so moving a slider does not restart it.
  const [live] = useState(() => ({ ...shape }));
  const board = BOARDS[chosen];
  const simulation = useMemo(
    () =>
      board
        ? new Simulation(board.program)
        : new Simulation("waves", ripples(live)),
    [board, live],
  );
  const change = (part: Partial<Shape>) => {
    const next = { ...shape, ...part };
    Object.assign(live, next);
    setShape(next);
    // Shows the change even while the plates are paused.
    if (!stage.isPlaying()) simulation.advance(1);
    stage.refresh();
  };

  return (
    <>
      <Plate
        program={board?.program ?? "waves"}
        topic="software"
        {...(board ? {} : { label: ripples(live).label })}
        simulation={simulation}
        className={styles.plate}
      />
      <div role="group" aria-label="Program" className={styles.controls}>
        {[...BOARDS.map(({ name }) => name), "Shape your own"].map(
          (name, index) => (
            <Button
              key={name}
              aria-pressed={index === chosen}
              onClick={() => {
                setChosen(index);
              }}
            >
              {name}
            </Button>
          ),
        )}
      </div>
      {!board && (
        <>
          <Slider
            label="Rings"
            value={shape.rings}
            min={0.5}
            max={6}
            step={0.5}
            onChange={(rings) => {
              change({ rings });
            }}
          />
          <Slider
            label="Height"
            value={shape.height}
            max={0.95}
            step={0.05}
            onChange={(height) => {
              change({ height });
            }}
          />
          <Slider
            label="Speed"
            value={shape.speed}
            max={10}
            onChange={(speed) => {
              change({ speed });
            }}
          />
        </>
      )}
      <pre tabIndex={0} className={styles.code}>
        <code>
          {board?.code ??
            `const far = Math.hypot(x - 11.5, y - 11.5) / 24;
const wave = (1 + Math.sin(far * ${String(shape.rings)} * 2 * Math.PI - time)) / 2;
height[cell] = 0.03 + ${String(shape.height)} * wave;
glow[cell] = wave > 0.75 ? wave : 0;`}
        </code>
      </pre>
    </>
  );
}
