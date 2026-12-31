import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AgentEvent, CallPlan } from "./lib/agent";
import { aimOfRun, latestMove } from "./stack/aimOfRun";
import {
  agentRun,
  answerTo,
  olderPost,
  post,
  renderAt,
  site as siteWithoutFeatures,
  stubApi,
} from "./test/helpers";

const site = {
  ...siteWithoutFeatures,
  "/api/features": { agent: true, call_prep: true, messages: false },
};
const ref = { slug: "a-post", title: "A post" };
const search: AgentEvent = {
  type: "step",
  tool: "search_posts",
  detail: "agents",
  posts: [ref],
};
const read: AgentEvent = {
  type: "step",
  tool: "read_post",
  detail: "A post",
  posts: [ref],
};
const answer: AgentEvent = {
  type: "answer",
  text: "The agent’s answer.",
  posts: [ref],
};
const usage: AgentEvent = {
  type: "usage",
  steps: 2,
  tokens: 4210,
  seconds: 1,
  dollars: 0.00051,
};
const typed = { ...site, "/api/ask?q=typed": answerTo("typed") };

const agentCalls = () =>
  vi.mocked(fetch).mock.calls.filter(([path]) => path === "/api/agent/ask");

const ask = async () => {
  await screen.findByRole("button", { name: /Watch an AI agent/ });
  await userEvent.type(
    await screen.findByLabelText("Ask the stack"),
    "typed{Enter}",
  );
};

describe("feature flags", () => {
  it("keep both features off the page until they are set", async () => {
    stubApi({
      ...typed,
      "/api/features": { agent: false, call_prep: false, messages: false },
    });
    renderAt("/");
    await userEvent.type(
      await screen.findByLabelText("Ask the stack"),
      "typed{Enter}",
    );
    expect(await screen.findByText("The answer.")).toBeInTheDocument();
    expect(agentCalls()).toHaveLength(0);
    expect(screen.queryByText(/AI agent answer this/)).not.toBeInTheDocument();
    expect(screen.queryByText("Prepare for our call")).not.toBeInTheDocument();
  });
});

describe("the agent on the home page", () => {
  it("shows its steps, its answer and what they cost", async () => {
    stubApi({
      ...typed,
      "/api/agent/ask": agentRun(search, read, answer, usage),
    });
    renderAt("/");
    await ask();
    expect(await screen.findByText("The agent’s answer.")).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: "Agent’s steps" }),
    ).toHaveTextContent("Searched for “agents” and found 1 postRead “A post”");
    expect(
      await screen.findByText(/2 steps, 4,210 tokens, 1 second and \$0.0005/),
    ).toBeInTheDocument();
    expect(screen.queryByText("The answer.")).not.toBeInTheDocument();
  });

  it("never runs until a visitor asks it to", async () => {
    stubApi({ ...typed, "/api/agent/ask": agentRun(answer, usage) });
    renderAt("/?q=typed");
    expect(await screen.findByText("The answer.")).toBeInTheDocument();
    expect(agentCalls()).toHaveLength(0);
    await userEvent.click(
      screen.getByRole("button", { name: "Watch an AI agent answer this" }),
    );
    expect(await screen.findByText("The agent’s answer.")).toBeInTheDocument();
    expect(agentCalls()).toHaveLength(1);
  });

  it.each([
    [
      "a limit",
      agentRun(search, { type: "error", reason: "limit" }),
      /all it can/,
    ],
    ["a busy visitor", new Response(null, { status: 429 }), /all it can/],
    ["an outage", new Response(null, { status: 500 }), /isn’t available/],
    ["a broken connection", agentRun(search), /isn’t available/],
    [
      "a refusal",
      agentRun({ type: "error", reason: "declined" }),
      /won’t answer/,
    ],
  ])("falls back to the word search after %s", async (_, run, note) => {
    stubApi({ ...typed, "/api/agent/ask": run });
    renderAt("/");
    await ask();
    expect(await screen.findByText(note)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try the agent again" }),
    ).toBeInTheDocument();
    expect(screen.getByText("The answer.")).toBeInTheDocument();
  });

  it("keeps an answer when the connection drops right after it", async () => {
    let send: ReadableStreamDefaultController<Uint8Array> | undefined;
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        send = controller;
      },
    });
    const response = new Response(body);
    response.clone = () => response;
    stubApi({ ...typed, "/api/agent/ask": response });
    renderAt("/");
    await ask();
    send?.enqueue(new TextEncoder().encode(`${JSON.stringify(answer)}\n`));
    expect(await screen.findByText("The agent’s answer.")).toBeInTheDocument();
    await act(async () => {
      send?.error(new Error("offline"));
      await Promise.resolve();
    });
    expect(screen.queryByText(/isn’t available/)).not.toBeInTheDocument();
  });

  it("plays a saved run step by step, and says that it is one", async () => {
    stubApi({
      ...typed,
      "/api/agent/ask": agentRun(
        { type: "replay", recorded_at: "2026-12-30" },
        search,
        answer,
      ),
    });
    renderAt("/?q=typed");
    const button = await screen.findByRole("button", { name: /Watch an AI/ });
    vi.useFakeTimers();
    button.click();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(
      screen.getByText(/A replay of a real run from 30 Dec 2026/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Searched for/)).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(screen.getByText(/Searched for/)).toBeInTheDocument();
    expect(screen.queryByText("The agent’s answer.")).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(1100));
    expect(screen.getByText("The agent’s answer.")).toBeInTheDocument();
  });

  it("moves the stack along with the agent", () => {
    const posts = [olderPost, post];
    const aimAfter = (...events: AgentEvent[]) =>
      aimOfRun(latestMove(events), posts);
    expect(aimAfter()).toEqual({ focus: 0, weights: [1, 1], isClosed: true });
    expect(aimAfter(search)).toEqual({
      focus: 1,
      weights: [0, 1],
      isClosed: true,
    });
    expect(aimAfter(search, read)?.isClosed).toBe(false);
    expect(aimAfter(read, answer, usage)?.isClosed).toBe(false);
    expect(aimAfter({ ...search, posts: [] })).toBeNull();
    expect(aimAfter({ ...search, posts: [ref, olderPost] })?.focus).toBe(1);
  });
});

describe("preparing for a call", () => {
  const plan: CallPlan = {
    summary: "My agent loops.",
    agenda: ["Where it loops", "What we tried", "What to log"],
    question: "When did it start?",
    posts: [],
    answered_by: ref,
  };

  const describeProblem = async () => {
    await userEvent.click(
      await screen.findByRole("button", { name: "Prepare for our call" }),
    );
    await userEvent.type(
      screen.getByLabelText("What are you stuck on?"),
      "It loops",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Draft an agenda" }),
    );
  };

  const notesInLink = () =>
    new URL(
      screen
        .getByRole("link", { name: "Continue to booking" })
        .getAttribute("href") ?? "",
    ).searchParams.get("notes");

  it("drafts notes that the visitor can change before booking", async () => {
    stubApi({ ...site, "/api/agent/prepare": plan });
    renderAt("/");
    await describeProblem();
    const notes = await screen.findByLabelText("Notes for the call");
    expect(notes).toHaveFocus();
    expect(notes).toHaveValue(
      "My agent loops.\n\nAgenda:\n1. Where it loops\n2. What we tried\n3. What to log\n\nTo think about first: When did it start?",
    );
    expect(
      screen.getByText(/This post might already answer it/),
    ).toBeInTheDocument();
    await userEvent.clear(notes);
    await userEvent.type(notes, "My own words");
    expect(notesInLink()).toBe("My own words");
  });

  it("keeps edited notes when a second draft fails", async () => {
    const routes: Record<string, unknown> = {
      ...site,
      "/api/agent/prepare": plan,
    };
    stubApi(routes);
    renderAt("/");
    await describeProblem();
    const notes = await screen.findByLabelText("Notes for the call");
    await userEvent.type(notes, " Edited.");
    delete routes["/api/agent/prepare"];
    await userEvent.click(
      screen.getByRole("button", { name: "Draft again and replace the notes" }),
    );
    expect(
      await screen.findByText(/The AI isn’t available/),
    ).toBeInTheDocument();
    expect(notesInLink()).toMatch(/^My agent loops[^]* Edited\.$/);
  });

  it("keeps the visitor's words when the AI is not available", async () => {
    stubApi(site);
    renderAt("/");
    await describeProblem();
    expect(
      await screen.findByText(/The AI isn’t available right now/),
    ).toBeInTheDocument();
    expect(notesInLink()).toBe("It loops");
    await userEvent.type(
      screen.getByLabelText("What are you stuck on?"),
      " at night",
    );
    await userEvent.click(screen.getByRole("button", { name: /Draft again/ }));
    expect(
      await screen.findByRole("link", { name: "Continue to booking" }),
    ).toBeInTheDocument();
    expect(notesInLink()).toBe("It loops at night");
  });
});
