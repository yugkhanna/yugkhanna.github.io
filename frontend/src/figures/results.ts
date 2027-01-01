import results from "../../experiments/webgl-limit/results.json";

/** Measured by experiments/webgl-limit. Colours follow the method through every chart. */
export const METHODS = [
  { id: "own", name: "A surface each", colour: "var(--topic-0)" },
  { id: "shared", name: "One shared surface", colour: "var(--topic-2)" },
  { id: "canvas", name: "Plain 2D canvas", colour: "var(--topic-1)" },
] as const;

export const runsOf = (method: (typeof METHODS)[number]["id"]) =>
  results.runs.filter((run) => run.method === method);
