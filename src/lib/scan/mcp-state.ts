import type { Item } from "./model";
import { pluginOn, type Plugin } from "./plugins";

export type Origin = "local" | "project" | "user" | "connector" | "plugin" | "managed";
export type McpState = { origin: Origin; enabled: boolean; locked?: string };

const names = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
export const NOT_OPENED = "Open this project in Claude Code once first";
export const SHARED_OFF = "Disabled in shared settings";
const MANAGED = "Set by your organization";

// claude.ai connector items are built from ~/.claude.json's claudeAiMcpEverConnected list
const isConnector = (i: Item) => i.keyPath?.[0] === "claudeAiMcpEverConnected";

// MCP servers that apply to each project, with the on/off state Claude Code reads from ~/.claude.json
// (enabledMcpServers/disabledMcpServers) or, for .mcp.json servers, from disabledMcpjsonServers.
// A name in both arrays counts as disabled. `known` is the set of projects ~/.claude.json has an entry for;
// without one the toggle would have to create it, so it is locked.
export function mcpStateItems(items: Item[], projects: string[], claudeJson: string, known: ReadonlySet<string>, plugins: Plugin[]): Item[] {
  const live = items.filter((i) => !i.error);
  const servers = (f: (i: Item) => boolean) => live.filter((i) => i.kind === "mcp" && f(i)).map((i) => i.name);
  const user = servers((i) => i.layer === "global" && i.file === claudeJson && !isConnector(i));
  const connectors = servers((i) => i.layer === "global" && isConnector(i));
  const managed = servers((i) => i.layer === "managed");
  return projects.flatMap((p) => {
    const mine = (i: Item) => i.project === p;
    const list = (name: string, file: (f: string) => boolean) =>
      live.filter((i) => mine(i) && i.kind === "setting" && i.name === name && file(i.file)).flatMap((i) => names(i.value));
    const off = new Set(list("disabledMcpServers", (f) => f === claudeJson));
    const localOff = new Set(list("disabledMcpjsonServers", (f) => f === `${p}/.claude/settings.local.json`));
    const sharedOff = new Set(list("disabledMcpjsonServers", (f) => f === `${p}/.claude/settings.json`));
    const on = new Set(plugins.filter((x) => pluginOn(x, live, p)).map((x) => x.id));
    // Claude Code names a plugin's server plugin:<plugin>:<server>, without the @marketplace suffix
    const plugin = live.filter((i) => i.kind === "mcp" && i.fromPlugin && on.has(i.fromPlugin)).map((i) => `plugin:${i.fromPlugin!.split("@")[0]}:${i.name}`);
    const rows = new Map<string, Origin>();
    const add = (ns: string[], o: Origin) => ns.forEach((n) => rows.has(n) || rows.set(n, o));
    add(servers((i) => mine(i) && i.file === claudeJson), "local");
    add(servers((i) => mine(i) && i.file === `${p}/.mcp.json`), "project");
    add(user, "user");
    add(connectors, "connector");
    add(plugin, "plugin");
    add(managed, "managed");
    // any other toggled name is a connector that never made it into the connected list
    add([...list("enabledMcpServers", (f) => f === claudeJson), ...off], "connector");
    return [...rows].map(([name, origin]): Item => {
      const project = origin === "project";
      const enabled = !(project ? sharedOff.has(name) || localOff.has(name) : off.has(name));
      const locked =
        origin === "managed" ? MANAGED : project ? (sharedOff.has(name) ? SHARED_OFF : undefined) : known.has(p) ? undefined : NOT_OPENED;
      const file = project ? `${p}/.mcp.json` : claudeJson;
      return {
        id: `project-local:${p}:${file}#projects.${p}:mcp-state:${name}`,
        kind: "mcp-state", name, layer: "project-local", project: p, file,
        value: { origin, enabled, ...(locked ? { locked } : {}) } satisfies McpState, readonly: false, detail: origin, ...(enabled ? {} : { disabled: true }),
      };
    });
  });
}
