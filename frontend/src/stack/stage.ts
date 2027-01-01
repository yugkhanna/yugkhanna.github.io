import { loadSetting, saveSetting } from "../lib/storage";
import { type Theme, themes } from "../theme/themes";
import { BoxList } from "./boxes";
import { createCanvasRenderer } from "./canvasRenderer";
import type { Renderer } from "./renderer";
import type { View } from "./views";
import { createWebglRenderer } from "./webglRenderer";

const STEP_SECONDS = 0.075;
const FRAME_SECONDS = 0.028;
/** Views this far off the screen, in pixels, are not drawn. */
const MARGIN = 80;
const MOTION_KEY = "motion";

/** Runs and draws every plate on the page from one loop. */
class Stage {
  private readonly views = new Set<View>();
  private readonly boxes = new BoxList();
  private readonly listeners = new Set<() => void>();
  private renderer: Renderer | null = null;
  private theme: Theme = themes[0];
  private playing: boolean | null = null;
  private version = 0;
  private request = 0;
  private lastFrame = 0;
  private unspentSeconds = 0;
  private isLent = false;

  /** Shows a view until the returned function is called. */
  add(view: View): () => void {
    if (this.views.size === 0) {
      window.addEventListener("scroll", this.schedule, { passive: true });
      window.addEventListener("resize", this.refresh);
    }
    this.views.add(view);
    const stopDragging = view.listenForDrags(this.refresh);
    this.schedule();
    return () => {
      stopDragging();
      this.views.delete(view);
      if (this.views.size > 0) return;
      window.removeEventListener("scroll", this.schedule);
      window.removeEventListener("resize", this.refresh);
    };
  }

  setTheme(theme: Theme) {
    this.theme = theme;
    this.renderer?.setTheme(theme);
    this.refresh();
  }

  /** Motion starts off for people who ask for less of it, and where drawing is slow. */
  readonly isPlaying = (): boolean => {
    this.playing ??= this.getInitialMotion();
    return this.playing;
  };

  setPlaying(playing: boolean) {
    this.playing = playing;
    saveSetting(MOTION_KEY, playing ? "play" : "pause");
    for (const listener of this.listeners) listener();
    this.refresh();
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Draws everything again, even when nothing is moving. */
  readonly refresh = () => {
    this.version++;
    this.schedule();
  };

  /**
   * Stops drawing and closes the WebGL surface, so that an experiment can use every one the
   * browser allows. The plates keep their last picture until the returned function is called.
   */
  lend(): () => void {
    this.isPlaying(); // Settled now, because working it out later could open a surface.
    const wasFast = this.getRenderer().isFast;
    this.isLent = true;
    if (wasFast) {
      this.renderer?.dispose();
      this.renderer = null;
    }
    return () => {
      this.isLent = false;
      if (wasFast && !this.getRenderer().isFast) this.stopSlowMotion();
      this.refresh();
    };
  }

  private getInitialMotion() {
    const saved = loadSetting(MOTION_KEY);
    if (saved) return saved === "play";
    return (
      this.getRenderer().isFast &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  private getRenderer(): Renderer {
    this.renderer ??= this.createRenderer();
    return this.renderer;
  }

  private createRenderer(): Renderer {
    try {
      const renderer = createWebglRenderer(() => {
        this.renderer = createCanvasRenderer(this.theme);
        this.stopSlowMotion();
        this.refresh();
      });
      if (renderer) {
        renderer.setTheme(this.theme);
        return renderer;
      }
    } catch (error) {
      console.warn("WebGL failed, so the plates are drawn without it", error);
    }
    return createCanvasRenderer(this.theme);
  }

  /** Not saved, because the reader did not choose it. */
  private stopSlowMotion() {
    this.playing = false;
    for (const listener of this.listeners) listener();
  }

  private readonly schedule = () => {
    if (!this.isLent && this.request === 0 && this.views.size > 0)
      this.request = requestAnimationFrame(this.frame);
  };

  private readonly frame = (now: number) => {
    this.request = 0;
    if (this.isLent) return;
    const playing = this.isPlaying();
    const seconds = Math.min(0.1, (now - this.lastFrame) / 1000);
    if (playing) {
      this.schedule();
      if (seconds < FRAME_SECONDS) return;
    }
    this.lastFrame = now;

    let steps = 0;
    if (playing) {
      this.unspentSeconds += seconds;
      steps = Math.floor(this.unspentSeconds / STEP_SECONDS);
      this.unspentSeconds -= steps * STEP_SECONDS;
    }
    const sway = playing ? Math.sin(now * 0.00025) * 0.1 : 0;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    for (const view of this.views) {
      if (!playing && view.drawnVersion === this.version) continue;
      const { width, height, top, bottom } =
        view.canvas.getBoundingClientRect();
      if (width === 0 || height === 0) continue;
      if (bottom < -MARGIN || top > window.innerHeight + MARGIN) continue;

      view.update({ seconds, steps, still: !playing });
      this.boxes.clear();
      view.fill(this.boxes);
      this.getRenderer().draw(
        view.canvas,
        this.boxes,
        { yaw: view.yaw(sway), ...view.camera(width, height) },
        { width, height, pixelRatio },
      );
      view.drawnVersion = this.version;
    }
  };
}

export const stage = new Stage();
