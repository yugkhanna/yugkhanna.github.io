import { fetchPost, fetchPosts } from "../lib/api";
import type { WebMcpTool } from "./types";

const PAGES = { home: "/", work: "/work", blog: "/blog" } as const;

const isPage = (value: unknown): value is keyof typeof PAGES =>
  typeof value === "string" && Object.hasOwn(PAGES, value);

/** The tools that AI agents can call on this site. */
export function createTools(navigate: (path: string) => void): WebMcpTool[] {
  return [
    {
      name: "list_posts",
      description:
        "List every engineering blog post, newest first, with its slug, date, tags and summary.",
      inputSchema: { type: "object", properties: {} },
      annotations: { readOnlyHint: true },
      execute: async () => JSON.stringify(await fetchPosts()),
    },
    {
      name: "read_post",
      description: "Get the full Markdown text of one blog post.",
      inputSchema: {
        type: "object",
        properties: {
          slug: { type: "string", description: "A slug from list_posts." },
        },
        required: ["slug"],
      },
      annotations: { readOnlyHint: true },
      execute: async ({ slug }) => {
        if (typeof slug !== "string" || slug === "")
          throw new Error("slug is required");
        return JSON.stringify(await fetchPost(slug));
      },
    },
    {
      name: "open_page",
      description:
        "Show one of the site's pages to the person using the browser.",
      inputSchema: {
        type: "object",
        properties: { page: { type: "string", enum: Object.keys(PAGES) } },
        required: ["page"],
      },
      execute: ({ page }) => {
        if (!isPage(page)) return Promise.reject(new Error("Unknown page"));
        navigate(PAGES[page]);
        return Promise.resolve(`Opened the ${page} page.`);
      },
    },
  ];
}
