import { useEffect, useState } from "react";

type Loader<T> = (signal: AbortSignal) => Promise<T>;

type Result<T> =
  { status: "ready"; data: T } | { status: "error"; error: unknown };

export type FetchState<T> = { status: "loading" } | Result<T>;

/** Runs `load` on mount and whenever it changes. Pass a stable function. */
export function useFetch<T>(load: Loader<T>): FetchState<T> {
  const [settled, setSettled] = useState<{
    load: Loader<T>;
    result: Result<T>;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    const settle = (result: Result<T>) => {
      if (!controller.signal.aborted) setSettled({ load, result });
    };
    load(controller.signal).then(
      (data) => {
        settle({ status: "ready", data });
      },
      (error: unknown) => {
        settle({ status: "error", error });
      },
    );
    return () => {
      controller.abort();
    };
  }, [load]);

  // A result from a previous loader is stale, so report loading instead.
  return settled?.load === load ? settled.result : { status: "loading" };
}
