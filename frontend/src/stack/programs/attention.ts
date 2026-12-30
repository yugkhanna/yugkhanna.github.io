import { cellAt, read } from "../grid";
import type { Program } from "./index";

const WORDS = 12;

/** Turns scores into weights that add up to 1. */
export function softmax(scores: number[]): number[] {
  const powers = scores.map(Math.exp);
  const total = powers.reduce((sum, power) => sum + power, 0);
  return powers.map((power) => power / total);
}

/** Causal attention over twelve words. Each row is a word looking back at the ones before it. */
export const attention: Program = {
  topic: "models",
  label: "Twelve words decide which earlier words to look at.",
  start({ random }) {
    const words = Array.from({ length: WORDS }, () => ({
      query: random() * 6.3,
      key: random() * 6.3,
      extra: random() * 6.3,
    }));
    let time = 0;

    return (height, glow) => {
      time++;
      const reading = Math.floor(time / 7) % (WORDS + 2);
      words.forEach((word, row) => {
        const weights = softmax(
          words
            .slice(0, row + 1)
            .map(
              (earlier) =>
                1.5 *
                (Math.cos(word.query - earlier.key + time * 0.012) +
                  Math.cos(word.extra - earlier.query)),
            ),
        );
        for (let column = 0; column < WORDS; column++) {
          const weight = read(weights, column);
          const isPast = column <= row;
          for (let corner = 0; corner < 4; corner++) {
            const cell = cellAt(
              column * 2 + (corner & 1),
              row * 2 + (corner >> 1),
            );
            height[cell] = isPast ? 0.07 + weight * 0.95 : 0.02;
            glow[cell] = !isPast
              ? 0
              : row === reading
                ? 0.35 + weight
                : weight * 0.75;
          }
        }
      });
    };
  },
};
