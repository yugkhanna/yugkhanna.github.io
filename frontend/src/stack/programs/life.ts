import { CELLS, SIZE, cellAt, createGrid, read } from "../grid";
import type { Program } from "./index";

const wrap = (value: number) => (value + SIZE) % SIZE;

/** One generation of Conway's game of life, on a plate whose edges join up. */
export function nextGeneration(alive: Uint8Array<ArrayBuffer>) {
  return alive.map((isAlive, cell) => {
    const x = cell % SIZE;
    const y = Math.floor(cell / SIZE);
    let neighbours = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        if (dx !== 0 || dy !== 0)
          neighbours += read(alive, cellAt(wrap(x + dx), wrap(y + dy)));
    return neighbours === 3 || (isAlive === 1 && neighbours === 2) ? 1 : 0;
  });
}

export const life: Program = {
  topic: "models",
  label: "Conway's game of life.",
  start({ random }) {
    const scatter = () =>
      new Uint8Array(CELLS).map(() => (random() < 0.3 ? 1 : 0));
    const age = createGrid();
    let alive = scatter();
    let time = 0;

    return (height, glow) => {
      if (time % 4 === 0) {
        if (time > 420) {
          time = 0;
          alive = scatter();
        }
        alive = nextGeneration(alive);
      }
      time++;
      for (let cell = 0; cell < CELLS; cell++) {
        const isAlive = alive[cell] === 1;
        const years = isAlive ? Math.min(1, read(age, cell) + 0.02) : 0;
        age[cell] = years;
        height[cell] = isAlive ? 0.22 + years * 0.4 : 0.03;
        glow[cell] = isAlive ? 1 - years * 0.9 : 0;
      }
    };
  },
};
