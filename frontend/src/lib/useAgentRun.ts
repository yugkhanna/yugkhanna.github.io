import { useCallback, useEffect, useRef, useState } from "react";
import { type AgentEvent, askTheAgent } from "./agent";
import { ApiError } from "./api";

export interface AgentRun {
  question: string;
  events: AgentEvent[];
  /** Whether more events are coming. */
  isRunning: boolean;
}

/** A saved run arrives all at once, so its steps are spaced out for people to follow. */
const REPLAY_PACE = 1100;

const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Runs the agent when asked to, one question at a time. It never starts by itself. */
export function useAgentRun() {
  const [run, setRun] = useState<AgentRun | null>(null);
  const controller = useRef<AbortController>(null);

  useEffect(
    () => () => {
      controller.current?.abort();
    },
    [],
  );

  const start = useCallback((question: string) => {
    controller.current?.abort();
    const current = new AbortController();
    const { signal } = current;
    controller.current = current;
    let events: AgentEvent[] = [];
    const show = (isRunning: boolean) => {
      if (!signal.aborted) setRun({ question, events, isRunning });
    };
    const hasEnded = () =>
      events.some(({ type }) => type === "answer" || type === "error");
    const follow = async () => {
      let pace = 0;
      for await (const event of askTheAgent(question, signal)) {
        if (event.type === "replay") {
          const isStill = matchMedia("(prefers-reduced-motion: reduce)");
          pace = isStill.matches ? 0 : REPLAY_PACE;
        } else if (pace && event.type !== "usage") await wait(pace);
        events = [...events, event];
        show(true);
      }
      if (!hasEnded()) throw new Error("The agent stopped before it answered");
    };
    show(true);
    follow()
      .catch((error: unknown) => {
        if (hasEnded()) return;
        const isLimit = error instanceof ApiError && error.status === 429;
        events = [
          ...events,
          { type: "error", reason: isLimit ? "limit" : "unavailable" },
        ];
      })
      .finally(() => {
        show(false);
      });
  }, []);

  return { run, start };
}
