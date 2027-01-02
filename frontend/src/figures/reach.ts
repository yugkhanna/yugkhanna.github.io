import others from "../../experiments/reach/others.json";
import standIns from "../../experiments/reach/standins.json";
import updates from "../../experiments/reach/updates.json";

/** One release that could be recorded. The first one of a server has nothing to compare with. */
export interface Release {
  version: string;
  day: string;
  tools: number;
  powers: string[];
  update: {
    files: boolean;
    added: string[];
    removed: string[];
    reworded: string[];
    fresh: string[];
  } | null;
}

interface Raw {
  version: string;
  day: string;
  recorded: boolean;
  tools?: number;
  powers?: string[];
  files?: boolean;
  added?: string[];
  removed?: string[];
  reworded?: string[];
  new?: string[];
}

const NAMES: Record<string, string> = {
  "@modelcontextprotocol/server-filesystem": "Filesystem",
  "@modelcontextprotocol/server-everything": "Everything",
  "@modelcontextprotocol/server-memory": "Memory",
  "@upstash/context7-mcp": "Context7",
  "firecrawl-mcp": "Firecrawl",
  "@notionhq/notion-mcp-server": "Notion",
  "tavily-mcp": "Tavily",
  "exa-mcp-server": "Exa",
  "@brightdata/mcp": "Bright Data",
  "@playwright/mcp": "Playwright",
  "@sentry/mcp-server": "Sentry",
  "@supabase/mcp-server-supabase": "Supabase",
  "chrome-devtools-mcp": "Chrome DevTools",
  "@stripe/mcp": "Stripe",
};

const toRelease = (raw: Raw): Release => ({
  version: raw.version,
  day: raw.day,
  tools: raw.tools ?? 0,
  powers: raw.powers ?? [],
  update:
    raw.files === undefined
      ? null
      : {
          files: raw.files,
          added: raw.added ?? [],
          removed: raw.removed ?? [],
          reworded: raw.reworded ?? [],
          fresh: raw.new ?? [],
        },
});

/** Recorded by reachlock/study. Releases that could not be recorded are only counted. */
export const servers = updates.servers
  .map(({ package: id, releases }) => {
    const all: Raw[] = releases;
    const recorded = all.filter((raw) => raw.recorded).map(toRelease);
    return {
      id,
      name: NAMES[id] ?? id,
      releases: recorded,
      failed: all.length - recorded.length,
    };
  })
  .filter(({ releases }) => releases.length > 1);
export type Server = (typeof servers)[number];

export const totals = updates.totals;
export const isToolChange = ({ update }: Release) =>
  update !== null &&
  update.added.length + update.removed.length + update.reworded.length > 0;

/** Turns `read ~/.ssh/id_rsa` into words. */
export function describePower(line: string) {
  const [kind, ...rest] = line.split(" ");
  const what = rest.join(" ");
  if (kind === "host") return `Contact ${what}`;
  if (kind === "read") return `Look in ${what}`;
  if (kind === "write") return `Change ${what}`;
  return `Run ${what.split("/").at(-1) ?? what}`;
}

export const count = (number: number, one: string, many = `${one}s`) =>
  `${String(number)} ${number === 1 ? one : many}`;

export { others, standIns };
