/** Typed client for the backend. Keep these types in step with backend/app/models.py. */

export type Topic = "agents" | "models" | "software";

export type ProgramName =
  | "agents"
  | "ask"
  | "attention"
  | "cache"
  | "call"
  | "curve"
  | "eval"
  | "lamps"
  | "life"
  | "python"
  | "reach"
  | "rush"
  | "small"
  | "sort"
  | "test"
  | "waves";

export interface PostSummary {
  slug: string;
  title: string;
  summary: string;
  answer: string;
  published_at: string;
  topic: Topic;
  program: ProgramName;
  tags: string[];
  suggestion: { label: string; question: string } | null;
  reading_minutes: number;
}

export interface Post extends PostSummary {
  body_markdown: string;
  older: PostSummary | null;
}

export interface Match {
  slug: string;
  title: string;
  answer: string;
  share: number;
}

export interface AskResult {
  question: string;
  matches: Match[];
}

export interface Profile {
  name: string;
  /** One paragraph per item. */
  about: string[];
  booking_url: string | null;
  links: { label: string; url: string }[];
}

/** Which unfinished features this deployment shows. */
export interface Features {
  agent: boolean;
  call_prep: boolean;
  /** Whether the site can send messages itself. If not, visitors use their own email app. */
  messages: boolean;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`The API answered with status ${String(status)}`);
    this.status = status;
  }
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal: signal ?? null });
  if (!response.ok) throw new ApiError(response.status);
  return (await response.json()) as T;
}

export async function post(path: string, body: object, signal?: AbortSignal) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: signal ?? null,
  });
  if (!response.ok) throw new ApiError(response.status);
  return response;
}

export const fetchPosts = (signal?: AbortSignal) =>
  get<PostSummary[]>("/api/posts", signal);

export const fetchPost = (slug: string, signal?: AbortSignal) =>
  get<Post>(`/api/posts/${encodeURIComponent(slug)}`, signal);

export const fetchProfile = (signal?: AbortSignal) =>
  get<Profile>("/api/profile", signal);

export const fetchFeatures = (signal?: AbortSignal) =>
  get<Features>("/api/features", signal);

/** The longest question the API accepts. */
export const MAX_QUESTION_LENGTH = 200;

/** The one way to ask the stack, for the form on the home page and for AI agents. */
export const askTheStack = (question: string, signal?: AbortSignal) =>
  get<AskResult>(`/api/ask?q=${encodeURIComponent(question)}`, signal);

/** The address behind the profile's Email link. */
export const emailOf = ({ links }: Profile) =>
  links
    .find(({ url }) => url.startsWith("mailto:"))
    ?.url.slice("mailto:".length) ?? null;
