import type { Host } from "../platform/host";
import { expandHome } from "../platform/host";
import { getAt, parseJson } from "../json/keypath";
import { parseFrontmatter } from "./frontmatter";
import { mcpStateItems } from "./mcp-state";
import { paths } from "../platform/paths";
import { extensionFiles, MAX_BYTES, readText, type Layer, type Tracked } from "./tracked";

export type Kind = "setting" | "hook" | "mcp" | "mcp-state" | "plugin" | "skill" | "agent" | "command" | "memory" | "extension";
export type Item = {
  id: string; kind: Kind; name: string; layer: Layer; project?: string; file: string;
  keyPath?: string[]; value: unknown; readonly: boolean; fromPlugin?: string; error?: string; disabled?: boolean;
  detail?: string; sources?: { file: string; value: unknown }[];
};

type Ctx = { layer: Layer; project?: string; file: string; readonly: boolean; fromPlugin?: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const base = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const parentName = (p: string) => base(p.slice(0, p.lastIndexOf("/")));

function mk(c: Ctx, kind: Kind, name: string, value: unknown, keyPath?: string[], error?: string): Item {
  return {
    id: `${c.layer}:${c.project ?? ""}:${c.file}#${keyPath?.join(".") ?? ""}:${kind}:${name}`,
    kind, name, layer: c.layer, ...(c.project ? { project: c.project } : {}), file: c.file,
    ...(keyPath ? { keyPath } : {}), value, readonly: c.readonly,
    ...(c.fromPlugin ? { fromPlugin: c.fromPlugin } : {}), ...(error ? { error } : {}),
  };
}

const hookItems = (c: Ctx, hooks: Record<string, unknown>, at: string[]): Item[] =>
  Object.entries(hooks).flatMap(([event, groups]) =>
    Array.isArray(groups)
      ? groups.map((g, i) => {
          const m = isObj(g) && typeof g.matcher === "string" && g.matcher ? `:${g.matcher}` : "";
          return mk(c, "hook", `${event}${m}`, g, [...at, event, String(i)]);
        })
      : [mk(c, "hook", event, groups, [...at, event])],
  );

const mcpItems = (c: Ctx, servers: Record<string, unknown>, at: string[]): Item[] =>
  Object.entries(servers).map(([n, v]) => mk(c, "mcp", n, v, [...at, n]));

// One top-level key of a config object; `at` is the path of the object that holds it.
function keyItems(c: Ctx, key: string, v: unknown, at: string[]): Item[] {
  if (key === "hooks" && isObj(v)) return hookItems(c, v, [...at, key]);
  if (key === "mcpServers" && isObj(v)) return mcpItems(c, v, [...at, key]);
  if (key === "enabledPlugins" && isObj(v))
    return Object.entries(v).map(([id, on]) => mk(c, "plugin", id, on, [...at, key, id]));
  return [mk(c, "setting", key, v, [...at, key])];
}

const CONNECTED = "claudeAiMcpEverConnected";
const NEEDS_AUTH = "mcpNeedsAuthNoticed";
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : []);

// ~/.claude.json keeps only the names of claude.ai connectors; their URLs and auth live on claude.ai.
// Both lists are Claude Code runtime state, so they are read here and never tracked as history units.
function connectorItems(file: string, claudeJson: unknown): Item[] {
  const c: Ctx = { layer: "global", file, readonly: true };
  const auth = new Set(strings(getAt(claudeJson, [NEEDS_AUTH])));
  return [...new Set(strings(getAt(claudeJson, [CONNECTED])))].map((n) => ({
    ...mk(c, "mcp", n, { needsAuth: auth.has(n) }, [CONNECTED]),
    detail: auth.has(n) ? "claude.ai connector · needs sign-in" : "claude.ai connector",
  }));
}

const badJson = (c: Ctx, error: string) => mk(c, "setting", base(c.file), null, undefined, `invalid-json: ${error}`);

function jsonItems(c: Ctx, text: string, t: Tracked): Item[] {
  const r = parseJson(text);
  // A keyed file holds runtime state too; it must never be edited as whole text.
  const bc = t.keyPaths ? { ...c, readonly: true } : c;
  if (!r.ok) return [badJson(bc, r.error)];
  if (!isObj(r.value)) return [badJson(bc, "top-level value is not an object")];
  if (t.keyPaths) {
    return t.keyPaths.flatMap((kp) => {
      const v = getAt(r.value, kp);
      if (v === undefined) return [];
      const key = kp[kp.length - 1];
      const proj = kp[0] === "projects" ? kp[1] : undefined;
      // only mcpServers is writable in ~/.claude.json; the enabled/disabled arrays change only through mcp-state actions
      const cc = { ...c, ...(proj ? { layer: "project-local" as Layer, project: proj } : {}), readonly: c.readonly || key !== "mcpServers" };
      return keyItems(cc, key, v, kp.slice(0, -1));
    });
  }
  return Object.entries(r.value).flatMap(([k, v]) => keyItems(c, k, v, []));
}

function textItem(c: Ctx, text: string, root?: string): Item {
  const name = base(c.file);
  if (name === "CLAUDE.md" || name === "CLAUDE.local.md")
    return mk(c, "memory", root && c.file.startsWith(`${root}/`) ? c.file.slice(root.length + 1) : name, text);
  const kind: Kind = name === "SKILL.md" ? "skill" : parentName(c.file) === "agents" ? "agent" : "command";
  const fm = parseFrontmatter(text);
  const fallback = kind === "skill" ? parentName(c.file) : name.replace(/\.md$/, "");
  const data = fm.ok ? fm.data : {};
  const n = typeof data.name === "string" && data.name ? data.name : fallback;
  return mk(c, kind, n, { frontmatter: data, body: fm.ok ? fm.body : text }, undefined, fm.ok ? undefined : `invalid-frontmatter: ${fm.error}`);
}

const isText = (p: string) => p.endsWith(".md");

async function pluginItems(host: Host, text: string): Promise<Item[]> {
  const r = parseJson(text);
  if (!r.ok || !isObj(r.value)) return [];
  const reg = isObj(r.value.plugins) ? r.value.plugins : r.value;
  const out: Item[] = [];
  const seen = new Set<string>();
  for (const [id, rec] of Object.entries(reg))
    for (const e of Array.isArray(rec) ? rec : [rec]) {
      if (!isObj(e) || typeof e.installPath !== "string") continue;
      const root = expandHome(host.home, e.installPath);
      if (seen.has(`${id}|${root}`)) continue;
      seen.add(`${id}|${root}`);
      out.push(...(await pluginRootItems(host, id, root)));
    }
  return out;
}

// A plugin-relative path, or null when it is absolute or climbs out of the plugin root.
function insideRoot(root: string, rel: string): string | null {
  if (rel.startsWith("/")) return null;
  const parts: string[] = [];
  for (const s of rel.split("/")) {
    if (s === "..") {
      if (!parts.length) return null;
      parts.pop();
    } else if (s && s !== ".") parts.push(s);
  }
  return parts.length ? `${root}/${parts.join("/")}` : null;
}

async function pluginRootItems(host: Host, id: string, root: string): Promise<Item[]> {
  const ctx = (file: string): Ctx => ({ layer: "plugin", file, readonly: true, fromPlugin: id });
  const out: Item[] = [];
  const realRoot = await host.realpath(root).catch(() => null);
  if (realRoot === null) return out;
  // A symlink inside the plugin can point anywhere; only files that resolve under the plugin root are read.
  const readInside = async (f: string): Promise<string | null> => {
    try {
      return (await host.realpath(f)).startsWith(`${realRoot}/`) ? await readText(host, f) : null;
    } catch {
      return null;
    }
  };
  for (const f of await extensionFiles(host, root)) {
    const t = await readInside(f);
    if (t !== null) out.push(textItem(ctx(f), t));
  }
  // The parsed object, or null when the file is missing or broken (a broken one adds a bad-json item).
  const obj = async (f: string): Promise<Record<string, unknown> | null> => {
    const t = await readInside(f);
    if (t === null) return null;
    const j = parseJson(t);
    if (j.ok && isObj(j.value)) return j.value;
    out.push(badJson(ctx(f), j.ok ? "top-level value is not an object" : j.error));
    return null;
  };
  for (const [rel, kind] of [["hooks/hooks.json", "hook"], [".mcp.json", "mcp"]] as const) {
    const f = `${root}/${rel}`;
    const v = await obj(f);
    if (!v) continue;
    const body = v[kind === "hook" ? "hooks" : "mcpServers"] ?? v;
    if (isObj(body)) out.push(...(kind === "hook" ? hookItems(ctx(f), body, ["hooks"]) : mcpItems(ctx(f), body, ["mcpServers"])));
  }
  const pj = `${root}/.claude-plugin/plugin.json`;
  const inline = (await obj(pj))?.mcpServers;
  if (isObj(inline)) out.push(...mcpItems(ctx(pj), inline, ["mcpServers"]));
  // plugin.json often points back at the plugin's own .mcp.json, which was read above.
  const named = typeof inline === "string" ? insideRoot(root, inline) : null;
  const f = named === `${root}/.mcp.json` ? null : named;
  const v = f ? await obj(f) : null;
  const body = v?.mcpServers ?? v;
  if (f && isObj(body)) out.push(...mcpItems(ctx(f), body, ["mcpServers"]));
  return out;
}

// Plugins synced from claude.ai live at <synced>/<id>/<uuid>/; marketplace checkouts sit among them and are skipped.
async function syncedPluginItems(host: Host): Promise<Item[]> {
  const top = paths(host.home).syncedPlugins;
  const out: Item[] = [];
  for (const a of await host.list(top)) {
    if (!a.isDir) continue;
    for (const b of await host.list(`${top}/${a.name}`)) {
      const dir = `${top}/${a.name}/${b.name}`;
      if (!b.isDir || (await host.stat(`${dir}/.claude-plugin/marketplace.json`))) continue;
      const f = `${dir}/.claude-plugin/plugin.json`;
      const t = await readText(host, f);
      if (t === null) continue;
      const j = parseJson(t);
      if (!j.ok || !isObj(j.value)) {
        out.push(badJson({ layer: "plugin", file: f, readonly: true }, j.ok ? "top-level value is not an object" : j.error));
        continue;
      }
      const name = str(j.value.name);
      if (name) out.push(...(await pluginRootItems(host, `${name}@synced`, dir)));
    }
  }
  return out;
}

function extensionItems(c: Ctx, text: string): Item[] {
  const r = parseJson(text);
  if (!r.ok || !isObj(r.value)) return [badJson(c, r.ok ? "top-level value is not an object" : r.error)];
  if (base(c.file) === INSTALLS) {
    const reg = isObj(r.value.extensions) ? r.value.extensions : r.value;
    return Object.entries(reg).map(([id, v]) => mk(c, "extension", id, v));
  }
  return [mk(c, "extension", base(c.file).replace(/\.json$/, ""), r.value)];
}

const INSTALLS = "extensions-installations.json";
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

// One item per extension id: the installations entry is primary, per-extension settings files ride along as sources.
function mergeExtensions(items: Item[]): Item[] {
  const groups = new Map<string, Item[]>();
  for (const i of items) if (i.kind === "extension" && !i.error) groups.set(i.name, [...(groups.get(i.name) ?? []), i]);
  const done = new Set<string>();
  return items.flatMap((i) => {
    if (i.kind !== "extension" || i.error) return [i];
    if (done.has(i.name)) return [];
    done.add(i.name);
    const g = groups.get(i.name)!;
    const primary = g.find((x) => base(x.file) === INSTALLS) ?? g[0];
    const rest = g.filter((x) => x !== primary);
    const v = isObj(primary.value) ? primary.value : {};
    const m = base(primary.file) === INSTALLS && isObj(v.manifest) ? v.manifest : {};
    const author = isObj(m.author) ? str(m.author.name) : undefined;
    const version = str(m.version) ?? str(v.version);
    const detail = [version, author].filter(Boolean).join(" · ");
    return [{
      ...primary,
      name: str(m.display_name) ?? str(m.name) ?? primary.name,
      ...(detail ? { detail } : {}),
      ...(rest.length ? { sources: rest.map((x) => ({ file: x.file, value: x.value })) } : {}),
    }];
  });
}

async function fileItems(host: Host, t: Tracked): Promise<Item[]> {
  const text = await readText(host, t.path, t.keyPaths ? Infinity : MAX_BYTES);
  if (text === null) return [];
  const b = base(t.path);
  const readonly = t.layer === "managed" || t.layer === "plugin" || (t.layer === "global" && (b === "remote-settings.json" || b === "settings.local.json"));
  const c: Ctx = { layer: t.layer, ...(t.project ? { project: t.project } : {}), file: t.path, readonly };
  if (t.layer === "plugin") return pluginItems(host, text);
  if (t.layer === "desktop" && !t.keyPaths) return extensionItems({ ...c, readonly: true }, text);
  return isText(t.path) ? [textItem(c, text, t.project)] : jsonItems(c, text, t);
}

export async function buildModel(host: Host, tracked: Tracked[]): Promise<{ items: Item[]; missingProjects: string[] }> {
  const items: Item[] = [];
  const failed = (c: Ctx, e: unknown) => mk(c, "setting", base(c.file), null, undefined, `read-failed: ${e instanceof Error ? e.message : String(e)}`);
  for (const t of tracked) {
    try {
      items.push(...(await fileItems(host, t)));
    } catch (e) {
      items.push(failed({ layer: t.layer, project: t.project, file: t.path, readonly: true }, e));
    }
  }
  try {
    items.push(...(await syncedPluginItems(host)));
  } catch (e) {
    items.push(failed({ layer: "plugin", file: paths(host.home).syncedPlugins, readonly: true }, e));
  }
  // lazy: user-level enabledPlugins only; a project that re-enables a plugin is not considered
  const off = new Set(items.filter((i) => i.kind === "plugin" && i.layer === "global" && i.value === false).map((i) => i.name));
  for (const i of items) if (i.fromPlugin && off.has(i.fromPlugin)) i.disabled = true;
  const projects = [...new Set(tracked.flatMap((t) => [...(t.project ? [t.project] : []), ...(t.keyPaths ?? []).flatMap((kp) => (kp[0] === "projects" ? [kp[1]] : []))]))];
  const missingProjects: string[] = [];
  for (const p of new Set(tracked.flatMap((t) => (t.project ? [t.project] : []))))
    if (!(await host.stat(p))) missingProjects.push(p);
  const cj = paths(host.home).claudeJson;
  const parsed = tracked.some((t) => t.path === cj) ? parseJson((await readText(host, cj, Infinity)) ?? "") : null;
  if (parsed?.ok && isObj(parsed.value)) items.push(...connectorItems(cj, parsed.value));
  const entries = parsed?.ok ? getAt(parsed.value, ["projects"]) : undefined;
  const known = new Set(isObj(entries) ? Object.keys(entries).filter((k) => isObj(entries[k])) : []);
  const live: string[] = [];
  for (const p of projects) if (!missingProjects.includes(p) && (await host.stat(p))) live.push(p);
  // The views key lists by id, and one repeated id stops the whole page from rendering.
  const seen = new Set<string>();
  const unique = [...mergeExtensions(items), ...mcpStateItems(items, live, cj, known)].filter((i) => !seen.has(i.id) && seen.add(i.id));
  return { items: unique, missingProjects };
}
