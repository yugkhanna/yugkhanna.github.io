import type { AgentEvent } from "../lib/agent";
import type { Aim } from "./views";

type Move = Extract<AgentEvent, { type: "step" | "answer" }>;

/** The newest event that changes the stack. */
export const latestMove = (events: AgentEvent[]) =>
  events.findLast(
    (event): event is Move => event.type === "step" || event.type === "answer",
  );

/**
 * Shows what the agent is doing on the stack. While it looks, every post glows. What it finds
 * lights up, what it opens slides out, and the posts it answered from stay bright.
 */
export function aimOfRun(
  move: Move | undefined,
  posts: { slug: string }[],
): Aim {
  if (!move) return { focus: 0, weights: posts.map(() => 1), isClosed: true };
  const slugs = new Set(move.posts.map(({ slug }) => slug));
  // The best match comes first.
  const focus = posts.findIndex(({ slug }) => slug === move.posts[0]?.slug);
  if (focus === -1) return null;
  return {
    focus,
    weights: posts.map(({ slug }) => (slugs.has(slug) ? 1 : 0)),
    isClosed: move.type === "step" && move.tool === "search_posts",
  };
}
