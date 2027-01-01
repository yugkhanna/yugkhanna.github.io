import { useCallback, useMemo, useRef, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router";
import { AgentRun } from "../components/AgentRun";
import { Answer } from "../components/Answer";
import { AskForm } from "../components/AskForm";
import { BookCall } from "../components/BookCall";
import bookCall from "../components/BookCall.module.css";
import { Button } from "../components/Button";
import { Latest } from "../components/Latest";
import type { ProfileState } from "../components/Layout";
import { TextWithLinks } from "../components/TextWithLinks";
import {
  type Features,
  type ProgramName,
  askTheStack,
  emailOf,
  fetchPosts,
} from "../lib/api";
import { useAgentRun } from "../lib/useAgentRun";
import { useFetch } from "../lib/useFetch";
import { useMedia } from "../lib/useMedia";
import { Stack } from "../stack/Stack";
import { aimOfRun, latestMove } from "../stack/aimOfRun";
import { programs } from "../stack/programs";
import type { Aim, Layer } from "../stack/views";
import styles from "./HomePage.module.css";

const SUGGESTIONS = 3;

/** The stack is never shorter than this. */
const MIN_LAYERS = 5;

const allPrograms: Layer[] = (Object.keys(programs) as ProgramName[]).map(
  (program) => ({ program, topic: programs[program].topic }),
);
const allLit: Aim = { focus: 1, weights: allPrograms.map(() => 1) };
const noLayers: Layer[] = [];

/** While there are only a few posts, plates that nobody has written about yet lie under them. */
function toLayers(posts: Layer[]): Layer[] {
  const used = new Set(posts.map(({ program }) => program));
  const spare = allPrograms.filter(({ program }) => !used.has(program));
  return [...posts, ...spare.slice(0, Math.max(0, MIN_LAYERS - posts.length))];
}

export function HomePage({ features }: { features: Features }) {
  const isOneColumn = useMedia("(max-width: 1100px)");
  const profileState = useOutletContext<ProfileState>();
  const profile =
    profileState.status === "ready" ? profileState.data : undefined;
  const email = profile ? emailOf(profile) : null;
  const [params, setParams] = useSearchParams();
  const postsState = useFetch(fetchPosts);
  // What lies under the summary waits for it, so that nothing is pushed down the page later.
  const isLoading =
    postsState.status === "loading" || profileState.status === "loading";
  const posts =
    !isLoading && postsState.status === "ready" ? postsState.data : undefined;

  const suggestions = (posts ?? [])
    .flatMap(({ suggestion }) => suggestion ?? [])
    .slice(0, SUGGESTIONS);
  // The question lives in the address, so an answer can be shared and agents can set it.
  const asked = params.get("q") ?? "";
  const question = asked || (suggestions[0]?.question ?? "");
  // A new object asks the same question again.
  const [retry, setRetry] = useState({});
  const load = useCallback(
    (signal: AbortSignal) =>
      retry && question ? askTheStack(question, signal) : Promise.resolve(null),
    [question, retry],
  );
  const answer = useFetch(load);

  // The agent only runs when a visitor asks it to. Opening a shared question is not asking.
  const agent = useAgentRun();
  const run = agent.run?.question === question ? agent.run : null;
  const hasFailed = run?.events.some(({ type }) => type === "error");
  const askArea = useRef<HTMLDivElement>(null);
  const watchAgent = (next: string) => {
    agent.start(next);
    // In one column the stack is above the question, so bring both into view.
    if (matchMedia("(max-width: 1100px)").matches)
      requestAnimationFrame(() =>
        askArea.current?.scrollIntoView({
          block: "end",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        }),
      );
  };
  const isFollowing = Boolean(run) && !hasFailed;
  const move = latestMove(run?.events ?? []);

  const layers = useMemo(() => {
    if (isLoading) return noLayers;
    return posts?.length ? toLayers(posts) : allPrograms;
  }, [isLoading, posts]);
  const aim = useMemo((): Aim | undefined => {
    if (isLoading) return undefined;
    if (!posts?.length) return allLit;
    if (isFollowing) return aimOfRun(move, posts);
    if (answer.status === "loading") return undefined;
    const matches =
      answer.status === "ready" ? (answer.data?.matches ?? []) : [];
    const [best] = matches;
    if (!best) return null;
    const shares = new Map(matches.map(({ slug, share }) => [slug, share]));
    return {
      focus: posts.findIndex(({ slug }) => slug === best.slug),
      weights: posts.map(({ slug }) => shares.get(slug) ?? 0),
    };
  }, [answer, isFollowing, isLoading, move, posts]);

  const latest = posts?.[0] && (
    <div className={styles.latest}>
      <Latest post={posts[0]} />
    </div>
  );

  return (
    <>
      <title>Yug Khanna</title>
      <div className={`wrap ${styles.hero}`}>
        <div className={styles.intro}>
          <h1>
            Yug <br />
            Khanna
          </h1>
          <div className={styles.about}>
            {profile?.about.map((paragraph) => (
              <p key={paragraph}>
                <TextWithLinks text={paragraph} />
              </p>
            ))}
          </div>
          {profile && (
            <Link to="/consulting" className={bookCall.button}>
              Work with me
            </Link>
          )}
        </div>
        {isOneColumn && latest}
        <Stack layers={layers} aim={aim} className={styles.stack} />
        {posts && posts.length > 0 && (
          <div ref={askArea} className={styles.ask}>
            <AskForm
              question={question}
              asked={asked}
              suggestions={suggestions}
              onAsk={(next) => {
                if (next === question && answer.status === "error")
                  setRetry({});
                void setParams({ q: next }, { preventScrollReset: true });
                if (features.agent) watchAgent(next);
              }}
            />
            {run && <AgentRun run={run} />}
            {(!run || hasFailed) && <Answer state={answer} />}
            {features.agent && (!run || hasFailed) && question && (
              <Button
                onClick={() => {
                  watchAgent(question);
                }}
              >
                {hasFailed
                  ? "Try the agent again"
                  : "Watch an AI agent answer this"}
              </Button>
            )}
          </div>
        )}
        {!isOneColumn && latest}
      </div>
      {posts && posts.length > 0 && <HowItWorks hasAgent={features.agent} />}
      {profile && (profile.booking_url ?? email) && (
        <BookCall
          url={profile.booking_url}
          email={email}
          canPrepare={features.call_prep}
          canSend={features.messages}
        />
      )}
    </>
  );
}

function HowItWorks({ hasAgent }: { hasAgent: boolean }) {
  return (
    <section className={`wrap ${styles.how}`}>
      {hasAgent ? <AgentSteps /> : <SearchSteps />}
      <Link to="/blog" className={styles.more}>
        Take the stack apart
      </Link>
    </section>
  );
}

function SearchSteps() {
  return (
    <>
      <h2 className="title">
        People and agents <br />
        ask it the same way
      </h2>
      <ol className={`plain-list ${styles.steps}`}>
        <li>
          <h3>A question goes in</h3>
          <p>Type one, or let your own AI agent ask through WebMCP.</p>
        </li>
        <li>
          <h3>It falls through the layers</h3>
          <p>
            Each post is scored against it. The better the match, the brighter
            it burns.
          </p>
        </li>
        <li>
          <h3>An answer comes out</h3>
          <p>One line from the closest post, with a link to read the rest.</p>
        </li>
      </ol>
    </>
  );
}

function AgentSteps() {
  return (
    <>
      <h2 className="title">
        Watch an agent <br />
        find the answer
      </h2>
      <ol className={`plain-list ${styles.steps}`}>
        <li>
          <h3>A question goes in</h3>
          <p>
            Type one. Your own AI agent can search the stack too, through
            WebMCP.
          </p>
        </li>
        <li>
          <h3>It falls through the layers</h3>
          <p>
            An AI agent looks for posts that fit, and they light up. When it
            opens one to read, that plate slides out.
          </p>
        </li>
        <li>
          <h3>An answer comes out</h3>
          <p>
            A few sentences from what it read, with links. When the agent is
            busy, you get the closest post instead.
          </p>
        </li>
      </ol>
    </>
  );
}
