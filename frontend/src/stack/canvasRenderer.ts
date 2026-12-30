import type { Theme } from "../theme/themes";
import type { Box } from "./boxes";
import {
  type Colour,
  PITCH,
  type Renderer,
  parseColour,
  resize,
} from "./renderer";

type Face = "top" | "left" | "right";
type Point = [x: number, y: number, z: number];

const mix = (from: Colour, to: Colour, amount: number): Colour => [
  from[0] + (to[0] - from[0]) * amount,
  from[1] + (to[1] - from[1]) * amount,
  from[2] + (to[2] - from[2]) * amount,
];
const dim = (colour: Colour, amount: number) => mix([0, 0, 0], colour, amount);
const smoothstep = (low: number, high: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
const toCss = (colour: Colour) =>
  `rgb(${colour.map((part) => Math.round(Math.min(1, part) * 255)).join(" ")})`;

const LIGHT = {
  top: { plate: 1, shadow: 0.55, hot: 1, warm: 1 },
  left: { plate: 0.62, shadow: 0.3, hot: 0.72, warm: 0.84 },
  right: { plate: 0.3, shadow: 0.3, hot: 0.3, warm: 0.66 },
};

/** The same colouring as the shader in webglRenderer.ts, with one flat colour for each face. */
export function shadeFace(theme: Theme, box: Box, face: Face): string {
  const light = LIGHT[face];
  const shade = parseColour(theme.plateShade);
  const hot = parseColour(theme.hot[box.topic] ?? theme.hot[0]);
  const warm = parseColour(theme.warm[box.topic] ?? theme.warm[0]);

  let colour = mix(shade, parseColour(theme.plateTop), light.plate);
  colour = mix(colour, shade, box.shadow * light.shadow);
  const strength = box.glow * (face === "top" ? 1 : 0.8);
  const glowing = mix(
    dim(warm, light.warm),
    mix(dim(hot, 0.62), hot, light.hot),
    smoothstep(0.35, 0.95, strength),
  );
  colour = mix(colour, glowing, smoothstep(0, 0.5, strength));
  return toCss(mix(colour, parseColour(theme.background), box.fade));
}

/** Draws still pictures of the plates when WebGL is missing. Too slow to animate by default. */
export function createCanvasRenderer(initialTheme: Theme): Renderer {
  let theme = initialTheme;

  return {
    isFast: false,

    setTheme(next) {
      theme = next;
    },

    draw(canvas, boxes, camera, size) {
      const { width, height } = resize(canvas, size);
      const target = canvas.getContext("2d");
      if (!target) return;
      target.clearRect(0, 0, width, height);

      const cos = Math.cos(camera.yaw);
      const sin = Math.sin(camera.yaw);
      const scale = camera.scale * size.pixelRatio;
      const forward = (x: number, z: number) => x * sin + z * cos;
      const project = ([x, y, z]: Point): [number, number] => [
        width / 2 + (x * cos - z * sin) * scale,
        height / 2 -
          (y * Math.cos(PITCH) -
            forward(x, z) * Math.sin(PITCH) -
            camera.centreY) *
            scale,
      ];
      const fill = (corners: Point[], colour: string) => {
        target.fillStyle = colour;
        target.beginPath();
        for (const corner of corners) target.lineTo(...project(corner));
        target.fill();
      };

      // Lower boxes first, then far to near, so that nearer boxes cover the ones behind.
      const distance = (box: Box) =>
        forward(box.x + box.width / 2, box.z + box.depth / 2);
      const ordered = Array.from({ length: boxes.count }, (_, index) =>
        boxes.at(index),
      ).sort((a, b) => a.y - b.y || distance(a) - distance(b));

      for (const box of ordered) {
        const [x0, y0, z0] = [box.x, box.y, box.z];
        const [x1, y1, z1] = [x0 + box.width, y0 + box.height, z0 + box.depth];
        // Of each pair of opposite sides, only the one turned towards the viewer shows.
        const x = sin > 0 ? x1 : x0;
        const z = cos > 0 ? z1 : z0;
        const xFace: Face = (sin > 0 ? cos : -cos) < 0 ? "left" : "right";
        const zFace: Face = (cos > 0 ? -sin : sin) < 0 ? "left" : "right";
        fill(
          [
            [x, y0, z0],
            [x, y1, z0],
            [x, y1, z1],
            [x, y0, z1],
          ],
          shadeFace(theme, box, xFace),
        );
        fill(
          [
            [x0, y0, z],
            [x0, y1, z],
            [x1, y1, z],
            [x1, y0, z],
          ],
          shadeFace(theme, box, zFace),
        );
        fill(
          [
            [x0, y1, z0],
            [x1, y1, z0],
            [x1, y1, z1],
            [x0, y1, z1],
          ],
          shadeFace(theme, box, "top"),
        );
      }
    },

    dispose() {
      // Nothing was borrowed.
    },
  };
}
