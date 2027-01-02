import { SIZE, cellAt, randomInt, read } from "../grid";
import type { Program } from "./index";

/** The board holds the saved work of this many agents. */
const ROOM = 16;
const SIDE = 4;
const TILE = SIZE / SIDE;
const STEPS = 12;
const PAUSE = 21;
/** An agent whose work was dropped takes this many times as long. */
const REDO = 5;
const ARRIVALS = 0.045;
const RUSH = { start: 150, end: 250, times: 2.6 };
const RESTART = 620;
const OPEN_DOOR = 0;

interface Agent {
  left: number;
  /** The moment it comes back from its pause. */
  back: number;
  tile: number | null;
  lastUsed: number;
}

/** A server that keeps agents' work while there is room, and a rush that takes the room away. */
export const rush: Program = {
  topic: "software",
  label:
    "A board of 16 tiles, each the saved work of one agent. A rush brings more agents than tiles. Work is dropped and done again, and the board stays hot long after the rush.",
  modes: {
    names: ["Open door", "A line at the door"],
    initial: OPEN_DOOR,
    caption:
      "Each tile is the work an AI server has saved for one agent. It grows with every step. When there are more agents than tiles, work is dropped and has to be done again. Wait for the rush to end, and watch what doesn't. Then press A line at the door.",
  },
  start(context) {
    const { random } = context;
    let time = 0;
    let inside: Agent[] = [];
    let outside = 0;
    let owners: (Agent | null)[] = [];
    let queue: Agent[] = [];
    let serving: { agent: Agent; left: number; isRedo: boolean } | null = null;
    const heat = new Float32Array(ROOM);

    const findTile = () => {
      const free = owners.indexOf(null);
      if (free >= 0) return free;
      let oldest = 0;
      for (const [tile, owner] of owners.entries())
        if ((owner?.lastUsed ?? 0) < (owners[oldest]?.lastUsed ?? 0))
          oldest = tile;
      const loser = owners[oldest];
      if (loser) loser.tile = null;
      return oldest;
    };

    return (height, glow) => {
      if (time === 0) {
        inside = [];
        outside = 0;
        queue = [];
        serving = null;
        owners = Array.from({ length: ROOM }, () => null);
        heat.fill(0);
      }
      const isRush = time >= RUSH.start && time < RUSH.end;
      if (random() < ARRIVALS * (isRush ? RUSH.times : 1)) outside++;
      const room = context.mode === OPEN_DOOR ? Infinity : ROOM - 1;
      while (outside > 0 && inside.length < room) {
        outside--;
        const agent = { left: STEPS, back: time, tile: null, lastUsed: time };
        inside.push(agent);
      }
      for (const agent of inside) if (agent.back === time) queue.push(agent);

      if (!serving) {
        const agent = queue.shift();
        if (agent) {
          const isRedo = agent.tile === null && agent.left < STEPS;
          if (agent.tile === null) {
            agent.tile = findTile();
            owners[agent.tile] = agent;
          }
          agent.lastUsed = time;
          serving = { agent, left: isRedo ? REDO : 1, isRedo };
        }
      }
      if (serving) {
        const { agent, isRedo } = serving;
        if (agent.tile !== null) heat[agent.tile] = isRedo ? 1 : 0.7;
        if (--serving.left === 0) {
          serving = null;
          agent.left--;
          agent.lastUsed = time;
          if (agent.left === 0) {
            if (agent.tile !== null) owners[agent.tile] = null;
            inside.splice(inside.indexOf(agent), 1);
          } else agent.back = time + 2 + randomInt(random, 2 * PAUSE);
        }
      }

      height.fill(0.02);
      glow.fill(0);
      for (let tile = 0; tile < ROOM; tile++) {
        heat[tile] = read(heat, tile) * 0.86;
        const owner = owners[tile];
        const size = owner ? 0.16 + (0.7 * (STEPS - owner.left)) / STEPS : 0.04;
        const left = (tile % SIDE) * TILE;
        const top = Math.floor(tile / SIDE) * TILE;
        for (let y = top; y < top + TILE - 1; y++)
          for (let x = left; x < left + TILE - 1; x++) {
            height[cellAt(x, y)] = size;
            glow[cellAt(x, y)] = read(heat, tile);
          }
      }
      const phase =
        time < RUSH.start ? "Normal day" : isRush ? "Rush" : "The rush is over";
      context.status = `${phase}: ${String(queue.length)} in the queue, ${String(outside)} at the door`;
      time = (time + 1) % RESTART;
    };
  },
};
