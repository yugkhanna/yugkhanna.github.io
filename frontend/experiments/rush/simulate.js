/** Runs every rule against every cheat, and writes the article's numbers to simulated.json. */
import { writeFileSync } from "node:fs";
import process from "node:process";
import { RUSH, simulate } from "../../src/figures/rush/simulate.ts";

const RUNS = 24;
const middle = (values) => {
  const sorted = values.toSorted((a, b) => a - b);
  return (
    ((sorted[(sorted.length - 1) >> 1] ?? 0) +
      (sorted[sorted.length >> 1] ?? 0)) /
    2
  );
};
const mean = (values) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;
const round = (value) => Math.round(value * 10) / 10;

function spread(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const at = (share) =>
    round(sorted[Math.round(share * (sorted.length - 1))] ?? 0);
  return { middle: round(middle(values)), low: at(0.1), high: at(0.9) };
}

function measure(name, options) {
  const runs = Array.from({ length: RUNS }, (_, seed) =>
    simulate({ ...options, seed: seed + 1 }),
  );
  const cheats = (options.teams ?? []).filter((one) => one !== "honest").length;
  const last = runs.map(({ minutes }) =>
    mean(minutes.slice(-30).map(({ seconds }) => seconds)),
  );
  const before = runs.map(({ minutes }) =>
    mean(minutes.slice(20, RUSH.start / 60).map(({ seconds }) => seconds)),
  );
  return {
    name,
    rule: options.rule,
    cheats,
    cheat: cheats ? options.teams?.[0] : "honest",
    cheatWaits: cheats
      ? spread(runs.map(({ waits }) => mean(waits.slice(0, cheats))))
      : null,
    othersWait:
      cheats < 4
        ? spread(runs.map(({ waits }) => mean(waits.slice(cheats))))
        : null,
    stepBefore: spread(before),
    stepAtTheEnd: spread(last),
    // Still slower than five seconds a step, two hours and ten minutes after the rush.
    stillDown: last.filter((seconds) => seconds > 5).length,
  };
}

const rules = ["line", "equal", "lend", "pay"];
const cheats = ["keep", "fake", "names"];
const results = [
  measure("none", { rule: "none" }),
  measure("none told", { rule: "none", returns: "told" }),
  measure("none one lies", { rule: "none", returns: "one lies" }),
  measure("none all lie", { rule: "none", returns: "all lie" }),
  ...rules.flatMap((rule) => [
    measure(rule, { rule }),
    ...cheats.map((cheat) =>
      measure(`${rule} ${cheat}`, { rule, teams: [cheat] }),
    ),
    measure(`${rule} all keep`, {
      rule,
      teams: ["keep", "keep", "keep", "keep"],
    }),
    measure(`${rule} all fake`, {
      rule,
      teams: ["fake", "fake", "fake", "fake"],
    }),
  ]),
];

// Change one size at a time, to see where the results stop holding.
const SIZES = [
  ["a third fewer agents", { rate: 0.04 }],
  ["a sixth fewer agents", { rate: 0.05 }],
  ["a sixth more agents", { rate: 0.07 }],
  ["a rush of 1.5 times", { rush: 1.5 }],
  ["a rush of 3 times", { rush: 3 }],
  ["a third less room", { room: 600_000, places: 19 }],
  ["a third more room", { room: 1_200_000, places: 37 }],
  ["a quarter fewer places", { places: 21 }],
  ["a quarter more places", { places: 35 }],
];
const sizes = SIZES.map(([size, change]) => ({
  size,
  none: measure(size, { rule: "none", ...change }),
  line: measure(size, { rule: "line", ...change }),
  lineFake: measure(size, { rule: "line", teams: ["fake"], ...change }),
  pay: measure(size, { rule: "pay", ...change }),
  payFake: measure(size, { rule: "pay", teams: ["fake"], ...change }),
}));

if (process.argv[2] === "--write")
  writeFileSync(
    new URL("simulated.json", import.meta.url),
    JSON.stringify({ runs: RUNS, results, sizes }, null, 1) + "\n",
  );
for (const { name, cheatWaits, othersWait, stepAtTheEnd, stillDown } of results)
  console.log(
    name.padEnd(18),
    "cheat",
    String(cheatWaits?.middle ?? "-").padStart(6),
    "others",
    String(othersWait?.middle ?? "-").padStart(6),
    `(${String(othersWait?.low)} to ${String(othersWait?.high)})`,
    "step at the end",
    stepAtTheEnd.middle,
    "still down",
    stillDown,
  );
for (const { size, none, line, lineFake, pay, payFake } of sizes)
  console.log(
    size.padEnd(24),
    `down ${String(none.stillDown)}/${String(RUNS)}, with a line ${String(line.stillDown)}`,
    `| line ${String(line.othersWait?.middle)}, cheat ${String(lineFake.cheatWaits?.middle)} / ${String(lineFake.othersWait?.middle)}`,
    `| pay ${String(pay.othersWait?.middle)}, cheat ${String(payFake.cheatWaits?.middle)} / ${String(payFake.othersWait?.middle)}`,
  );
