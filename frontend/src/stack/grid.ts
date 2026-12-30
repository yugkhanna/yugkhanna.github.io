/** Every plate is a square grid of columns. A program sets each column's height and glow. */
export const SIZE = 24;
export const CELLS = SIZE * SIZE;

export type Grid = Float32Array;

export const createGrid = (): Grid => new Float32Array(CELLS);

export const cellAt = (x: number, y: number) => y * SIZE + x;

export const isInside = (x: number, y: number) =>
  x >= 0 && y >= 0 && x < SIZE && y < SIZE;

export const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));

/** Reads a cell, or 0 outside the grid. Keeps indexing honest for the type checker. */
export const read = (grid: ArrayLike<number>, index: number) =>
  grid[index] ?? 0;

export type Random = () => number;

/** The same seed always gives the same numbers, so plates look the same on every visit. */
export function createRandom(seed: number): Random {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const randomInt = (random: Random, limit: number) =>
  Math.floor(random() * limit);
