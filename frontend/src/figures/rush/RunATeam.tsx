import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { registerTools } from "../../webmcp/useWebMcp";
import figure from "../Figure.module.css";
import { Bars } from "./Bars";
import styles from "./Rush.module.css";
import { sayTime } from "./results";
import { type Cheat, type Rule, TEAMS, simulate } from "./simulate";

const RUNS = 8;
const RULES: { id: Rule; name: string }[] = [
  { id: "line", name: "First come, first served" },
  { id: "equal", name: "Equal places" },
  { id: "lend", name: "Lend the empty ones" },
  { id: "pay", name: "Pay for your time" },
];
const PLAYS: { id: Cheat; name: string }[] = [
  { id: "honest", name: "Play fair" },
  { id: "keep", name: "Keep my places" },
  { id: "fake", name: "Keep them, and look busy" },
  { id: "names", name: "Sign in as three teams" },
];
const isRule = (value: unknown): value is Rule =>
  RULES.some(({ id }) => id === value);
const isPlay = (value: unknown): value is Cheat =>
  PLAYS.some(({ id }) => id === value);

interface Result {
  rule: Rule;
  play: Cheat;
  you: number;
  others: number;
  /** Your wait if you had played fair in the same rushes. */
  fair: number;
}

const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** You are the first team. The other three are honest. */
export function playRush(rule: Rule, play: Cheat): Result {
  const rushes = (teams: Cheat[]) =>
    Array.from({ length: RUNS }, (_, seed) =>
      simulate({ rule, teams, seed: seed + 101 }),
    );
  const runs = rushes([play]);
  const fair = play === "honest" ? runs : rushes([]);
  return {
    rule,
    play,
    you: mean(runs.map(({ waits }) => waits[0] ?? 0)),
    others: mean(
      runs.map(
        ({ waits }) => waits.slice(1).reduce((a, b) => a + b, 0) / (TEAMS - 1),
      ),
    ),
    fair: mean(fair.map(({ waits }) => waits[0] ?? 0)),
  };
}

function judge({ play, you, fair }: Result) {
  if (play === "honest")
    return "That is what everybody waits when everybody plays fair. Now try to do better.";
  if (you < fair * 0.9)
    return `It paid. Fair play would have cost you ${sayTime(fair)}.`;
  if (you > fair * 1.1)
    return `It backfired. Fair play would have cost you only ${sayTime(fair)}.`;
  return `It wasn't worth it. Fair play would have cost you ${sayTime(fair)}.`;
}

export default function RunATeam() {
  const [rule, setRule] = useState<Rule>("line");
  const [play, setPlay] = useState<Cheat>("honest");
  const [result, setResult] = useState<Result | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const run = useCallback((how: Rule, what: Cheat) => {
    const outcome = playRush(how, what);
    setRule(how);
    setPlay(what);
    setResult(outcome);
    return outcome;
  }, []);

  useEffect(
    () =>
      registerTools([
        {
          name: "play_rush",
          description:
            "Play this article's simulation while the reader watches. You run one of four teams that share an AI server through a rush. The entrance follows the rule you choose, and the other three teams are honest. Returns the average seconds that your agents and the other teams' agents waited, and what you would have waited by playing fair.",
          inputSchema: {
            type: "object",
            properties: {
              rule: { type: "string", enum: RULES.map(({ id }) => id) },
              strategy: {
                type: "string",
                enum: PLAYS.map(({ id }) => id),
                description:
                  "honest: say when an agent has finished. keep: never say so, and reuse the place. fake: the same, and make empty places look busy. names: sign in as three teams.",
              },
            },
            required: ["rule", "strategy"],
          },
          execute: ({ rule: how, strategy }) => {
            if (!isRule(how))
              return Promise.reject(
                new Error("rule must be line, equal, lend or pay"),
              );
            if (!isPlay(strategy))
              return Promise.reject(
                new Error("strategy must be honest, keep, fake or names"),
              );
            root.current?.scrollIntoView({ block: "center" });
            const { you, others, fair } = run(how, strategy);
            return Promise.resolve(
              JSON.stringify({
                rule: how,
                strategy,
                your_wait_seconds: Math.round(you),
                other_teams_wait_seconds: Math.round(others),
                your_wait_if_fair_seconds: Math.round(fair),
              }),
            );
          },
        },
      ]),
    [run],
  );

  return (
    <div ref={root}>
      <div className={styles.choices}>
        <div role="group" aria-label="The rule at the entrance">
          <p>The rule at the entrance</p>
          <div className={figure.controls}>
            {RULES.map(({ id, name }) => (
              <Button
                key={id}
                aria-pressed={id === rule}
                onClick={() => {
                  setRule(id);
                  setResult(null);
                }}
              >
                {name}
              </Button>
            ))}
          </div>
        </div>
        <div role="group" aria-label="What your team does">
          <p>What your team does</p>
          <div className={figure.controls}>
            {PLAYS.map(({ id, name }) => (
              <Button
                key={id}
                aria-pressed={id === play}
                onClick={() => {
                  setPlay(id);
                  setResult(null);
                }}
              >
                {name}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <Button
            onClick={() => {
              run(rule, play);
            }}
          >
            Start the rush
          </Button>
        </div>
      </div>
      <div className={styles.result} role="status">
        {!result && <p>Nothing has run yet. The others are ready.</p>}
        {result && (
          <>
            <p className={figure.chartTitle}>
              Average wait at the entrance, over {RUNS} rushes
            </p>
            <Bars
              longest={Math.max(result.you, result.others, result.fair)}
              bars={[
                {
                  name: "Your team",
                  value: result.you,
                  ...(result.play === "honest" ? {} : { kind: "cheat" }),
                },
                { name: "The others", value: result.others },
              ]}
            />
            <p className={styles.said}>{judge(result)}</p>
          </>
        )}
      </div>
    </div>
  );
}
