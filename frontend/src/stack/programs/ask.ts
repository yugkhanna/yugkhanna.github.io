import { CELLS, SIZE, cellAt, createGrid, randomInt, read } from "../grid";
import type { Program } from "./index";

const LANES = [2, 6, 10, 14, 18, 21];
const WALL = [15, 16];
const STOP = 13;

/** Agents walk freely, then stop at the wall and wait until someone opens the gate. */
export const ask: Program = {
  topic: "agents",
  label: "Agents reach a wall and wait until someone opens the gate.",
  start({ random }) {
    const walkers = LANES.map((lane, index) => ({
      lane,
      x: -randomInt(random, 14),
      waited: 0,
      pace: 1 + (index % 2),
    }));
    const trail = createGrid();
    let time = 0;

    return (height, glow) => {
      time++;
      for (let cell = 0; cell < CELLS; cell++) {
        trail[cell] = read(trail, cell) * 0.93;
        height[cell] = 0.03;
        glow[cell] = read(trail, cell) * 0.5;
      }
      for (let y = 0; y < SIZE; y++)
        for (const x of WALL) height[cellAt(x, y)] = 0.55;

      for (const walker of walkers) {
        if (walker.x === STOP && walker.waited < 26) walker.waited++;
        else if (time % walker.pace === 0 || walker.waited > 0) {
          walker.x++;
          if (walker.x > 27) {
            walker.x = -randomInt(random, 12) - 1;
            walker.waited = 0;
          }
        }
        const gateOpen = walker.waited >= 20 && walker.x < 20;
        const asking = walker.x === STOP && walker.waited < 24;
        for (const y of [walker.lane, walker.lane + 1]) {
          if (gateOpen) for (const x of WALL) height[cellAt(x, y)] = 0.03;
          if (walker.x < 0 || walker.x >= SIZE) continue;
          const cell = cellAt(walker.x, y);
          height[cell] = asking ? 0.95 : 0.34;
          glow[cell] = asking ? 1 : 0.55;
          trail[cell] = 1;
        }
      }
    };
  },
};
