/** Talks to the AI on the back end. Keep these types in step with backend/app/models.py. */

import { ApiError } from "./api";

export interface PostRef {
  slug: string;
  title: string;
}

export interface StepEvent {
  type: "step";
  tool: "search_posts" | "read_post" | "read_about_yug";
  detail: string;
  posts: PostRef[];
}

export type AgentEvent =
  | { type: "replay"; recorded_at: string }
  | StepEvent
  | { type: "answer"; text: string; posts: PostRef[] }
  | {
      type: "usage";
      steps: number;
      tokens: number;
      seconds: number;
      dollars: number;
    }
  | { type: "error"; reason: string };

export interface CallPlan {
  summary: string;
  agenda: string[];
  question: string;
  posts: PostRef[];
  answered_by: PostRef | null;
}

/** The booking page gets the notes in its address, which can't be very long. */
export const MAX_NOTES_LENGTH = 1200;
/** The longest problem the API accepts. A problem has to fit in the notes, for when the AI fails. */
export const MAX_PROBLEM_LENGTH = MAX_NOTES_LENGTH;

async function post(path: string, body: object, signal?: AbortSignal) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: signal ?? null,
  });
  if (!response.ok) throw new ApiError(response.status);
  return response;
}

/** Starts a run, and yields what the agent does as it happens: one JSON event on each line. */
export async function* askTheAgent(
  question: string,
  signal: AbortSignal,
): AsyncGenerator<AgentEvent> {
  const { body } = await post("/api/agent/ask", { question }, signal);
  if (!body) return;
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let unfinished = "";
  for (;;) {
    const { done, value } = await reader.read();
    const lines = (unfinished + (value ?? "")).split("\n");
    unfinished = done ? "" : (lines.pop() ?? "");
    for (const line of lines) if (line) yield JSON.parse(line) as AgentEvent;
    if (done) return;
  }
}

export const prepareCall = async (problem: string, signal?: AbortSignal) =>
  (await (
    await post("/api/agent/prepare", { problem }, signal)
  ).json()) as CallPlan;

/** The plan as plain text, for the visitor to change before booking. */
export const toNotes = ({ summary, agenda, question }: CallPlan) =>
  [
    summary,
    `Agenda:\n${agenda.map((point, i) => `${String(i + 1)}. ${point}`).join("\n")}`,
    question && `To think about first: ${question}`,
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, MAX_NOTES_LENGTH);

/** The booking page with the notes filled in. Cal.com reads them from the address. */
export function bookingWithNotes(bookingUrl: string, notes: string) {
  const url = new URL(bookingUrl);
  if (notes.trim())
    url.searchParams.set("notes", notes.trim().slice(0, MAX_NOTES_LENGTH));
  return url.href;
}
