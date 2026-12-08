import { redactText } from "../claude/redact";
import type { Item, Kind } from "../scan/model";
import type { Plugin } from "../scan/plugins";
import { definitionOf } from "./tree";

export type Row = { label: string; text?: string; links?: { label: string; itemId: string }[] };
export type Details = { description?: string; rows: Row[]; body?: string };

const SHIPS: [Kind, string][] = [["skill", "Skills"], ["agent", "Agents"], ["command", "Commands"], ["hook", "Hooks"], ["mcp", "MCP servers"]];
// hooks and servers can hold env and header values
const HIDDEN = new Set(["name", "description", "hooks", "mcpServers"]);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
// objects are dropped: a hand-edited one can make join throw
const scalars = (v: unknown) => (Array.isArray(v) ? v : [v]).filter((x) => ["string", "number", "boolean"].includes(typeof x));
const keys = (v: unknown) => (isObj(v) ? Object.keys(v).join(", ") : "");
const rowsOf = (pairs: [string, string | undefined][]): Row[] => pairs.flatMap(([label, text]) => (text ? [{ label, text }] : []));
const described = (rows: Row[], description: unknown, body?: unknown): Details => ({
  ...(str(description) && { description: str(description) }),
  rows,
  ...(str(body) && { body: str(body) }),
});

function pluginDetails(items: Item[], plugins: Plugin[], id: string): Details {
  const plugin = plugins.find((p) => p.id === id);
  const ships = SHIPS.flatMap(([kind, label]) => {
    const links = items.filter((i) => i.fromPlugin === id && i.kind === kind).map((i) => ({ label: i.name, itemId: i.id }));
    return links.length ? [{ label, links }] : [];
  });
  return described([...rowsOf([["Version", plugin?.version], ["Author", plugin?.author]]), ...ships], plugin?.description);
}

function serverRows(item: Item, v: Record<string, unknown>): Row[] {
  if (item.keyPath?.[0] === "claudeAiMcpEverConnected")
    return rowsOf([["Type", "claude.ai connector"], ["Sign-in", v.needsAuth ? "Needed" : undefined]]);
  const command = str(v.command);
  const url = str(v.url);
  // joined before redaction, so a flag and its value in separate args are still seen together
  const line = command && [command, ...(Array.isArray(v.args) ? scalars(v.args) : [])].join(" ");
  return rowsOf([
    ["Type", str(v.type) ?? (command ? "stdio" : url ? "http" : undefined)],
    ["Command", line && redactText(line)],
    ["URL", url && redactText(url)],
    ["Env", keys(v.env)],
    ["Headers", keys(v.headers)],
  ]);
}

function hookRows(item: Item, v: Record<string, unknown>): Row[] {
  const entries = (Array.isArray(v.hooks) ? v.hooks : []).filter(isObj).flatMap((h) => {
    const timeout = typeof h.timeout === "number" ? ` · timeout ${h.timeout}s` : "";
    return rowsOf(
      ([["Command", h.command], ["Prompt", h.prompt], ["URL", h.url]] as const).map(([label, x]) => [label, str(x) && redactText(str(x)!) + timeout]),
    );
  });
  return [...rowsOf([["Event", item.name.split(":")[0]], ["Matcher", str(v.matcher)]]), ...entries];
}

export function details(items: Item[], plugins: Plugin[], item: Item): Details {
  if (item.kind === "plugin" || item.kind === "plugin-state") return pluginDetails(items, plugins, item.name);
  if (item.kind === "mcp-state" || item.kind === "skill-state") {
    const def = definitionOf(items, item);
    return def ? details(items, plugins, def) : { rows: [] };
  }
  if (item.kind === "memory") return described([], undefined, item.value);
  const v = item.value;
  if (!isObj(v)) return { rows: [] };
  if (item.kind === "mcp") return { rows: serverRows(item, v) };
  if (item.kind === "hook") return { rows: hookRows(item, v) };
  if (item.kind === "extension") {
    const m = isObj(v.manifest) ? v.manifest : {};
    const author = str(isObj(m.author) ? m.author.name : m.author);
    return described(rowsOf([["Version", str(m.version)], ["Author", author]]), m.description);
  }
  if (item.kind === "setting") return { rows: [] };
  // unparsed frontmatter is still part of the body, env and header values included
  if (item.error) return { rows: [] };
  const fm = isObj(v.frontmatter) ? v.frontmatter : {};
  const fields = Object.entries(fm).filter(([k]) => !HIDDEN.has(k));
  return described(rowsOf(fields.map(([k, x]) => [k, scalars(x).join(", ")])), fm.description, v.body);
}
