import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  answerTo,
  olderPost,
  post,
  profile,
  renderAt,
  site,
  stubApi,
} from "../test/helpers";
import type { ModelContext, WebMcpTool } from "./types";

afterEach(() => {
  delete document.modelContext;
});

async function renderWithWebMcp(path = "/") {
  const tools = new Map<string, WebMcpTool>();
  const registerTool = vi.fn<ModelContext["registerTool"]>(
    (tool, { signal }) => {
      tools.set(tool.name, tool);
      signal.addEventListener("abort", () => tools.delete(tool.name));
      return Promise.resolve();
    },
  );
  document.modelContext = { registerTool };
  const view = renderAt(path);
  await waitFor(() => {
    expect([...tools.keys()]).toEqual([
      "ask_the_stack",
      "list_posts",
      "read_post",
      "about_yug",
      "open_page",
    ]);
  });
  const call = (name: string, input: Record<string, unknown> = {}) => {
    const tool = tools.get(name);
    if (!tool) throw new Error(`${name} is not registered`);
    return tool.execute(input);
  };
  return { tools, call, view };
}

describe("WebMCP tools", () => {
  it("lets an agent list and read posts, and learn about Yug", async () => {
    stubApi(site);
    const { call } = await renderWithWebMcp();
    expect(JSON.parse(await call("list_posts"))).toEqual([post, olderPost]);
    expect(JSON.parse(await call("read_post", { slug: "a-post" }))).toEqual(
      post,
    );
    expect(JSON.parse(await call("about_yug"))).toEqual(profile);
    await expect(call("read_post")).rejects.toThrow("slug is required");
  });

  it("shows the person what an agent asked on the home page", async () => {
    const answer = answerTo("caching");
    answer.matches.reverse();
    stubApi({ ...site, "/api/ask?q=caching": answer });
    const { call } = await renderWithWebMcp();
    const reply = await act(() =>
      call("ask_the_stack", { question: " caching " }),
    );
    expect(JSON.parse(reply)).toEqual(answer);
    expect(await screen.findByText("The older answer.")).toBeInTheDocument();
  });

  it("answers an agent without leaving another page", async () => {
    stubApi(site);
    const { call } = await renderWithWebMcp("/blog");
    await act(() => call("ask_the_stack", { question: "How do agents work?" }));
    expect(
      await screen.findByRole("heading", { name: "Blog", level: 1 }),
    ).toBeInTheDocument();
  });

  it("drafts notes for a call without booking it", async () => {
    stubApi({
      ...site,
      "/api/features": { agent: false, call_prep: true, messages: false },
      "/api/agent/prepare": {
        summary: "It loops.",
        agenda: ["Why"],
        question: "",
        posts: [],
        answered_by: null,
      },
    });
    const { call, tools } = await renderWithWebMcp();
    await waitFor(() => {
      expect(tools.has("prepare_call")).toBe(true);
    });
    const reply = await call("prepare_call", { problem: "My agent loops" });
    expect(JSON.parse(reply)).toMatchObject({
      summary: "It loops.",
      booking_url:
        "https://example.com/book?notes=It+loops.%0A%0AAgenda%3A%0A1.+Why",
    });
    await expect(call("prepare_call", { problem: " " })).rejects.toThrow(
      "problem is required",
    );
  });

  it("lets an agent open known pages and posts only", async () => {
    stubApi(site);
    const { call } = await renderWithWebMcp();
    await act(() => call("open_page", { page: "blog" }));
    expect(
      await screen.findByRole("heading", { name: "Blog", level: 1 }),
    ).toBeInTheDocument();
    await act(() => call("open_page", { page: "blog", slug: "a-post" }));
    expect(await screen.findByText("The body")).toBeInTheDocument();
    await act(() => call("open_page", { page: "consulting" }));
    expect(
      await screen.findByRole("heading", { name: "Engineering consulting" }),
    ).toBeInTheDocument();
    await expect(call("open_page", { page: "toString" })).rejects.toThrow(
      "Unknown page",
    );
    await expect(
      call("open_page", { page: "blog", slug: "missing" }),
    ).rejects.toThrow("404");
  });

  it("removes the tools when the app unmounts", async () => {
    stubApi(site);
    const { tools, view } = await renderWithWebMcp();
    view.unmount();
    expect(tools.size).toBe(0);
  });
});
