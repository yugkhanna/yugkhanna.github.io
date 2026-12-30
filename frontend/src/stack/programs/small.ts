import { SIZE, cellAt, clamp } from "../grid";
import type { Program } from "./index";

const BLOCK_SIZES = [1, 2, 3, 4, 6, 8, 6, 4, 3, 2];
const STEPS_PER_SIZE = 22;

/** One landscape stored with fewer and fewer numbers. The glow is what got lost. */
export const small: Program = {
  topic: "models",
  label: "One landscape, stored in fewer numbers. Colour is what got lost.",
  start({ random }) {
    const a = random() * 9;
    const b = random() * 9;
    const landscape = (x: number, y: number) =>
      clamp(
        0.42 +
          0.24 * Math.sin(x * 0.33 + a) * Math.cos(y * 0.27 + b) +
          0.2 * Math.sin((x + y) * 0.21 + b) +
          0.09 * Math.sin(x * 0.9 + y * 0.4),
        0.05,
        1,
      );
    let time = 0;

    return (height, glow) => {
      time++;
      const block =
        BLOCK_SIZES[Math.floor(time / STEPS_PER_SIZE) % BLOCK_SIZES.length] ??
        1;
      for (let top = 0; top < SIZE; top += block)
        for (let left = 0; left < SIZE; left += block) {
          let sum = 0;
          for (let y = top; y < top + block; y++)
            for (let x = left; x < left + block; x++) sum += landscape(x, y);
          const mean = sum / (block * block);
          for (let y = top; y < Math.min(SIZE, top + block); y++)
            for (let x = left; x < Math.min(SIZE, left + block); x++) {
              const lost = Math.abs(mean - landscape(x, y));
              height[cellAt(x, y)] = mean;
              glow[cellAt(x, y)] = clamp(lost * 4 - 0.12, 0, 0.9);
            }
        }
    };
  },
};
