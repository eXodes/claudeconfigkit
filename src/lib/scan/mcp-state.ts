import type { Item } from "./model";
import { isManaged, pluginOn, type Plugin } from "./plugins";

export type Origin = "local" | "project" | "user" | "connector" | "plugin" | "managed";
// `locked`: no level can toggle it. `localLocked`: only the project's shared settings can.
// `homeFolder`: the project's shared settings are the user settings, so there is no project-wide toggle.
export type McpState = { origin: Origin; enabled: boolean; locked?: string; localLocked?: string; homeFolder?: true };

const names = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
export const NOT_OPENED = "Open this project in Claude Code once first";
export const SHARED_OFF = "Disabled in shared settings";
const MANAGED = "Set by your organization";
const PROJECT_DENIED = "Blocked by this project's settings";

// lazy: serverCommand and serverUrl denials are not matched against definitions
const deniedNames = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap((x) => (typeof x?.serverName === "string" ? [x.serverName] : [])) : []);

// claude.ai connector items are built from ~/.claude.json's claudeAiMcpEverConnected list
const isConnector = (i: Item) => i.keyPath?.[0] === "claudeAiMcpEverConnected";

// MCP servers that apply to each project, with the on/off state Claude Code reads from ~/.claude.json
// (enabledMcpServers/disabledMcpServers) or, for .mcp.json servers, from disabledMcpjsonServers.
// A deniedMcpServers entry in any settings file that applies to the project turns a server off too.
// A name in both arrays counts as disabled. `known` is the set of projects ~/.claude.json has an entry for;
// without one the toggle would have to create it, so only the project level can change it.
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
    const denials = live.filter((i) => i.kind === "setting" && i.name === "deniedMcpServers");
    const denies = (name: string) => (i: Item) => deniedNames(i.value).includes(name);
    // only these user and local files apply here; ~/.claude/settings.local.json counts for the home folder alone
    const own = denials.filter((i) => (i.layer === "global" && i.file.endsWith("/.claude/settings.json")) || i.file === `${p}/.claude/settings.local.json`);
    const shared = denials.filter((i) => i.file === `${p}/.claude/settings.json`);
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
      const managedDeny = denials.some((i) => isManaged(i) && denies(name)(i));
      const ownDeny = own.find(denies(name));
      const sharedDeny = shared.some(denies(name));
      const enabled = !(managedDeny || ownDeny || sharedDeny || (project ? sharedOff.has(name) || localOff.has(name) : off.has(name)));
      const locked = origin === "managed" || managedDeny ? MANAGED : ownDeny ? `Blocked by deniedMcpServers in ${ownDeny.file}` : undefined;
      const localLocked = locked
        ? undefined
        : sharedDeny ? PROJECT_DENIED : project ? (sharedOff.has(name) ? SHARED_OFF : undefined) : known.has(p) ? undefined : NOT_OPENED;
      const file = project ? `${p}/.mcp.json` : claudeJson;
      return {
        id: `project-local:${p}:${file}#projects.${p}:mcp-state:${name}`,
        kind: "mcp-state", name, layer: "project-local", project: p, file,
        value: { origin, enabled, ...(locked ? { locked } : {}), ...(localLocked ? { localLocked } : {}), ...(claudeJson === `${p}/.claude.json` ? { homeFolder: true as const } : {}) } satisfies McpState, readonly: false, detail: origin, ...(enabled ? {} : { disabled: true }),
      };
    });
  });
}
