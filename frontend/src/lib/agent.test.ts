import { describe, expect, it, vi } from "vitest";
import {
  type AgentEvent,
  MAX_NOTES_LENGTH,
  askTheAgent,
  bookingWithNotes,
  toNotes,
} from "./agent";

const answer: AgentEvent = { type: "answer", text: "Café ☕", posts: [] };
const usage: AgentEvent = {
  type: "usage",
  steps: 1,
  tokens: 2,
  seconds: 3,
  dollars: 4,
};

describe("agent", () => {
  it.each([1, 7, 1000])(
    "reads events that arrive in pieces of %i bytes",
    async (size) => {
      const bytes = new TextEncoder().encode(
        `${JSON.stringify(answer)}\n${JSON.stringify(usage)}`,
      );
      const body = new ReadableStream({
        start(controller) {
          for (let i = 0; i < bytes.length; i += size)
            controller.enqueue(bytes.slice(i, i + size));
          controller.close();
        },
      });
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body)));
      const events = [];
      for await (const event of askTheAgent("?", new AbortController().signal))
        events.push(event);
      expect(events).toEqual([answer, usage]);
    },
  );

  it("puts notes in the booking address and keeps them short", () => {
    expect(bookingWithNotes("https://example.com/book?a=1", "a & b\nc")).toBe(
      "https://example.com/book?a=1&notes=a+%26+b%0Ac",
    );
    expect(bookingWithNotes("https://example.com/book", "  ")).toBe(
      "https://example.com/book",
    );
    const plan = { agenda: ["x"], question: "?", posts: [], answered_by: null };
    expect(toNotes({ ...plan, summary: "y".repeat(5000) })).toHaveLength(
      MAX_NOTES_LENGTH,
    );
  });
});
