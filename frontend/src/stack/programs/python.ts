import { SIZE, cellAt } from "../grid";
import type { Program } from "./index";

const LENGTH = 58;

/** A track that winds back and forth across the plate. */
const track: [x: number, y: number][] = [];
for (let row = 0; row < 6; row++) {
  const y = row * 4 + 1;
  const backwards = row % 2 === 1;
  for (let x = 1; x < SIZE - 1; x++)
    track.push([backwards ? SIZE - 1 - x : x, y]);
  if (row < 5)
    for (let turn = 1; turn < 4; turn++)
      track.push([backwards ? 1 : SIZE - 2, y + turn]);
}

/** A queue of work that happens to be a python. */
export const python: Program = {
  topic: "software",
  label: "A queue of work that happens to be a python.",
  start() {
    let time = 0;

    return (height, glow) => {
      time++;
      height.fill(0.02);
      glow.fill(0);
      for (const [x, y] of track) {
        height[cellAt(x, y)] = 0.08;
        height[cellAt(x, y + 1)] = 0.08;
      }
      for (let segment = 0; segment < Math.min(LENGTH, time + 1); segment++) {
        const [x, y] = track[(time - segment) % track.length] ?? [0, 0];
        const isHead = segment < 3;
        for (const cell of [cellAt(x, y), cellAt(x, y + 1)]) {
          height[cell] = isHead ? 0.62 : 0.24 + 0.13 * Math.sin(segment * 0.55);
          glow[cell] = isHead ? 1 : segment % 9 < 3 ? 0.55 : 0.12;
        }
      }
    };
  },
};
