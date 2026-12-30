import type { ProgramName } from "../lib/api";
import {
  CELLS,
  SIZE,
  cellAt,
  createGrid,
  createRandom,
  isInside,
  read,
} from "./grid";
import {
  type Program,
  type ProgramContext,
  type Step,
  programs,
} from "./programs";

/** Steps run before a plate is first shown, so that nothing starts out empty. */
const WARM_UP = 46;

/** One running program, and the smoothed picture of it that gets drawn. */
export class Simulation {
  readonly height = createGrid();
  readonly glow = createGrid();
  readonly shadow = createGrid();

  private muted = false;
  private readonly nextHeight = createGrid();
  private readonly nextGlow = createGrid();
  private readonly context: ProgramContext;
  private readonly runStep: Step;
  private readonly listeners = new Set<() => void>();

  /** Pass a `program` to run one that is not a post's own, such as a figure in an article. */
  constructor(name: ProgramName, program: Program = programs[name]) {
    this.context = {
      random: createRandom(7 + name.length * 31 + name.charCodeAt(0)),
      mode: program.modes?.initial ?? 0,
      status: "",
    };
    this.runStep = program.start(this.context);
    this.advance(WARM_UP);
    this.settle(1);
  }

  advance(steps: number) {
    if (this.muted) return;
    const before = this.context.status;
    for (let i = 0; i < steps; i++)
      this.runStep(this.nextHeight, this.nextGlow);
    if (this.context.status !== before)
      for (const listener of this.listeners) listener();
  }

  /** Moves the picture towards the program's latest step. 1 goes all the way. */
  settle(amount: number) {
    for (let cell = 0; cell < CELLS; cell++) {
      const height = read(this.height, cell);
      const glow = read(this.glow, cell);
      const targetGlow = this.muted ? 0 : read(this.nextGlow, cell);
      this.height[cell] =
        height + (read(this.nextHeight, cell) - height) * amount;
      this.glow[cell] = glow + (targetGlow - glow) * amount;
    }
    this.castShadows();
  }

  /** A muted program stands still and loses its colour. */
  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted() {
    return this.muted;
  }

  setMode(mode: number) {
    this.context.mode = mode;
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getStatus = () => this.context.status;

  /** Light comes low from the back left, so tall columns shade the ones beyond them. */
  private castShadows() {
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const own = read(this.height, cellAt(x, y));
        let shadow = 0;
        for (let distance = 1; distance < 7; distance++) {
          const fromX = x - distance;
          const fromY = y - (distance >> 1);
          if (!isInside(fromX, fromY)) break;
          const blocker = read(this.height, cellAt(fromX, fromY));
          shadow = Math.max(shadow, blocker - own - distance * 0.075);
        }
        this.shadow[cellAt(x, y)] = Math.min(1, shadow * 5);
      }
  }
}
