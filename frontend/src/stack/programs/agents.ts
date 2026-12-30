import {
  CELLS,
  SIZE,
  cellAt,
  createGrid,
  isInside,
  randomInt,
  read,
} from "../grid";
import type { Program } from "./index";

const WALLS = [
  [4, 3, 5, 2],
  [12, 2, 8, 2],
  [3, 8, 2, 8],
  [9, 8, 6, 2],
  [18, 7, 2, 7],
  [9, 13, 2, 7],
  [14, 13, 2, 3],
  [14, 19, 7, 2],
  [4, 19, 3, 2],
] as const;
const TOOLS = [cellAt(21, 4), cellAt(6, 11), cellAt(16, 17)];
const START = cellAt(1, 22);
const GUESSING = 0;

const walls = new Set<number>();
for (const [left, top, width, depth] of WALLS)
  for (let y = top; y < top + depth; y++)
    for (let x = left; x < left + width; x++) walls.add(cellAt(x, y));

const openNeighbours = (cell: number) => {
  const x = cell % SIZE;
  const y = Math.floor(cell / SIZE);
  return [
    [x + 1, y],
    [x, y + 1],
    [x - 1, y],
    [x, y - 1],
  ]
    .filter(([nx = -1, ny = -1]) => isInside(nx, ny))
    .map(([nx = 0, ny = 0]) => cellAt(nx, ny))
    .filter((next) => !walls.has(next));
};

/** Breadth-first search. The route comes back reversed, ready to pop. */
export function findRoute(from: number, to: number): number[] {
  const cameFrom = new Map([[from, from]]);
  const queue = [from];
  for (const cell of queue) {
    if (cell === to) break;
    for (const next of openNeighbours(cell))
      if (!cameFrom.has(next)) {
        cameFrom.set(next, cell);
        queue.push(next);
      }
  }
  const route = [];
  for (let cell = to; cell !== from; cell = cameFrom.get(cell) ?? from)
    route.push(cell);
  return route;
}

/** An agent on a web page: it guesses its way around, or is handed three tools. */
export const agents: Program = {
  topic: "agents",
  label: "An agent on a small maze of a page, looking for three tools.",
  modes: {
    names: ["Guessing", "With three tools"],
    initial: 1,
    caption:
      "The same agent on the same page, looking for three things. Press Guessing and watch it get lost.",
  },
  start(context) {
    const trail = createGrid();
    let position = START;
    let found = 0;
    let steps = 0;
    let rest = 0;
    let route: number[] = [];

    const restart = () => {
      position = START;
      found = 0;
      steps = 0;
      route = [];
      trail.fill(0);
    };
    const move = () => {
      const goal = TOOLS[found] ?? START;
      if (context.mode === GUESSING) {
        route = [];
        const choices = openNeighbours(position);
        position =
          choices[randomInt(context.random, choices.length)] ?? position;
      } else {
        if (route.length === 0) route = findRoute(position, goal);
        position = route.pop() ?? position;
      }
      trail[position] = 1;
      steps++;
      if (position === goal && ++found === TOOLS.length) rest = 16;
    };

    return (height, glow) => {
      if (rest === 0) move();
      else if (--rest === 0) restart();
      context.status = `${String(steps)} steps, ${String(found)} of 3 found`;

      const fade = context.mode === GUESSING ? 0.994 : 0.985;
      for (let cell = 0; cell < CELLS; cell++) {
        trail[cell] = read(trail, cell) * fade;
        height[cell] = walls.has(cell) ? 0.2 : 0.03;
        glow[cell] = read(trail, cell) * 0.75;
      }
      TOOLS.forEach((tool, index) => {
        height[tool] = 0.85;
        glow[tool] = index < found ? 1 : 0.12;
      });
      height[position] = 0.5;
      glow[position] = 1;
    };
  },
};
