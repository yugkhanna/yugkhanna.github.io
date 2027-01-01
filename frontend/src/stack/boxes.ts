import { CELLS, SIZE, read } from "./grid";
import type { Simulation } from "./simulation";

/** Everything a renderer draws is a box, stored as ten numbers in this order. */
export interface Box {
  x: number;
  y: number;
  z: number;
  height: number;
  width: number;
  glow: number;
  shadow: number;
  /** How far the box has faded into the page, from 0 to 1. */
  fade: number;
  depth: number;
  /** Index into the theme's topic colours. */
  topic: number;
}

export const FLOATS_PER_BOX = 10;
/** Room for nine whole plates, which is as many as the stack shows at once. */
export const MAX_BOXES = 10 * (CELLS + 8);

/** A value of 1 stands this many cells tall. */
export const COLUMN_HEIGHT = 6.2;
const SLAB = { width: 26, height: 1.1 };

/** One reused buffer, because it is refilled for every canvas on every frame. */
export class BoxList {
  readonly data = new Float32Array(MAX_BOXES * FLOATS_PER_BOX);
  count = 0;

  clear() {
    this.count = 0;
  }

  add(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    glow: number,
    shadow: number,
    fade: number,
    topic: number,
  ) {
    if (this.count >= MAX_BOXES) return;
    const { data } = this;
    let i = this.count++ * FLOATS_PER_BOX;
    data[i++] = x;
    data[i++] = y;
    data[i++] = z;
    data[i++] = height;
    data[i++] = width;
    data[i++] = glow;
    data[i++] = shadow;
    data[i++] = fade;
    data[i++] = depth;
    data[i] = topic;
  }

  addPlate(
    simulation: Simulation,
    topic: number,
    {
      slide = 0,
      y = 0,
      fade = 0,
      brightness = 1,
    }: { slide?: number; y?: number; fade?: number; brightness?: number } = {},
  ) {
    const edge = slide - SLAB.width / 2;
    this.add(
      edge,
      y - SLAB.height,
      edge,
      SLAB.width,
      SLAB.height,
      SLAB.width,
      0,
      0.18,
      fade,
      topic,
    );
    const corner = slide - SIZE / 2 + 0.05;
    for (let cell = 0; cell < CELLS; cell++)
      this.add(
        corner + (cell % SIZE),
        y,
        corner + Math.floor(cell / SIZE),
        0.9,
        Math.max(0.06, read(simulation.height, cell) * COLUMN_HEIGHT),
        0.9,
        read(simulation.glow, cell) * brightness,
        read(simulation.shadow, cell),
        fade,
        topic,
      );
  }

  at(index: number): Box {
    const from = index * FLOATS_PER_BOX;
    const value = (offset: number) => read(this.data, from + offset);
    return {
      x: value(0),
      y: value(1),
      z: value(2),
      height: value(3),
      width: value(4),
      glow: value(5),
      shadow: value(6),
      fade: value(7),
      depth: value(8),
      topic: value(9),
    };
  }
}
