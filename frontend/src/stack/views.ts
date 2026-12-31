import type { ProgramName, Topic } from "../lib/api";
import { topicIndex } from "../lib/topics";
import type { BoxList } from "./boxes";
import { clamp } from "./grid";
import { PITCH, type Camera } from "./renderer";
import { Simulation } from "./simulation";

export interface Tick {
  /** Seconds since the last frame. */
  seconds: number;
  /** Program steps to run. */
  steps: number;
  /** Go straight to the end of any movement, because nothing is animating. */
  still: boolean;
}

/** How much of a movement to cover this frame, given how much is left after one second. */
const easing = ({ seconds, still }: Tick, leftAfterOneSecond: number) =>
  still ? 1 : 1 - Math.pow(leftAfterOneSecond, seconds);

/** Something drawn on one canvas, which people can drag to turn. */
export abstract class View {
  /** The stage version this was last drawn at, so that still views are not drawn twice. */
  drawnVersion = -1;
  protected turned = 0;

  constructor(readonly canvas: HTMLCanvasElement) {}

  abstract update(tick: Tick): void;
  abstract fill(boxes: BoxList): void;
  abstract camera(width: number, height: number): Omit<Camera, "yaw">;

  yaw(sway: number) {
    return Math.PI / 4 + sway + this.turned;
  }

  /** Lets the reader drag the view around. Returns a function that stops it. */
  listenForDrags(onTurn: () => void): () => void {
    const controller = new AbortController();
    const { signal } = controller;
    let lastX: number | null = null;
    this.canvas.addEventListener(
      "pointerdown",
      (event) => {
        lastX = event.clientX;
        this.canvas.setPointerCapture(event.pointerId);
      },
      { signal },
    );
    this.canvas.addEventListener(
      "pointermove",
      (event) => {
        if (lastX === null) return;
        this.turned -= (event.clientX - lastX) * 0.008;
        lastX = event.clientX;
        onTurn();
      },
      { signal },
    );
    for (const name of ["pointerup", "pointercancel"] as const)
      this.canvas.addEventListener(name, () => (lastX = null), { signal });
    return () => {
      controller.abort();
    };
  }
}

export class PlateView extends View {
  private readonly topic: number;

  constructor(
    canvas: HTMLCanvasElement,
    readonly simulation: Simulation,
    topic: Topic,
    /** Only shows the simulation, because another view already runs it. */
    private readonly isCopy = false,
  ) {
    super(canvas);
    this.topic = topicIndex(topic);
  }

  update(tick: Tick) {
    if (this.isCopy) return;
    this.simulation.advance(tick.steps);
    this.simulation.settle(easing(tick, 0.0008));
  }

  fill(boxes: BoxList) {
    boxes.addPlate(this.simulation, this.topic, {
      fade: this.simulation.isMuted() ? 0.55 : 0,
    });
  }

  camera(width: number, height: number) {
    return { scale: Math.min(width / 38.5, height / 25.5), centreY: 1.6 };
  }
}

export interface Layer {
  program: ProgramName;
  topic: Topic;
}

/** Where the light falls: how well each layer matches, or null when nothing does. */
export type Aim = {
  focus: number;
  weights: number[];
  /** Keeps the best match in the stack, for something found and not opened yet. */
  isClosed?: boolean;
} | null;

const GAP = 11;
const VISIBLE_LAYERS = 4.2;
const NO_DROP = -9;
/** Looks a little below the top layer, because there is nothing above it to see. */
const HIGHEST_VIEW = 0.6;
const RESTING_WEIGHT = 0.12;

export class StackView extends View {
  private readonly layers: {
    simulation: Simulation;
    topic: number;
    weight: number;
    target: number;
  }[];
  private focus: number;
  private targetFocus: number;
  private slide = 0;
  private targetSlide = 0;
  private drop = NO_DROP;

  constructor(canvas: HTMLCanvasElement, layers: Layer[]) {
    super(canvas);
    this.layers = layers.map(({ program, topic }) => ({
      simulation: new Simulation(program),
      topic: topicIndex(topic),
      weight: 0,
      target: 0,
    }));
    this.focus = this.targetFocus = Math.min(1, layers.length - 1);
  }

  /** Lets a light fall through the stack, then slides out the best match unless told not to. */
  aim(aim: Aim) {
    const best = Math.max(0, ...(aim?.weights ?? []));
    this.layers.forEach((layer, index) => {
      const weight = aim?.weights[index] ?? 0;
      layer.target =
        aim && best > 0
          ? RESTING_WEIGHT + ((1 - RESTING_WEIGHT) * weight) / best
          : 0;
    });
    if (aim) this.targetFocus = aim.focus;
    this.targetSlide = aim && !aim.isClosed ? 1 : 0;
    this.drop = -1;
  }

  update(tick: Tick) {
    const amount = easing(tick, 0.004);
    this.focus += (this.targetFocus - this.focus) * amount;
    this.slide += (this.targetSlide - this.slide) * amount;
    if (tick.still) this.drop = NO_DROP;
    else if (this.drop > NO_DROP) {
      this.drop += tick.seconds * 7;
      if (this.drop > this.layers.length + 1) this.drop = NO_DROP;
    }
    this.layers.forEach((layer, index) => {
      layer.weight += (layer.target - layer.weight) * amount;
      if (!this.isVisible(index)) return;
      layer.simulation.advance(tick.steps);
      layer.simulation.settle(easing(tick, 0.0008));
    });
  }

  fill(boxes: BoxList) {
    this.layers.forEach(({ simulation, topic, weight }, index) => {
      if (!this.isVisible(index)) return;
      const away = Math.abs(index - this.focus);
      const lit =
        this.drop > NO_DROP
          ? Math.max(0, 1 - Math.abs(this.drop - index) * 1.4)
          : 0;
      boxes.addPlate(simulation, topic, {
        slide: Math.max(0, 1 - away) * this.slide * 7,
        y: -index * GAP - lit * 0.8,
        fade: clamp(away * 0.17 + (1 - weight) * 0.25, 0, 0.82),
        brightness: clamp(weight + lit, 0, 1),
      });
    });
    if (this.drop > -1 && this.drop < this.layers.length) this.addLight(boxes);
  }

  camera(width: number, height: number) {
    const isPhone = width < 600;
    return {
      scale: Math.min(width / (isPhone ? 41 : 44), height / 46, 26),
      centreY:
        -Math.max(this.focus, HIGHEST_VIEW) * GAP * Math.cos(PITCH) -
        2.5 +
        (isPhone ? 1 : 0),
    };
  }

  /** The falling light, with a tail that fades out behind it. */
  private addLight(boxes: BoxList) {
    const y = -Math.max(0, this.drop) * GAP + 7.5;
    const topic = this.layers[Math.round(this.targetFocus)]?.topic ?? 0;
    boxes.add(-0.9, y, -0.9, 1.8, 1.8, 1.8, 1, 0, 0, topic);
    for (let i = 1; i < 6; i++)
      boxes.add(
        -0.35,
        y + 0.5 + i * 2,
        -0.35,
        0.7,
        0.9,
        0.7,
        1 - i * 0.16,
        0,
        i * 0.15,
        topic,
      );
  }

  private isVisible(index: number) {
    return Math.abs(index - this.focus) <= VISIBLE_LAYERS;
  }
}
