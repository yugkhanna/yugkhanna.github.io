import type { ProgramName } from "../lib/api";
import { BoxList } from "../stack/boxes";
import { programs } from "../stack/programs";
import type { Renderer } from "../stack/renderer";
import { Simulation } from "../stack/simulation";
import { stage } from "../stack/stage";
import { PlateView } from "../stack/views";
import { createWebglRenderer } from "../stack/webglRenderer";
import type { Theme } from "../theme/themes";

export const MAX_PLATES = 32;
export type Method = "one_each" | "shared";

export interface Result {
  method: Method;
  plates: number;
  /** WebGL surfaces the page opened. */
  surfaces: number;
  /** Numbers of the plates that went dark, counted from 1 in the order they were opened. */
  dark: number[];
}

const SIZE = { width: 120, height: 80, pixelRatio: 2 };
const FRAMES = 45;
/** Slow machines stop here instead, after enough frames for every lost surface to be reported. */
const MAX_MS = 1500;
const MIN_FRAMES = 6;
const names = Object.keys(programs) as ProgramName[];

/** Waits for the next frame, or a moment longer when the browser has stopped drawing. */
const nextFrame = () =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 500);
    requestAnimationFrame(() => {
      clearTimeout(timer);
      resolve();
    });
  });

/**
 * Opens real WebGL surfaces, one for each canvas or one for all, draws for about a second and
 * reports which plates went dark. The site's own surface is closed meanwhile, so the browser never
 * takes that one, and everything is handed back at the end. Null when there is no WebGL. Throws if
 * it could not finish, so that half an experiment never looks like a result.
 */
export async function runExperiment(
  canvases: HTMLCanvasElement[],
  method: Method,
  theme: Theme,
  signal: AbortSignal,
): Promise<Result | null> {
  const takeBack = stage.lend();
  const renderers: Renderer[] = [];
  const dark = new Set<number>();

  const open = (onLost: () => void) => {
    const renderer = createWebglRenderer(onLost);
    if (renderer) {
      renderers.push(renderer);
      renderer.setTheme(theme);
    }
    return renderer;
  };
  const turnOff = (index: number) => {
    dark.add(index);
    const canvas = canvases[index];
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
  };

  try {
    const shared =
      method === "shared"
        ? open(() => {
            canvases.forEach((_, index) => {
              turnOff(index);
            });
          })
        : null;
    if (method === "shared" && !shared) return null;

    const plates = canvases.map((canvas, index) => {
      const renderer =
        shared ??
        open(() => {
          turnOff(index);
        });
      const name = names[index % names.length] ?? "waves";
      const topic = programs[name].topic;
      return {
        renderer,
        view: new PlateView(canvas, new Simulation(name), topic),
      };
    });
    if (renderers.length === 0) return null;

    const boxes = new BoxList();
    const steps = stage.isPlaying() ? 1 : 0;
    const started = performance.now();
    for (let frame = 0; frame < FRAMES; frame++) {
      if (frame >= MIN_FRAMES && performance.now() - started > MAX_MS) break;
      await nextFrame();
      signal.throwIfAborted();
      if (document.hidden)
        throw new Error("The experiment only runs while its page is visible");
      plates.forEach(({ renderer, view }, index) => {
        if (!renderer) dark.add(index);
        if (!renderer || dark.has(index)) return;
        view.update({
          seconds: 1 / 60,
          steps: frame % 4 === 0 ? steps : 0,
          still: false,
        });
        boxes.clear();
        view.fill(boxes);
        renderer.draw(
          view.canvas,
          boxes,
          { yaw: view.yaw(0), ...view.camera(SIZE.width, SIZE.height) },
          SIZE,
        );
      });
    }
    return {
      method,
      plates: canvases.length,
      surfaces: renderers.length,
      dark: [...dark].map((index) => index + 1).sort((a, b) => a - b),
    };
  } finally {
    for (const renderer of renderers) renderer.dispose();
    takeBack();
  }
}
