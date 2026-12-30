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

const loss = (x: number, y: number) =>
  clamp(
    0.1 +
      0.0042 * ((x - 15) ** 2 + 0.8 * (y - 14) ** 2) +
      0.1 * Math.sin(x * 0.75) * Math.cos(y * 0.65),
    0.04,
    1,
  );
const REACH = 0.3;
const slopeX = (x: number, y: number) =>
  (loss(x + REACH, y) - loss(x - REACH, y)) / (2 * REACH);
const slopeY = (x: number, y: number) =>
  (loss(x, y + REACH) - loss(x, y - REACH)) / (2 * REACH);

/** Gradient descent with momentum, finding its way down from a corner. */
export const curve: Program = {
  topic: "models",
  label: "A ball finds its way down by gradient descent.",
  start({ random }) {
    const trail = createGrid();
    let [x, y, speedX, speedY, time] = [1.5, 2, 0, 0, 0];
    const noise = () => (random() - 0.5) * 0.22;

    return (height, glow) => {
      time++;
      const dx = slopeX(x, y);
      const dy = slopeY(x, y);
      speedX = speedX * 0.82 - dx * 1.5 + noise();
      speedY = speedY * 0.82 - dy * 1.5 + noise();
      x = clamp(x + speedX, 0, SIZE - 1);
      y = clamp(y + speedY, 0, SIZE - 1);
      if (time > 150) {
        const corner = randomInt(random, 4);
        x = corner & 1 ? 22 : 1;
        y = corner & 2 ? 22 : 1;
        speedX = speedY = time = 0;
      }
      for (let cell = 0; cell < CELLS; cell++) {
        trail[cell] = read(trail, cell) * 0.985;
        height[cell] = loss(cell % SIZE, Math.floor(cell / SIZE)) * 0.8;
        glow[cell] = read(trail, cell) * 0.85;
      }
      const ball = cellAt(Math.round(x), Math.round(y));
      trail[ball] = 1;
      glow[ball] = 1;
      height[ball] = read(height, ball) + 0.22;
    };
  },
};
