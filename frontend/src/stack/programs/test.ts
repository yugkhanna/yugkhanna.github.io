import { SIZE, cellAt, randomInt } from "../grid";
import type { Program } from "./index";

const PER_ROW = 6;

/** Thirty-six tests run in order. One breaks, and everything that leans on it wobbles. */
export const test: Program = {
  topic: "software",
  label: "Thirty-six tests run. One breaks, and its neighbours wobble.",
  start({ random }) {
    let time = 0;
    let broken = 21;

    return (height, glow) => {
      time++;
      const current = Math.floor(time / 3);
      if (current > 56) {
        time = 0;
        broken = 8 + randomInt(random, 24);
      }
      for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
          const cell = cellAt(x, y);
          if (x % 4 === 3 || y % 4 === 3) {
            height[cell] = 0.02;
            glow[cell] = 0;
            continue;
          }
          const block = (y >> 2) * PER_ROW + (x >> 2);
          const done = current > block;
          const leansOnBroken =
            block % PER_ROW === broken % PER_ROW ||
            Math.floor(block / PER_ROW) === Math.floor(broken / PER_ROW);
          const wobbles =
            done && current > broken && block > broken && leansOnBroken;

          if (current === block) {
            height[cell] = 0.5;
            glow[cell] = 0.5;
          } else if (done && block === broken) {
            height[cell] = 0.9;
            glow[cell] = 1;
          } else if (wobbles) {
            height[cell] = 0.3 + 0.08 * Math.sin(time * 1.3 + block);
            glow[cell] = 0.3;
          } else {
            height[cell] = done ? 0.24 : 0.08;
            glow[cell] = 0;
          }
        }
    };
  },
};
