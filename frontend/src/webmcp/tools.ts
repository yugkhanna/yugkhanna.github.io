import {
  MAX_PROBLEM_LENGTH,
  bookingWithNotes,
  prepareCall,
  toNotes,
} from "../lib/agent";
import { askTheStack, fetchPost, fetchPosts, fetchProfile } from "../lib/api";
import type { WebMcpTool } from "./types";

const PAGES = { home: "/", blog: "/blog", consulting: "/consulting" } as const;

const isPage = (value: unknown): value is keyof typeof PAGES =>
  typeof value === "string" && Object.hasOwn(PAGES, value);

const requireText = (value: unknown, name: string) => {
  if (typeof value !== "string" || value.trim() === "")
    throw new Error(`${name} is required`);
  return value.trim();
};

export interface Site {
  navigate: (path: string) => void;
  /** The path of the page that is open now. */
  getPath: () => string;
}

/** The tools that AI agents can call on this site. */
export function createTools({ navigate, getPath }: Site): WebMcpTool[] {
  return [
    {
      name: "ask_the_stack",
      description:
        "Find the blog posts that best match a question. Returns a one-line answer and slug for each match, best first. It compares words, so use the key words of the question.",
      inputSchema: {
        type: "object",
        properties: { question: { type: "string", maxLength: 200 } },
        required: ["question"],
      },
      annotations: { readOnlyHint: true },
      execute: async (input) => {
        const question = requireText(input.question, "question");
        const result = await askTheStack(question);
        // Shows the person the same answer, but never pulls them away from another page.
        if (getPath() === PAGES.home)
          navigate(`/?q=${encodeURIComponent(question)}`);
        return JSON.stringify(result);
      },
    },
    {
      name: "list_posts",
      description:
        "List every engineering blog post, newest first, with its slug, date, topic, tags and summary.",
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
      execute: async ({ slug }) =>
        JSON.stringify(await fetchPost(requireText(slug, "slug"))),
    },
    {
      name: "about_yug",
      description:
        "Get a short summary of Yug Khanna and what Yug has built, profile links, and the address for booking a 15 minute call.",
      inputSchema: { type: "object", properties: {} },
      annotations: { readOnlyHint: true },
      execute: async () => JSON.stringify(await fetchProfile()),
    },
    {
      name: "open_page",
      description:
        "Show one of the site's pages, or one blog post, to the person using the browser.",
      inputSchema: {
        type: "object",
        properties: {
          page: { type: "string", enum: Object.keys(PAGES) },
          slug: {
            type: "string",
            description: "Opens this post. Only used with the blog page.",
          },
        },
        required: ["page"],
      },
      execute: async ({ page, slug }) => {
        if (!isPage(page)) throw new Error("Unknown page");
        if (page === "blog" && slug !== undefined) {
          const post = await fetchPost(requireText(slug, "slug"));
          navigate(`/blog/${encodeURIComponent(post.slug)}`);
          return `Opened the post "${post.title}".`;
        }
        navigate(PAGES[page]);
        return `Opened the ${page} page.`;
      },
    },
  ];
}

/** Needs the AI, so it is only offered while that feature is on. */
export const prepareCallTool: WebMcpTool = {
  name: "prepare_call",
  description:
    "Turn a problem into notes for a 15 minute call with Yug: a summary, an agenda, a question to think about, and posts about it. Returns a booking address with the notes filled in, for the person to open. It books nothing. An AI model reads the problem, so ask the person first and leave out anything confidential.",
  inputSchema: {
    type: "object",
    properties: {
      problem: { type: "string", maxLength: MAX_PROBLEM_LENGTH },
    },
    required: ["problem"],
  },
  annotations: { readOnlyHint: true },
  execute: async ({ problem }) => {
    const [plan, { booking_url }] = await Promise.all([
      prepareCall(requireText(problem, "problem")),
      fetchProfile(),
    ]);
    return JSON.stringify({
      ...plan,
      booking_url: booking_url?.startsWith("http")
        ? bookingWithNotes(booking_url, toNotes(plan))
        : null,
    });
  },
};
