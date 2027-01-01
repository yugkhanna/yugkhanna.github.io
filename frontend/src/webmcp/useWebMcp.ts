import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import type { Features } from "../lib/api";
import { createTools, prepareCallTool } from "./tools";
import type { WebMcpTool } from "./types";

/** Offers tools to AI agents until the returned function is called. */
export function registerTools(tools: WebMcpTool[]): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const register = async () => {
    for (const tool of tools) {
      if (signal.aborted) return;
      await document.modelContext?.registerTool(tool, { signal });
    }
  };
  register().catch((error: unknown) => {
    if (!signal.aborted) console.warn("Could not register WebMCP tools", error);
  });
  return () => {
    controller.abort();
  };
}

/** Offers the site's tools to AI agents. Does nothing in browsers without WebMCP. */
export function useWebMcp({ call_prep }: Features) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);

  useEffect(
    () =>
      registerTools(
        createTools({
          navigate: (to) => void navigate(to),
          getPath: () => path.current,
        }),
      ),
    [navigate],
  );

  useEffect(() => {
    if (call_prep) return registerTools([prepareCallTool]);
  }, [call_prep]);
}
