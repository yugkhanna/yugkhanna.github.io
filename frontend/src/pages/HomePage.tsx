import { useCallback, useMemo } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router";
import { Answer } from "../components/Answer";
import { AskForm } from "../components/AskForm";
import { BookButton, BookCall } from "../components/BookCall";
import type { ProfileState } from "../components/Layout";
import { type ProgramName, askTheStack, fetchPosts } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { Stack } from "../stack/Stack";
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

export function HomePage() {
  const profileState = useOutletContext<ProfileState>();
  const profile =
    profileState.status === "ready" ? profileState.data : undefined;
  const [params, setParams] = useSearchParams();
  const postsState = useFetch(fetchPosts);
  const posts = postsState.status === "ready" ? postsState.data : undefined;

  const suggestions = (posts ?? [])
    .flatMap(({ suggestion }) => suggestion ?? [])
    .slice(0, SUGGESTIONS);
  // The question lives in the address, so an answer can be shared and agents can set it.
  const question = params.get("q") ?? suggestions[0]?.question ?? "";
  const load = useCallback(
    (signal: AbortSignal) =>
      question ? askTheStack(question, signal) : Promise.resolve(null),
    [question],
  );
  const answer = useFetch(load);

  const layers = useMemo(() => {
    if (postsState.status === "loading") return noLayers;
    return posts?.length ? toLayers(posts) : allPrograms;
  }, [postsState.status, posts]);
  const aim = useMemo((): Aim | undefined => {
    if (postsState.status === "loading") return undefined;
    if (!posts?.length) return allLit;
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
  }, [answer, postsState.status, posts]);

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
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          {profile?.booking_url && <BookButton url={profile.booking_url} />}
        </div>
        <Stack layers={layers} aim={aim} className={styles.stack} />
        {posts && posts.length > 0 && (
          <div className={styles.ask}>
            <AskForm
              question={question}
              suggestions={suggestions}
              onAsk={(asked) => {
                void setParams({ q: asked }, { preventScrollReset: true });
              }}
            />
            <Answer state={answer} />
          </div>
        )}
      </div>
      {posts && posts.length > 0 && <HowItWorks />}
      {profile?.booking_url && <BookCall url={profile.booking_url} />}
    </>
  );
}

function HowItWorks() {
  return (
    <section className={`wrap ${styles.how}`}>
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
      <Link to="/blog" className={styles.more}>
        Take the stack apart
      </Link>
    </section>
  );
}
