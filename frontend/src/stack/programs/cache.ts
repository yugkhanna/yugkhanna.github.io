import { SIZE, cellAt, randomInt, read } from "../grid";
import type { Program } from "./index";

const KEYS = 36;

/** A cache: what you ask for often stays warm, and the rest is thrown out. */
export const cache: Program = {
  topic: "software",
  label: "What you ask for often stays warm. The rest is thrown out.",
  start({ random }) {
    const warmth = new Float32Array(KEYS);
    let popular = [7, 15, 22, 28, 3];
    let time = 0;

    return (height, glow) => {
      if (time % 3 === 0) {
        const key =
          random() < 0.62
            ? (popular[randomInt(random, popular.length)] ?? 0)
            : randomInt(random, KEYS);
        warmth[key] = Math.min(1, read(warmth, key) + 0.42);
        if (time % 240 === 0 && time > 0)
          popular = popular.map(() => randomInt(random, KEYS));
      }
      time++;
      for (let key = 0; key < KEYS; key++)
        warmth[key] = read(warmth, key) * 0.985;

      for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
          const cell = cellAt(x, y);
          const isGap = x % 4 === 3 || y % 4 === 3;
          const warm = read(warmth, (y >> 2) * 6 + (x >> 2));
          height[cell] = isGap ? 0.02 : 0.05 + 0.8 * warm;
          glow[cell] = !isGap && warm > 0.22 ? warm : 0;
        }
    };
  },
};
