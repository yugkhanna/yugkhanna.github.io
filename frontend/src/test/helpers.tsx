import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import { App } from "../App";
import type { Post } from "../lib/api";

export const post: Post = {
  slug: "a-post",
  title: "A post",
  summary: "About something",
  published_at: "2026-01-02",
  tags: [],
  reading_minutes: 1,
  body_markdown: "The body",
};

/** Answers each path with the given JSON, and anything else with a 404. */
export function stubApi(routes: Record<string, unknown>) {
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string) =>
      Promise.resolve(
        path in routes
          ? Response.json(routes[path])
          : new Response(null, { status: 404 }),
      ),
    ),
  );
}

export const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
