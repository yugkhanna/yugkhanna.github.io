import { SIZE, cellAt, randomInt, read } from "../grid";
import type { Program } from "./index";

const DOORS_PER_SIDE = [3, 11, 19];
const DOORS = 4 * DOORS_PER_SIDE.length;
const KNOWN = [1, 5, 8];
const RELEASES = 7;
/** The release that reaches for a door nobody approved. */
const NEW_RELEASE = 5;
const STEPS_PER_RELEASE = 44;
const WATCH = 0;
const WALL = 3;

/** Turns a place along one side, and its distance from the edge, into a cell of the board. */
function turn(side: number, along: number, depth: number) {
  const far = SIZE - 1;
  if (side === 0) return cellAt(along, depth);
  if (side === 1) return cellAt(far - depth, along);
  if (side === 2) return cellAt(far - along, far - depth);
  return cellAt(depth, far - along);
}

/** The lane from the tool in the middle to one door: out, along, and out again. */
function laneTo(door: number) {
  const side = Math.floor(door / DOORS_PER_SIDE.length);
  const end = read(DOORS_PER_SIDE, door % DOORS_PER_SIDE.length);
  const lane: number[] = [];
  for (let depth = 9; depth > 6; depth--) lane.push(turn(side, 11, depth));
  const step = Math.sign(end - 11);
  for (let along = 11; along !== end; along += step)
    lane.push(turn(side, along, 6));
  for (let depth = 6; depth > 1; depth--) lane.push(turn(side, end, depth));
  return { lane, side, end };
}

const lanes = Array.from({ length: DOORS }, (_, door) => laneTo(door));

/** A tool and the doors it uses. One update tries a door that it never used before. */
export const reach: Program = {
  topic: "agents",
  label:
    "A tool in the middle of the board sends signals to three doors at the edge. After a few updates it tries a fourth door.",
  modes: {
    names: ["Just watch", "Hold it to the list"],
    initial: WATCH,
    caption:
      "The block in the middle is a tool, and the blocks around the edge are everything it could reach. Three doors are on its list. Wait for the update that tries a fourth, then press Hold it to the list.",
  },
  start(context) {
    let time = 0;
    let fresh = 3;
    const hit = new Float32Array(DOORS);

    return (height, glow) => {
      const release = Math.floor(time / STEPS_PER_RELEASE) + 1;
      const moment = time % STEPS_PER_RELEASE;
      const isNew = release === NEW_RELEASE;
      const isHeld = context.mode !== WATCH;
      if (time === 0) {
        hit.fill(0);
        do fresh = randomInt(context.random, DOORS);
        while (KNOWN.includes(fresh));
      }

      height.fill(0.02);
      glow.fill(0);
      for (let door = 0; door < DOORS; door++) {
        const { lane, side, end } = lanes[door] ?? laneTo(door);
        const isUsed = KNOWN.includes(door) || (isNew && door === fresh);
        hit[door] = read(hit, door) * 0.94;
        if (isUsed) {
          const isStopped = isHeld && door === fresh;
          for (const cell of lane)
            height[cell] = Math.max(0.07, read(height, cell));
          // Two signals a release, each a short train of blocks.
          for (const start of [0, 20])
            for (let tail = 0; tail < 3; tail++) {
              const at = moment - start - tail;
              if (at < 0 || at >= lane.length - (isStopped ? 2 : 0)) continue;
              const cell = lane[at] ?? 0;
              height[cell] = 0.3 - tail * 0.06;
              glow[cell] = 0.9 - tail * 0.25;
            }
          if (isStopped)
            for (let along = end - 1; along <= end + 1; along++)
              height[turn(side, along, WALL)] = 0.75;
          else if ([0, 20].includes(moment - lane.length)) hit[door] = 1;
        }
        const arrived = read(hit, door);
        for (let along = end - 1; along <= end + 1; along++)
          for (let depth = 0; depth < 2; depth++) {
            const cell = turn(side, along, depth);
            const isKnown = KNOWN.includes(door);
            height[cell] = (isKnown ? 0.3 : 0.13) + 0.55 * arrived;
            glow[cell] = Math.max(isKnown ? 0.35 : 0, arrived);
          }
      }
      for (let y = 10; y < 14; y++)
        for (let x = 10; x < 14; x++) {
          height[cellAt(x, y)] = 0.5;
          glow[cellAt(x, y)] = 0.5;
        }

      const news = isHeld ? "a new door, held shut" : "a new door, opened";
      context.status = `Update ${String(release)}: ${isNew ? news : "nothing new"}`;
      time = (time + 1) % (STEPS_PER_RELEASE * RELEASES);
    };
  },
};
