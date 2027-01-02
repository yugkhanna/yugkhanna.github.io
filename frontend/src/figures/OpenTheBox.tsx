import { useEffect, useRef, useState } from "react";
import { registerTools } from "../webmcp/useWebMcp";
import reach from "./Reach.module.css";
import { Slider } from "./Slider";
import { type Release, count, describePower, servers } from "./reach";

const FIRST = { server: "@upstash/context7-mcp", release: 2 };

const listOf = (names: string[]) => new Intl.ListFormat("en-GB").format(names);

/** What an update's own notes could tell you, in one sentence. */
export function describeTools({ update }: Release) {
  if (!update) return "The first release recorded here.";
  const { added, removed, reworded } = update;
  const parts = [
    added.length > 0 && `adds ${listOf(added)}`,
    removed.length > 0 && `removes ${listOf(removed)}`,
    reworded.length > 0 &&
      `rewrites the description of ${count(reworded.length, "tool")}`,
  ].filter((part) => part !== false);
  return parts.length > 0
    ? `Its files changed. It ${listOf(parts)}.`
    : "Its files changed. The tools it offers look exactly the same.";
}

/** Replays the recordings: what each release of each server reached for. */
export default function OpenTheBox() {
  const [chosen, setChosen] = useState(FIRST);
  const root = useRef<HTMLDivElement>(null);
  const server = servers.find(({ id }) => id === chosen.server) ?? servers[0];
  const release = server?.releases[chosen.release];

  useEffect(
    () =>
      registerTools([
        {
          name: "inspect_update",
          description:
            "Look up this article's recordings of MCP servers. Give a server and one of its versions, and get back what that update changed and which new powers it reached for: addresses, files or programs. Leave out the version to list the versions recorded.",
          inputSchema: {
            type: "object",
            properties: {
              server: { type: "string", enum: servers.map(({ id }) => id) },
              version: { type: "string" },
            },
            required: ["server"],
          },
          annotations: { readOnlyHint: true },
          execute: ({ server: id, version }) => {
            const found = servers.find((one) => one.id === id);
            if (!found)
              return Promise.reject(
                new Error("server must be one of the names in the list"),
              );
            const versions = found.releases.map((one) => one.version);
            if (version === undefined)
              return Promise.resolve(JSON.stringify({ server: id, versions }));
            const index = versions.findIndex((one) => one === version);
            const asked = found.releases[index];
            if (!asked)
              return Promise.reject(
                new Error(`version must be one of ${versions.join(", ")}`),
              );
            setChosen({ server: found.id, release: index });
            root.current?.scrollIntoView({ block: "center" });
            return Promise.resolve(
              JSON.stringify({
                server: id,
                version,
                released: asked.day,
                tools: asked.tools,
                powers: asked.powers,
                new_powers: asked.update?.fresh ?? null,
                tools_added: asked.update?.added ?? null,
                tools_removed: asked.update?.removed ?? null,
                tools_reworded: asked.update?.reworded ?? null,
              }),
            );
          },
        },
      ]),
    [],
  );

  if (!server || !release) return null;
  const fresh = release.update?.fresh ?? [];
  return (
    <div ref={root}>
      <label className={reach.choose}>
        Tool server
        <select
          value={server.id}
          onChange={({ target }) => {
            setChosen({ server: target.value, release: 0 });
          }}
        >
          {servers.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <Slider
        label="Release"
        value={chosen.release + 1}
        min={1}
        max={server.releases.length}
        onChange={(value) => {
          setChosen({ server: server.id, release: value - 1 });
        }}
      />
      <div className={reach.card} role="status">
        <h3>
          {server.name} {release.version}
        </h3>
        <p>{describeTools(release)}</p>
        <p>
          {count(release.tools, "tool")}. In the box, this release went for:
        </p>
        <ul className={reach.powers}>
          {release.powers.map((line) => (
            <li
              key={line}
              className={fresh.includes(line) ? reach.fresh : undefined}
            >
              {describePower(line)}
              {fresh.includes(line) && " (new)"}
            </li>
          ))}
        </ul>
        <p>
          {release.update &&
            (fresh.length > 0
              ? "Stop, and show a person the new line."
              : "Nothing new. Let it in.")}
        </p>
      </div>
    </div>
  );
}
