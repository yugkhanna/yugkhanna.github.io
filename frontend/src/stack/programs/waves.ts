import {
  CELLS,
  SIZE,
  cellAt,
  clamp,
  createGrid,
  randomInt,
  read,
} from "../grid";
import type { Program } from "./index";

const last = SIZE - 1;

/** Messages spreading through a network, as ripples. */
export const waves: Program = {
  topic: "software",
  label: "A message spreading through a network.",
  start({ random }) {
    let level = createGrid();
    const speed = createGrid();
    let time = 0;

    const drop = () => {
      const x = 4 + randomInt(random, 16);
      const y = 4 + randomInt(random, 16);
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const cell = cellAt(x + dx, y + dy);
          level[cell] =
            read(level, cell) + 1.6 * Math.exp(-(dx * dx + dy * dy) / 3);
        }
    };
    const spread = () => {
      const next = level.slice();
      for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
          const cell = cellAt(x, y);
          const around =
            read(level, cellAt(Math.min(x + 1, last), y)) +
            read(level, cellAt(Math.max(x - 1, 0), y)) +
            read(level, cellAt(x, Math.min(y + 1, last))) +
            read(level, cellAt(x, Math.max(y - 1, 0)));
          const here = read(level, cell);
          speed[cell] =
            (read(speed, cell) + 0.22 * (around - 4 * here)) * 0.985;
          next[cell] = here + read(speed, cell);
        }
      level = next;
    };

    return (height, glow) => {
      if (time++ % 34 === 0) drop();
      spread();
      spread();
      for (let cell = 0; cell < CELLS; cell++) {
        height[cell] = clamp(0.24 + read(level, cell) * 0.9, 0.03, 1);
        glow[cell] = clamp(read(level, cell) * 3.2 - 0.12, 0, 1);
      }
    };
  },
};
