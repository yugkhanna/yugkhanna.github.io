import { SIZE, cellAt, randomInt, read } from "../grid";
import type { Program } from "./index";

const RUNNERS = 12;

/** Twelve agents race. One hardly moves, and keeps reporting that it has finished. */
export const evaluation: Program = {
  topic: "agents",
  label: "Twelve agents race. One keeps saying it has finished.",
  start({ random }) {
    const progress = new Float32Array(RUNNERS);
    let time = 0;
    let liar = 7;

    return (height, glow) => {
      time++;
      if (time > 120) {
        time = 0;
        progress.fill(0);
        liar = 1 + randomInt(random, 10);
      }
      for (let runner = 0; runner < RUNNERS; runner++) {
        const lies = runner === liar;
        if (time < 96)
          progress[runner] =
            read(progress, runner) +
            (lies
              ? 0.035
              : (0.1 + 0.22 * random()) * (0.75 + 0.25 * Math.sin(runner * 7)));
        const reached = read(progress, runner);
        for (let x = 0; x < SIZE; x++) {
          const lane = cellAt(x, runner * 2);
          const gap = cellAt(x, runner * 2 + 1);
          const behind = x < reached;
          height[gap] = 0.02;
          glow[gap] = 0;
          height[lane] = behind ? 0.12 + (0.5 * x) / SIZE : 0.03;
          glow[lane] = x === Math.floor(reached) ? 0.7 : behind ? 0.12 : 0;
          if (lies && x > 20) {
            height[lane] = 0.55 + 0.35 * (Math.floor(time / 5) % 2);
            glow[lane] = 1;
          }
        }
      }
    };
  },
};
