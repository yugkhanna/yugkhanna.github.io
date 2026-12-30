import type { ProgramName } from "../../src/lib/api";
import { BoxList } from "../../src/stack/boxes";
import { createCanvasRenderer } from "../../src/stack/canvasRenderer";
import { programs } from "../../src/stack/programs";
import type { Renderer } from "../../src/stack/renderer";
import { Simulation } from "../../src/stack/simulation";
import { PlateView } from "../../src/stack/views";
import { createWebglRenderer } from "../../src/stack/webglRenderer";
import { themes } from "../../src/theme/themes";

export type Method = "own" | "shared" | "canvas";

const SIZE = { width: 340, height: 225, pixelRatio: 1 };
const FRAMES = 25;
/** The first frames also compile shaders and fill caches. */
const WARM_UP = 5;
const names = Object.keys(programs) as ProgramName[];

const median = (values: number[]) =>
  values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0;
const round = (value: number) => Math.round(value * 10) / 10;
const nextFrame = () => new Promise(requestAnimationFrame);

function addCanvas() {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "width: 340px; height: 225px";
  document.body.append(canvas);
  return canvas;
}

function openSurface(onLost: () => void, surface?: HTMLCanvasElement) {
  const renderer = createWebglRenderer(onLost, surface);
  if (!renderer) throw new Error("This browser has no WebGL");
  return renderer;
}

/** Times drawing `count` plates once, and counts the surfaces the browser took back. */
async function run(method: Method, count: number) {
  document.body.replaceChildren();
  const lost: number[] = [];
  const started = performance.now();
  const shared: Renderer | null =
    method === "own"
      ? null
      : method === "shared"
        ? openSurface(() => lost.push(-1))
        : createCanvasRenderer(themes[0]);
  const plates = Array.from({ length: count }, (_, index) => {
    const canvas = addCanvas();
    const renderer = shared ?? openSurface(() => lost.push(index), canvas);
    renderer.setTheme(themes[0]);
    const name = names[index % names.length] ?? "waves";
    const view = new PlateView(canvas, new Simulation(name), "agents");
    return { canvas, renderer, view };
  });
  const setup = performance.now() - started;

  const boxes = new BoxList();
  const costs: number[] = [];
  for (let frame = 0; frame < FRAMES; frame++) {
    await nextFrame();
    const before = performance.now();
    for (const { canvas, renderer, view } of plates) {
      view.update({ seconds: 0.03, steps: frame % 3 ? 0 : 1, still: false });
      boxes.clear();
      view.fill(boxes);
      const camera = { yaw: view.yaw(0), ...view.camera(340, 225) };
      renderer.draw(canvas, boxes, camera, SIZE);
    }
    // Reading one pixel back makes the drawing finish inside the measurement.
    for (const { canvas } of plates)
      if (method === "own") {
        const gl = canvas.getContext("webgl2");
        gl?.readPixels(
          0,
          0,
          1,
          1,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          new Uint8Array(4),
        );
      } else canvas.getContext("2d")?.getImageData(0, 0, 1, 1);
    costs.push(performance.now() - before);
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
  const result = {
    method,
    plates: count,
    setupMs: round(setup),
    frameMs: round(median(costs.slice(WARM_UP))),
    lost: [...lost],
    boxesPerPlate: boxes.count,
  };
  for (const { renderer } of plates) renderer.dispose();
  return result;
}

/** Opens 16 surfaces, draws on some of them again, then opens one more. Which one goes? */
async function whichIsLost(drawnAgain: number[]) {
  document.body.replaceChildren();
  const lost: number[] = [];
  const open = (index: number) => {
    const canvas = addCanvas();
    const renderer = openSurface(() => lost.push(index), canvas);
    const view = new PlateView(canvas, new Simulation("waves"), "agents");
    const draw = () => {
      const boxes = new BoxList();
      view.fill(boxes);
      const camera = { yaw: view.yaw(0), ...view.camera(340, 225) };
      renderer.draw(canvas, boxes, camera, SIZE);
    };
    draw();
    return { renderer, draw };
  };
  const plates = Array.from({ length: 16 }, (_, index) => open(index));
  await nextFrame();
  for (const index of drawnAgain) plates[index]?.draw();
  await nextFrame();
  plates.push(open(16));
  await new Promise((resolve) => setTimeout(resolve, 200));
  for (const { renderer } of plates) renderer.dispose();
  return { drawnAgain, lost };
}

declare global {
  interface Window {
    bench?: { run: typeof run; whichIsLost: typeof whichIsLost };
  }
}
window.bench = { run, whichIsLost };
