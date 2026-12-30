import { SIZE, cellAt, createGrid, read } from "../grid";
import type { Program } from "./index";

/** Every row sorts itself by swapping neighbours, then shuffles and starts again. */
export const sort: Program = {
  topic: "agents",
  label: "Rows of numbers sorting themselves.",
  start({ random }) {
    const values = createGrid().map(() => random());
    let time = 0;

    return (height, glow) => {
      time++;
      if (time > 170) {
        time = 0;
        values.forEach((_, cell) => (values[cell] = random()));
      }
      glow.fill(0);
      for (let y = 0; y < SIZE; y++) {
        for (let x = time % 2; x < SIZE - 1; x += 2) {
          const left = cellAt(x, y);
          const a = read(values, left);
          const b = read(values, left + 1);
          if (a > b) {
            values[left] = b;
            values[left + 1] = a;
            glow[left + 1] = 0.8;
          }
        }
        for (let x = 0; x < SIZE; x++) {
          const cell = cellAt(x, y);
          const value = read(values, cell);
          height[cell] = 0.05 + value * 0.75;
          if (value > 0.86) glow[cell] = Math.max(read(glow, cell), 0.5);
        }
      }
    };
  },
};
