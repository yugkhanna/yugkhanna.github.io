import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import { App } from "../App";
import type { AgentEvent } from "../lib/agent";
import type { AskResult, Post, Profile } from "../lib/api";

export const olderPost: Post = {
  slug: "older-post",
  title: "An older post",
  summary: "About something else",
  answer: "The older answer.",
  published_at: "2025-10-02",
  topic: "software",
  program: "cache",
  tags: [],
  suggestion: { label: "Caching", question: "How does caching work?" },
  reading_minutes: 2,
  body_markdown: "The older body",
  older: null,
};

export const post: Post = {
  slug: "a-post",
  title: "A post",
  summary: "About something",
  answer: "The answer.",
  published_at: "2026-01-02",
  topic: "agents",
  program: "agents",
  tags: [],
  suggestion: { label: "Agents", question: "How do agents work?" },
  reading_minutes: 1,
  body_markdown: "The body",
  older: olderPost,
};

export const profile: Profile = {
  name: "Test Person",
  about: ["The introduction", "A highlight"],
  booking_url: "https://example.com/book",
  links: [{ label: "GitHub", url: "https://example.com/github" }],
};

export const answerTo = (question: string): AskResult => ({
  question,
  matches: [
    { slug: "a-post", title: "A post", answer: "The answer.", share: 0.9 },
    {
      slug: "older-post",
      title: "An older post",
      answer: "The older answer.",
      share: 0.1,
    },
  ],
});

/** A site with two posts, which answers one suggested question. */
export const site = {
  "/api/profile": profile,
  "/api/posts": [post, olderPost],
  "/api/posts/a-post": post,
  "/api/posts/older-post": olderPost,
  "/api/ask?q=How%20do%20agents%20work%3F": answerTo("How do agents work?"),
};

/** An agent's run, as the API sends it. */
export const agentRun = (...events: AgentEvent[]) =>
  new Response(events.map((event) => `${JSON.stringify(event)}\n`).join(""));

/** Answers each path with the given JSON or response, and anything else with a 404. */
export function stubApi(routes: Record<string, unknown>) {
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string) => {
      const answer = routes[path];
      if (answer instanceof Response) return Promise.resolve(answer.clone());
      return Promise.resolve(
        path in routes
          ? Response.json(answer)
          : new Response(null, { status: 404 }),
      );
    }),
  );
}

export const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
