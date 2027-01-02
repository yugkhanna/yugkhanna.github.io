import figure from "../Figure.module.css";
import reach from "../Reach.module.css";
import { Bars } from "./Bars";
import styles from "./Rush.module.css";
import { realWaits, sayClock, simulatedResult } from "./results";

const waitsOf = (name: string) => {
  const result = simulatedResult(name);
  return {
    cheat: result?.cheatWaits?.middle ?? 0,
    others: result?.othersWait?.middle ?? 0,
  };
};

/** Saying when you will be back, and lying about it. All four end the same way. */
export function FourPromises() {
  const bars = [
    ["none", "Nobody says"],
    ["none told", "All tell the truth"],
    ["none one lies", "One team lies"],
    ["none all lie", "Every team lies"],
  ].map(([name = "", label = ""]) => ({
    name: label,
    value: simulatedResult(name)?.stepAtTheEnd.middle ?? 0,
  }));
  return (
    <>
      <p className={figure.chartTitle}>
        Time for one step, more than two hours after the rush
      </p>
      <Bars bars={bars} />
    </>
  );
}

/** First come, first served, when nobody, one team and every team keeps its places. */
export function StillHere() {
  const honest = waitsOf("line").others;
  const one = waitsOf("line fake");
  const all = waitsOf("line all fake").cheat;
  const longest = Math.max(honest, one.others, all);
  return (
    <>
      <p className={figure.chartTitle}>Average wait at the entrance</p>
      <div className={styles.groups}>
        <div>
          <h4>Nobody cheats</h4>
          <Bars
            longest={longest}
            bars={[{ name: "All teams", value: honest }]}
          />
        </div>
        <div>
          <h4>One team never leaves</h4>
          <Bars
            longest={longest}
            bars={[
              { name: "That team", value: one.cheat, kind: "cheat" },
              { name: "The others", value: one.others },
            ]}
          />
        </div>
        <div>
          <h4>Every team does it</h4>
          <Bars
            longest={longest}
            bars={[{ name: "All teams", value: all, kind: "cheat" }]}
          />
        </div>
      </div>
    </>
  );
}

const RULES = [
  { id: "line", name: "First come, first served" },
  { id: "equal", name: "Equal places" },
  { id: "lend", name: "Lend the empty ones" },
  { id: "pay", name: "Pay for your time" },
];
const CHEATS = [
  { id: "keep", name: "Keeps its places" },
  { id: "fake", name: "Keeps them, and looks busy" },
  { id: "names", name: "Signs in as three teams" },
];

/** Every rule against every cheat. */
export function WhichRule() {
  return (
    <div
      className={reach.scroll}
      role="region"
      aria-label="Every rule against every cheat"
      tabIndex={0}
    >
      <table className={reach.table}>
        <thead>
          <tr>
            <th>The rule</th>
            <th>Nobody cheats</th>
            {CHEATS.map(({ id, name }) => (
              <th key={id}>{name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {RULES.map(({ id, name }) => {
            const honest = waitsOf(id).others;
            return (
              <tr key={id}>
                <th scope="row">{name}</th>
                <td>{sayClock(honest)}</td>
                {CHEATS.map((cheat) => {
                  const waits = waitsOf(`${id} ${cheat.id}`);
                  // Cheating must not pay: the cheat waits at least as long as an honest team.
                  const holds = waits.cheat >= honest * 0.9;
                  return (
                    <td key={cheat.id}>
                      <i className={holds ? reach.right : undefined} />
                      {holds ? "Holds" : "Beaten"}
                      <br />
                      Cheat {sayClock(waits.cheat)}
                      <br />
                      Others {sayClock(waits.others)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const REAL = [
  {
    title: "First come, first served. Nobody cheats",
    rule: "line",
    name: "line",
    cheats: 0,
  },
  {
    title: "First come, first served. One team keeps its places",
    rule: "line",
    name: "line keep",
    cheats: 1,
  },
  {
    title: "Pay for your time. Nobody cheats",
    rule: "pay",
    name: "pay",
    cheats: 0,
  },
  {
    title: "Pay for your time. One team keeps its places, and looks busy",
    rule: "pay",
    name: "pay fake",
    cheats: 1,
  },
];

/** The same cases, on the real server and in the simulation. Their clocks differ. */
export function SimAndReal() {
  const groups = REAL.map(({ title, rule, name, cheats }) => ({
    title,
    real: realWaits(rule, cheats),
    simulated: waitsOf(name),
    hasCheat: cheats > 0,
  }));
  return (
    <div className={styles.stacked}>
      {(["real", "simulated"] as const).map((kind) => {
        const longest = Math.max(
          ...groups.flatMap((group) => [group[kind].cheat, group[kind].others]),
        );
        return (
          <div key={kind} className={styles.groups}>
            <p className={figure.chartTitle}>
              {kind === "real"
                ? "A real server, 20 minutes, average of two runs"
                : "The simulation, four hours, middle of 24 runs"}
            </p>
            {groups.map(({ title, hasCheat, ...group }) => (
              <div key={title}>
                <h4>{title}</h4>
                <Bars
                  longest={longest}
                  bars={[
                    ...(hasCheat
                      ? [
                          {
                            name: "The cheat",
                            value: group[kind].cheat,
                            kind: "cheat" as const,
                          },
                        ]
                      : []),
                    {
                      name: hasCheat ? "The others" : "All teams",
                      value: group[kind].others,
                    },
                  ]}
                />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
