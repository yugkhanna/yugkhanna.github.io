import measured from "../../../experiments/rush/measured.json";
import simulated from "../../../experiments/rush/simulated.json";

interface RealRun {
  rule: string;
  cheats: number;
  seed: number;
  waits: { cheat: number | null; others: number | null };
  minutes: { seconds: number | null; kept: number | null; steps: number }[];
}

/** Measured on a real server by experiments/rush/real.py. */
export const realRuns: RealRun[] = measured.runs;

export const realRun = (rule: string, cheats = 0, seed = 1) =>
  realRuns.find(
    (run) => run.rule === rule && run.cheats === cheats && run.seed === seed,
  );

/** The average wait of the two real runs of a case, in seconds. */
export function realWaits(rule: string, cheats: number) {
  const runs = realRuns.filter(
    (run) => run.rule === rule && run.cheats === cheats,
  );
  const mean = (group: "cheat" | "others") =>
    runs.reduce((sum, { waits }) => sum + (waits[group] ?? 0), 0) / runs.length;
  return { cheat: mean("cheat"), others: mean("others") };
}

/** The middle of many simulated runs, from experiments/rush/simulate.js. */
export const simulatedRuns = simulated.runs;
export const simulatedResult = (name: string) =>
  simulated.results.find((result) => result.name === name);

/** 5.52 becomes "6 s", and 688.9 becomes "11 min 29 s". */
export function sayTime(seconds: number) {
  const whole = Math.round(seconds);
  if (whole < 100) return `${String(whole)} s`;
  const rest = whole % 60;
  const minutes = `${String(Math.floor(whole / 60))} min`;
  return rest ? `${minutes} ${String(rest)} s` : minutes;
}

/** 688.9 becomes "11:29". */
export function sayClock(seconds: number) {
  const whole = Math.round(seconds);
  const rest = String(whole % 60).padStart(2, "0");
  return `${String(Math.floor(whole / 60))}:${rest}`;
}
