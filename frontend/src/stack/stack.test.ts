import { describe, expect, it } from "vitest";
import type { ProgramName } from "../lib/api";
import { themes } from "../theme/themes";
import { BoxList } from "./boxes";
import { shadeFace } from "./canvasRenderer";
import { CELLS, cellAt } from "./grid";
import { programs } from "./programs";
import { findRoute } from "./programs/agents";
import { softmax } from "./programs/attention";
import { nextGeneration } from "./programs/life";
import { Simulation } from "./simulation";
import { type Layer, StackView } from "./views";

const names = Object.keys(programs) as ProgramName[];

describe("programs", () => {
  it.each(names)("%s stays within range through a long run", (name) => {
    const simulation = new Simulation(name);
    const first = simulation.height.slice();
    let changed = false;
    for (let step = 0; step < 600; step++) {
      simulation.advance(1);
      simulation.settle(1);
      changed ||= simulation.height.some((value, i) => value !== first[i]);
      for (const grid of [simulation.height, simulation.glow]) {
        // Glow can pass 1 a little, and the renderers cap it.
        expect(Math.min(...grid)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...grid)).toBeLessThanOrEqual(1.4);
      }
    }
    expect(changed).toBe(true);
  });

  it("looks the same on every visit", () => {
    expect(new Simulation("life").height).toEqual(
      new Simulation("life").height,
    );
  });

  it("finds the shortest way around a wall", () => {
    // Straight across is 6 steps. The wall between adds 2 to go around.
    expect(findRoute(cellAt(3, 4), cellAt(9, 4))).toHaveLength(8);
  });

  it("turns scores into weights that add up to 1", () => {
    const weights = softmax([1, 2, 3]);
    expect(weights.reduce((a, b) => a + b)).toBeCloseTo(1);
    expect(weights[2]).toBeGreaterThan(weights[1] ?? 1);
  });

  it("opens a door that is not on the list, unless the tool is held", () => {
    const statuses = (mode: number) => {
      const simulation = new Simulation("reach");
      simulation.setMode(mode);
      return Array.from({ length: 320 }, () => {
        simulation.advance(1);
        return simulation.getStatus();
      });
    };
    expect(statuses(0)).toContain("Update 5: a new door, opened");
    expect(statuses(1)).toContain("Update 5: a new door, held shut");
    expect(statuses(1)).toContain("Update 4: nothing new");
  });

  it("stays busy long after a rush, unless there is a line at the door", () => {
    const queueAt = (mode: number) => {
      const simulation = new Simulation("rush");
      simulation.setMode(mode);
      simulation.advance(450);
      return Number(
        /over: (\d+) in the queue/.exec(simulation.getStatus())?.[1],
      );
    };
    expect(queueAt(0)).toBeGreaterThan(15);
    expect(queueAt(1)).toBeLessThan(5);
  });

  it("puts out a lamp for every one past the limit, unless they share", () => {
    const darkCounts = (mode: number) => {
      const simulation = new Simulation("lamps");
      simulation.setMode(mode);
      return Array.from({ length: 120 }, () => {
        simulation.advance(1);
        return simulation.getStatus();
      });
    };
    expect(darkCounts(0)).toContain("16 tiles, 0 dark");
    expect(darkCounts(0)).toContain("17 tiles, 1 dark");
    expect(darkCounts(0)).toContain("20 tiles, 4 dark");
    expect(darkCounts(1)).toContain("20 tiles, 0 dark");
  });

  it("follows the rules of life", () => {
    const row = [cellAt(4, 5), cellAt(5, 5), cellAt(6, 5)];
    const column = [cellAt(5, 4), cellAt(5, 5), cellAt(5, 6)];
    const alive = new Uint8Array(CELLS);
    for (const cell of row) alive[cell] = 1;
    const next = nextGeneration(alive);
    expect([...next.keys()].filter((cell) => next[cell])).toEqual(column);
  });
});

describe("simulation", () => {
  it("stands still and loses its colour when muted", () => {
    const simulation = new Simulation("agents");
    const status = simulation.getStatus();
    simulation.setMuted(true);
    simulation.advance(5);
    simulation.settle(1);
    expect(simulation.getStatus()).toBe(status);
    expect(Math.max(...simulation.glow)).toBe(0);
  });
});

describe("stack", () => {
  const layers: Layer[] = names.slice(0, 5).map((program) => ({
    program,
    topic: "agents",
  }));
  const still = { seconds: 0, steps: 0, still: true };

  it("slides out the best match and fades the rest", () => {
    const view = new StackView(document.createElement("canvas"), layers);
    view.aim({ focus: 1, weights: [0.1, 0.9, 0, 0, 0] });
    view.update(still);
    const boxes = new BoxList();
    view.fill(boxes);
    const slabs = layers.map((_, index) => boxes.at(index * (CELLS + 1)));
    expect(slabs.map(({ x }) => x)).toEqual([-13, -6, -13, -13, -13]);
    expect(slabs[1]?.fade).toBe(0);
    expect(slabs[0]?.fade).toBeGreaterThan(0);
  });

  it("closes up again when nothing matches", () => {
    const view = new StackView(document.createElement("canvas"), layers);
    view.aim({ focus: 1, weights: [0, 1, 0, 0, 0] });
    view.update(still);
    view.aim(null);
    view.update(still);
    const boxes = new BoxList();
    view.fill(boxes);
    expect(boxes.at(CELLS + 1).x).toBe(-13);
  });
});

describe("drawing without WebGL", () => {
  const box = {
    x: 0,
    y: 0,
    z: 0,
    height: 1,
    width: 1,
    depth: 1,
    glow: 0,
    shadow: 0,
    fade: 0,
    topic: 0,
  };

  it("uses the theme's colours at the extremes", () => {
    const [harbour] = themes;
    expect(shadeFace(harbour, box, "top")).toBe("rgb(252 254 255)");
    expect(shadeFace(harbour, { ...box, glow: 1 }, "top")).toBe(
      "rgb(255 90 31)",
    );
    expect(shadeFace(harbour, { ...box, fade: 1 }, "left")).toBe(
      "rgb(207 224 238)",
    );
  });
});
