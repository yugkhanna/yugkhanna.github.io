import { useEffect } from "react";
import { useNavigate } from "react-router";
import { createTools } from "./tools";

/** Offers the site's tools to AI agents. Does nothing in browsers without WebMCP. */
export function useWebMcp() {
  const navigate = useNavigate();

  useEffect(() => {
    const context = document.modelContext;
    if (!context) return;

    const controller = new AbortController();
    const register = async () => {
      for (const tool of createTools((path) => void navigate(path))) {
        if (controller.signal.aborted) return;
        await context.registerTool(tool, { signal: controller.signal });
      }
    };
    register().catch((error: unknown) => {
      if (!controller.signal.aborted)
        console.warn("Could not register WebMCP tools", error);
    });
    return () => {
      controller.abort();
    };
  }, [navigate]);
}
