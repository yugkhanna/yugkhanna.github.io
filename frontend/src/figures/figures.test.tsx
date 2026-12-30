import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Prose } from "../components/Prose";
import type { WebMcpTool } from "../webmcp/types";
import { parseFigure } from "./Figure";
import { scorePosts } from "./FallingQuestion";
import { figures } from "./index";

const posts = import.meta.glob<string>("../../../backend/content/posts/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

afterEach(() => {
  delete document.modelContext;
});

const show = (name: string) =>
  render(<Prose>{`\`\`\`figure\n${name}\nA caption.\n\`\`\``}</Prose>);

describe("figures in Markdown", () => {
  it.each(Object.keys(figures))("shows %s with its caption", async (name) => {
    show(name);
    expect(screen.getByText("A caption.").tagName).toBe("FIGCAPTION");
    const figure = document.querySelector("figure");
    await waitFor(() => {
      expect(figure?.querySelector("canvas, svg, img, i")).toBeTruthy();
    });
  });

  it("shows an unknown figure as the text it is", () => {
    show("toString");
    expect(document.querySelector("figure")).toBeNull();
    expect(document.querySelector("pre")).toHaveTextContent("toString");
  });

  it("keeps a visual as the reader left it when the page renders again", async () => {
    const text = "```figure\none-frame\nA caption.\n```";
    const view = render(<Prose>{text}</Prose>);
    await userEvent.click(await screen.findByRole("button", { name: "Next" }));
    view.rerender(<Prose>{text}</Prose>);
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("keeps the caption when a visual fails", async () => {
    vi.spyOn(console, "error").mockReturnValue(undefined);
    figures.broken = () => {
      throw new Error("broken");
    };
    show("broken");
    delete figures.broken;
    expect(await screen.findByText(/could not load/)).toBeInTheDocument();
    expect(screen.getByText("A caption.")).toBeInTheDocument();
  });

  it("only uses figures that exist, each with a caption", () => {
    for (const [file, text] of Object.entries(posts))
      for (const [, source = ""] of text.matchAll(/^```figure\n(.*?)^```/gms))
        expect(parseFigure(source)?.caption, file).toBeTruthy();
  });
});

describe("the falling question", () => {
  it("shares a question out between the posts it matches", () => {
    const [agents, caching, attention] = scorePosts("Slow to REMEMBER caches");
    expect(agents?.share).toBe(0);
    expect(caching?.words).toEqual(["cache", "slow", "remember"]);
    expect(caching?.share).toBeGreaterThan(attention?.share ?? 1);
  });

  it("says when nothing matches", async () => {
    show("falling-question");
    await userEvent.type(await screen.findByRole("textbox"), "bread{Enter}");
    expect(
      screen.getByText("Nothing in this stack about that."),
    ).toBeInTheDocument();
  });
});

describe("the growing stack", () => {
  it("adds a post, or a quiet month", async () => {
    show("layers-in-time");
    const thread = await screen.findByRole("list");
    const newest = () => within(thread).getAllByRole("listitem")[0];
    await userEvent.click(screen.getByRole("button", { name: "Write a post" }));
    expect(newest()).toHaveTextContent("A post on testing, April");
    await userEvent.click(
      screen.getByRole("button", { name: "Let a month pass" }),
    );
    expect(newest()).toHaveTextContent("May, quiet");
  });
});

describe("the experiment", () => {
  it("says when the browser has no WebGL", async () => {
    show("break-the-blog");
    await userEvent.click(
      await screen.findByRole("button", { name: "Try to break it" }),
    );
    expect(await screen.findByText(/has no WebGL/)).toBeInTheDocument();
  });

  it("turns down an agent's impossible numbers", async () => {
    const registerTool = vi.fn((tool: WebMcpTool) => {
      void tool;
      return Promise.resolve();
    });
    document.modelContext = { registerTool };
    show("break-the-blog");
    await waitFor(() => {
      expect(registerTool).toHaveBeenCalled();
    });
    const tool = registerTool.mock.calls[0]?.[0];
    await expect(
      tool?.execute({ plates: 33, method: "shared" }),
    ).rejects.toThrow("from 1 to 32");
    await expect(
      tool?.execute({ plates: 3, method: "constructor" }),
    ).rejects.toThrow("method must be");
  });
});
