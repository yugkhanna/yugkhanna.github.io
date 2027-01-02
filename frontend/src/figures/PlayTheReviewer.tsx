import { useState } from "react";
import { Button } from "../components/Button";
import styles from "./Figure.module.css";
import { describeTools } from "./OpenTheBox";
import reach from "./Reach.module.css";
import { describePower, servers } from "./reach";

/** Real updates. Three of them reached for something new. */
const ROUNDS = [
  ["firecrawl-mcp", "3.46.0"],
  ["@upstash/context7-mcp", "4.9.16"],
  ["@modelcontextprotocol/server-filesystem", "2.5.0"],
  ["chrome-devtools-mcp", "1.14.0"],
  ["@notionhq/notion-mcp-server", "2.5.0"],
  ["@stripe/mcp", "0.2.3"],
  ["@playwright/mcp", "0.0.84"],
].flatMap(([id, version]) => {
  const server = servers.find((one) => one.id === id);
  const release = server?.releases.find((one) => one.version === version);
  return server && release ? [{ name: server.name, release }] : [];
});

const freshOf = (round: (typeof ROUNDS)[number]) =>
  round.release.update?.fresh ?? [];

export default function PlayTheReviewer() {
  const [held, setHeld] = useState<boolean[]>([]);
  const round = ROUNDS[held.length];
  const answer = (isHeld: boolean) => {
    setHeld([...held, isHeld]);
  };

  if (round)
    return (
      <>
        <p>
          Update {held.length + 1} of {ROUNDS.length}. This is what its package
          tells you.
        </p>
        <div className={reach.card} aria-live="polite">
          <h3>
            {round.name} {round.release.version}
          </h3>
          <p>{describeTools(round.release)}</p>
        </div>
        <div className={styles.controls}>
          <Button
            onClick={() => {
              answer(false);
            }}
          >
            Let it in
          </Button>
          <Button
            onClick={() => {
              answer(true);
            }}
          >
            Hold it and look closer
          </Button>
        </div>
      </>
    );

  const missed = ROUNDS.filter(
    (one, index) => freshOf(one).length > 0 && !held[index],
  ).length;
  const wasted = ROUNDS.filter(
    (one, index) => freshOf(one).length === 0 && held[index],
  ).length;
  const reached = ROUNDS.filter((one) => freshOf(one).length > 0).length;
  return (
    <>
      <p role="status" className={reach.count}>
        You let {missed} of the {reached} new reaches through, and stopped{" "}
        {wasted} {wasted === 1 ? "update" : "updates"} for nothing.
      </p>
      <div className={reach.card}>
        <ul className={reach.powers}>
          {ROUNDS.map((one, index) => (
            <li
              key={one.name}
              className={freshOf(one).length > 0 ? reach.fresh : undefined}
            >
              {one.name}:{" "}
              {freshOf(one).map(describePower).join(", ") || "nothing new"}. You{" "}
              {held[index] ? "held it" : "let it in"}.
            </li>
          ))}
        </ul>
      </div>
      <Button
        onClick={() => {
          setHeld([]);
        }}
      >
        Play again
      </Button>
    </>
  );
}
