import { SIZE, cellAt } from "../grid";
import type { Program } from "./index";

const MINUTES = 15;
const PER_ROW = 5;
/** Steps a builder takes to walk in with a block and set it down. */
const STEPS_PER_BLOCK = 8;
const PAUSE = 40;

/** The top left cell of each block. Together the blocks fill the middle of the plate. */
const slots = Array.from({ length: MINUTES }, (_, index) => ({
  x: 5 + (index % PER_ROW) * 3,
  y: 7 + Math.floor(index / PER_ROW) * 3,
}));

/** Two people take turns bringing blocks to the middle, one for each minute of a call. */
export const call: Program = {
  topic: "agents",
  label:
    "Two people take turns placing fifteen blocks, one for each minute, and build one thing together.",
  start() {
    let time = 0;

    return (height, glow) => {
      time++;
      if (time > MINUTES * STEPS_PER_BLOCK + PAUSE) time = 1;
      const placed = Math.min(MINUTES, Math.floor(time / STEPS_PER_BLOCK));
      const finished = placed === MINUTES;

      const fill = (
        left: number,
        top: number,
        size: number,
        level: number,
        warmth: number,
      ) => {
        for (let y = top; y < top + size; y++)
          for (let x = left; x < left + size; x++) {
            height[cellAt(x, y)] = level;
            glow[cellAt(x, y)] = warmth;
          }
      };

      height.fill(0.03);
      glow.fill(0);
      slots.forEach(({ x, y }, index) => {
        if (index >= placed) return;
        // Once it is finished, a ripple of light runs across it.
        const ripple = 0.5 + 0.5 * Math.sin(time * 0.35 - (x + y) * 0.4);
        fill(x, y, 3, 0.34, finished ? 0.35 + 0.65 * ripple : 0.16);
      });

      const next = slots[placed];
      const progress = (time % STEPS_PER_BLOCK) / STEPS_PER_BLOCK;
      [1, SIZE - 3].forEach((home, person) => {
        const isCarrying = next !== undefined && placed % 2 === person;
        const goal = next && isCarrying ? next.x : home;
        const x = Math.round(home + (goal - home) * progress);
        const y = next && isCarrying ? next.y : 11;
        fill(x, y, 2, isCarrying ? 0.8 : 0.55, 1);
      });
    };
  },
};
