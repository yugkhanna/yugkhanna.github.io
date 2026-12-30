/**
 * The parts of the WebMCP browser API that this site uses.
 * WebMCP is still an origin trial and changes often:
 * https://developer.chrome.com/docs/ai/webmcp/updates
 */
export interface WebMcpTool {
  name: string;
  description: string;
  inputSchema: object;
  annotations?: { readOnlyHint?: boolean };
  execute: (input: Record<string, unknown>) => Promise<string>;
}

export interface ModelContext {
  registerTool: (
    tool: WebMcpTool,
    options: { signal: AbortSignal },
  ) => Promise<void> | undefined;
}

declare global {
  interface Document {
    modelContext?: ModelContext;
  }
}
