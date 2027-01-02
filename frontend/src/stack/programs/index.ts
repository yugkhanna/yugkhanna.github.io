import type { ProgramName, Topic } from "../../lib/api";
import type { Grid, Random } from "../grid";
import { agents } from "./agents";
import { ask } from "./ask";
import { attention } from "./attention";
import { cache } from "./cache";
import { call } from "./call";
import { curve } from "./curve";
import { evaluation } from "./eval";
import { lamps } from "./lamps";
import { life } from "./life";
import { python } from "./python";
import { reach } from "./reach";
import { rush } from "./rush";
import { small } from "./small";
import { sort } from "./sort";
import { test } from "./test";
import { waves } from "./waves";

/** What a running program can see and say. */
export interface ProgramContext {
  random: Random;
  /** Index into the program's `modes`, which the reader can switch. */
  mode: number;
  /** A short live count shown beside the demo's buttons. */
  status: string;
}

/** Moves the program on by one step and writes every cell's height and glow, both 0 to 1. */
export type Step = (height: Grid, glow: Grid) => void;

export interface Program {
  /** The colour used when nothing else says which topic the plate belongs to. */
  topic: Topic;
  /** Says what the plate shows, for people who cannot see it. */
  label: string;
  /** Ways to run it that the reader can switch between on the post page. */
  modes?: { names: string[]; initial: number; caption: string };
  start: (context: ProgramContext) => Step;
}

/**
 * Every program a post can use. To add one, write `<name>.ts` beside this file, add it here, and
 * add the name to `ProgramName` in lib/api.ts and `Program` in backend/app/models.py.
 */
export const programs: Record<ProgramName, Program> = {
  agents,
  ask,
  attention,
  cache,
  call,
  curve,
  eval: evaluation,
  lamps,
  life,
  python,
  reach,
  rush,
  small,
  sort,
  test,
  waves,
};
