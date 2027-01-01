import type { Theme } from "../theme/themes";
import type { BoxList } from "./boxes";

/** Looking down at the plates from this angle, in radians. */
export const PITCH = 0.56;

export interface Camera {
  /** Turn around the vertical axis, in radians. */
  yaw: number;
  /** Pixels per grid cell. */
  scale: number;
  /** The height that sits in the middle of the canvas. */
  centreY: number;
}

export interface Size {
  width: number;
  height: number;
  pixelRatio: number;
}

export interface Renderer {
  /** Whether it can keep up with animation. */
  readonly isFast: boolean;
  setTheme: (theme: Theme) => void;
  draw: (
    canvas: HTMLCanvasElement,
    boxes: BoxList,
    camera: Camera,
    size: Size,
  ) => void;
  /** Hands back whatever the browser lent it. It can't draw after this. */
  dispose: () => void;
}

export type Colour = [red: number, green: number, blue: number];

/** "#FF8000" becomes [1, 0.5, 0]. */
export const parseColour = (hex: string): Colour => {
  const value = parseInt(hex.slice(1), 16);
  return [
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  ];
};

/** Matches the canvas's pixels to its size on the page. */
export function resize(canvas: HTMLCanvasElement, size: Size) {
  const width = Math.round(size.width * size.pixelRatio);
  const height = Math.round(size.height * size.pixelRatio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return { width, height };
}
