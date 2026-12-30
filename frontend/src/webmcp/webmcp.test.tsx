import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { post, renderAt, stubApi } from "../test/helpers";
import type { ModelContext, WebMcpTool } from "./types";

afterEach(() => {
  delete document.modelContext;
});

async function renderWithWebMcp() {
  const tools = new Map<string, WebMcpTool>();
  const registerTool = vi.fn<ModelContext["registerTool"]>(
    (tool, { signal }) => {
      tools.set(tool.name, tool);
      signal.addEventListener("abort", () => tools.delete(tool.name));
      return Promise.resolve();
    },
  );
  document.modelContext = { registerTool };
  const view = renderAt("/");
  await waitFor(() => {
    expect([...tools.keys()]).toEqual(["list_posts", "read_post", "open_page"]);
  });
  const call = (name: string, input: Record<string, unknown> = {}) => {
    const tool = tools.get(name);
    if (!tool) throw new Error(`${name} is not registered`);
    return tool.execute(input);
  };
  return { tools, call, view };
}

describe("WebMCP tools", () => {
  it("lets an agent list and read posts", async () => {
    stubApi({ "/api/posts": [post], "/api/posts/a-post": post });
    const { call } = await renderWithWebMcp();
    expect(JSON.parse(await call("list_posts"))).toEqual([post]);
    expect(JSON.parse(await call("read_post", { slug: "a-post" }))).toEqual(
      post,
    );
  });

  it("lets an agent open a known page only", async () => {
    const { call } = await renderWithWebMcp();
    await act(() => call("open_page", { page: "work" }));
    expect(screen.getByRole("heading", { name: "Work" })).toBeInTheDocument();
    await expect(call("open_page", { page: "toString" })).rejects.toThrow(
      "Unknown page",
    );
  });

  it("removes the tools when the app unmounts", async () => {
    const { tools, view } = await renderWithWebMcp();
    view.unmount();
    expect(tools.size).toBe(0);
  });
});
