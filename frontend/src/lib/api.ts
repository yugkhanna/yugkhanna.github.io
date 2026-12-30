/** Typed client for the backend. Keep these types in step with backend/app/models.py. */

export interface PostSummary {
  slug: string;
  title: string;
  summary: string;
  published_at: string;
  tags: string[];
  reading_minutes: number;
}

export interface Post extends PostSummary {
  body_markdown: string;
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

export const fetchPosts = (signal?: AbortSignal) =>
  get<PostSummary[]>("/api/posts", signal);

export const fetchPost = (slug: string, signal?: AbortSignal) =>
  get<Post>(`/api/posts/${encodeURIComponent(slug)}`, signal);
