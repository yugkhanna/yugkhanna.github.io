import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Prose } from "../components/Prose";
import type { WebMcpTool } from "../webmcp/types";
import { parseFigure } from "./Figure";
import { scorePosts } from "./FallingQuestion";
import { figures } from "./index";
import { servers, totals } from "./reach";
import { playRush } from "./rush/RunATeam";
import { type Rule, simulate } from "./rush/simulate";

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
      expect(
        figure?.querySelector(
          "canvas, svg, img, i, input, button, table, strong",
        ),
      ).toBeTruthy();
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

describe("the update recordings", () => {
  // Strangers chose these names, and the agent tool hands them to visitors' agents.
  it("holds names and paths only, never sentences", () => {
    for (const { releases } of servers)
      for (const { powers, update } of releases) {
        for (const tool of [
          ...(update?.added ?? []),
          ...(update?.removed ?? []),
          ...(update?.reworded ?? []),
        ])
          expect(tool).toMatch(/^[\w.-]{1,64}$/);
        for (const power of powers)
          expect(power).toMatch(
            /^((host|read|write|run) [\w./~*@+-]{1,100}|run a browser|run its own (command|code\/[\w./~*@+-]{1,100})|write its own code|(read|write) \/proc of other programs)$/,
          );
      }
  });

  it("lights only the updates that reached for something new", async () => {
    show("quiet-alarm");
    const quiet = await screen.findByText(/^\d+ of \d+ updates$/);
    const fresh = servers.flatMap(({ releases }) =>
      releases.filter(({ update }) => update && update.fresh.length > 0),
    );
    expect(quiet).toHaveTextContent(
      `${String(fresh.length)} of ${String(totals.updates)} updates`,
    );
    expect(fresh).toHaveLength(totals.powers);
    await userEvent.click(
      screen.getByRole("button", { name: "Did any file change?" }),
    );
    expect(quiet).toHaveTextContent(
      `${String(totals.files)} of ${String(totals.updates)} updates`,
    );
  });

  it("lets an agent look up an update, and shows it to the reader", async () => {
    const registerTool = vi.fn((tool: WebMcpTool) => {
      void tool;
      return Promise.resolve();
    });
    document.modelContext = { registerTool };
    show("open-the-box");
    await waitFor(() => {
      expect(registerTool).toHaveBeenCalled();
    });
    Element.prototype.scrollIntoView = vi.fn();
    const tool = registerTool.mock.calls[0]?.[0];
    const server = "@upstash/context7-mcp";
    const list = JSON.parse((await tool?.execute({ server })) ?? "") as {
      versions: string[];
    };
    expect(list.versions).toContain("4.9.16");
    const answer = JSON.parse(
      (await tool?.execute({ server, version: "4.9.16" })) ?? "",
    ) as object;
    expect(answer).toMatchObject({
      new_powers: ["read ~/.config/context7"],
      tools_added: [],
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Look in ~/.config/context7 (new)",
    );
    await expect(tool?.execute({ server: "toString" })).rejects.toThrow(
      "server must be",
    );
    await expect(tool?.execute({ server, version: "0" })).rejects.toThrow(
      "version must be one of",
    );
  });

  it("scores a reviewer who lets everything in", async () => {
    show("play-the-reviewer");
    for (let round = 0; round < 7; round++)
      await userEvent.click(
        await screen.findByRole("button", { name: "Let it in" }),
      );
    expect(screen.getByRole("status")).toHaveTextContent(
      "You let 3 of the 3 new reaches through, and stopped 0 updates for nothing.",
    );
  });

  it("shows what our lock missed", async () => {
    show("who-stopped-what");
    const words = await screen.findByRole("row", {
      name: /Only the description/,
    });
    expect(words).toHaveTextContent("Gets through");
  });
});

describe("the rush", () => {
  it("runs the same way every time", () => {
    const rush = () => simulate({ rule: "pay", teams: ["fake"], seed: 7 });
    expect(rush()).toEqual(rush());
  });

  it("only recovers with a line at the entrance", () => {
    const last = (rule: Rule) => simulate({ rule }).minutes.at(-1)?.seconds;
    expect(last("none")).toBeGreaterThan(100);
    expect(last("line")).toBeLessThan(5);
  });

  it("makes keeping places pay under a plain line, and cost under the meter", () => {
    const line = playRush("line", "fake");
    expect(line.you).toBeLessThan(line.fair / 2);
    const pay = playRush("pay", "fake");
    expect(pay.you).toBeGreaterThan(pay.fair);
  });

  it("turns down an agent's made-up rules", async () => {
    const registerTool = vi.fn((tool: WebMcpTool) => {
      void tool;
      return Promise.resolve();
    });
    document.modelContext = { registerTool };
    show("run-a-team");
    await waitFor(() => {
      expect(registerTool).toHaveBeenCalled();
    });
    const tool = registerTool.mock.calls[0]?.[0];
    await expect(
      tool?.execute({ rule: "toString", strategy: "keep" }),
    ).rejects.toThrow("rule must be");
    await expect(
      tool?.execute({ rule: "line", strategy: "steal" }),
    ).rejects.toThrow("strategy must be");
  });
});
