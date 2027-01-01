import { SIZE, cellAt, read } from "../grid";
import type { Program } from "./index";

/** Chrome keeps this many WebGL surfaces open on a page. The 17th closes the first. */
export const LAMP_LIMIT = 16;
const COLUMNS = 5;
const TILES = 20;
const TILE = 4;
const FIRST_COUNT = 12;
const STEPS_PER_TILE = 10;
const REST = 30;
const ONE_EACH = 0;

/** Where a tile starts, and the lamp behind it. */
const cornerOf = (tile: number) =>
  [(tile % COLUMNS) * 5, Math.floor(tile / COLUMNS) * 6 + 2] as const;

/** Small rooms, each with its own lamp until the lamps run out, or all sharing one. */
export const lamps: Program = {
  topic: "software",
  label:
    "Rows of small tiles. With a lamp each, the seventeenth lamp puts out the first. With one shared lamp, every tile stays lit.",
  modes: {
    names: ["A lamp each", "One lamp for all"],
    initial: ONE_EACH,
    caption:
      "Every tile is a drawing and every lamp is a WebGL surface. The browser allows sixteen. Watch what the seventeenth does, then press One lamp for all.",
  },
  start(context) {
    const light = new Float32Array(TILES);
    let count = FIRST_COUNT;
    let time = 0;
    let turn = 0;
    let restart = 0;

    return (height, glow) => {
      if (restart > 0) {
        if (--restart === 0) {
          count = FIRST_COUNT;
          light.fill(0);
        }
      } else if (++time % STEPS_PER_TILE === 0 && ++count === TILES)
        restart = REST;

      const isOneEach = context.mode === ONE_EACH;
      turn = (turn + 1) % count;
      const dark = isOneEach ? Math.max(0, count - LAMP_LIMIT) : 0;
      for (let tile = 0; tile < TILES; tile++) {
        if (tile >= count || tile < dark) light[tile] = 0;
        else if (isOneEach || tile === turn) light[tile] = 1;
        else light[tile] = Math.max(0.45, read(light, tile) * 0.965);
      }
      context.status = `${String(count)} tiles, ${String(dark)} dark`;

      height.fill(0.02);
      glow.fill(0);
      for (let tile = 0; tile < count; tile++) {
        const [left, top] = cornerOf(tile);
        const lit = read(light, tile);
        for (let y = top; y < top + TILE; y++)
          for (let x = left; x < Math.min(SIZE, left + TILE); x++) {
            const ripple = Math.sin(time * 0.35 + x - left + (y - top));
            height[cellAt(x, y)] = lit > 0 ? 0.14 + 0.05 * ripple : 0.05;
            glow[cellAt(x, y)] = lit * 0.62;
          }
        const lamp = cellAt(left + 1, top - 1);
        if (isOneEach || tile === turn) {
          height[lamp] = 0.8;
          glow[lamp] = lit;
        }
      }
    };
  },
};
