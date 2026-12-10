import type { Host } from "../platform/host";
import { expandHome } from "../platform/host";
import { getAt, parseJson } from "../json/keypath";
import { parseFrontmatter } from "./frontmatter";
import { mcpStateItems } from "./mcp-state";
import { pluginStateItems } from "./plugin-state";
import { skillStateItems } from "./skill-state";
import { pluginsFromFiles, type Plugin } from "./plugins";
import { paths } from "../platform/paths";
import { extensionFiles, MAX_BYTES, readText, type Layer, type Tracked } from "./tracked";

export type Kind = "setting" | "hook" | "mcp" | "mcp-state" | "plugin" | "plugin-state" | "skill" | "skill-state" | "agent" | "command" | "memory" | "extension";
export const KIND_LABEL: Record<Kind, string> = {
  setting: "Setting", hook: "Hook", mcp: "MCP Server", "mcp-state": "MCP State", plugin: "Plugin", "plugin-state": "Plugin State",
  skill: "Skill", "skill-state": "Skill State", agent: "Agent", command: "Command", memory: "Memory", extension: "Extension",
};
export type Item = {
  id: string; kind: Kind; name: string; layer: Layer; project?: string; file: string;
  keyPath?: string[]; value: unknown; readonly: boolean; fromPlugin?: string; pluginRoot?: string; error?: string; disabled?: boolean;
  detail?: string; sources?: { file: string; value: unknown }[]; missing?: boolean;
};

type Ctx = { layer: Layer; project?: string; file: string; readonly: boolean; fromPlugin?: string; pluginRoot?: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const base = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const parentName = (p: string) => base(p.slice(0, p.lastIndexOf("/")));

function mk(c: Ctx, kind: Kind, name: string, value: unknown, keyPath?: string[], error?: string): Item {
  return {
    id: `${c.layer}:${c.project ?? ""}:${c.file}#${keyPath?.join(".") ?? ""}:${kind}:${name}`,
    kind, name, layer: c.layer, ...(c.project ? { project: c.project } : {}), file: c.file,
    ...(keyPath ? { keyPath } : {}), value, readonly: c.readonly,
    ...(c.fromPlugin ? { fromPlugin: c.fromPlugin } : {}), ...(c.pluginRoot ? { pluginRoot: c.pluginRoot } : {}), ...(error ? { error } : {}),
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

function textItem(c: Ctx, text: string, root?: string, as?: Kind): Item {
  const name = base(c.file);
  if (!as && (name === "CLAUDE.md" || name === "CLAUDE.local.md"))
    return mk(c, "memory", root && c.file.startsWith(`${root}/`) ? c.file.slice(root.length + 1) : name, text);
  const kind: Kind = as ?? (name === "SKILL.md" ? "skill" : parentName(c.file) === "agents" ? "agent" : "command");
  const fm = parseFrontmatter(text);
  const fallback = name === "SKILL.md" ? parentName(c.file) : name.replace(/\.md$/, "");
  const data = fm.ok ? fm.data : {};
  const n = typeof data.name === "string" && data.name ? data.name : fallback;
  return mk(c, kind, n, { frontmatter: data, body: fm.ok ? fm.body : text }, undefined, fm.ok ? undefined : `invalid-frontmatter: ${fm.error}`);
}

const isText = (p: string) => p.endsWith(".md");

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
  return [root, ...parts].join("/");
}

const COMPONENTS = [["agents", "agent"], ["commands", "command"], ["skills", "skill"]] as const;

// A symlink inside a plugin can point anywhere; only paths that resolve under the plugin root are read or listed.
async function realWithin(host: Host, realRoot: string, p: string): Promise<string | null> {
  try {
    const real = await host.realpath(p);
    return real === realRoot || real.startsWith(`${realRoot}/`) ? real : null;
  } catch {
    return null;
  }
}

type About = Pick<Plugin, "version" | "description" | "author">;

async function pluginRootItems(host: Host, id: string, root: string): Promise<{ items: Item[]; about: About }> {
  const ctx = (file: string): Ctx => ({ layer: "plugin", file, readonly: true, fromPlugin: id, pluginRoot: root });
  const out: Item[] = [];
  const realRoot = await host.realpath(root).catch(() => null);
  if (realRoot === null) return { items: out, about: {} };
  const realInside = (p: string) => realWithin(host, realRoot, p);
  const readInside = async (f: string): Promise<string | null> => {
    const real = await realInside(f);
    return real === null ? null : readText(host, real).catch(() => null);
  };
  // The parsed object, or null when the file is missing or broken (a broken one adds a bad-json item).
  const obj = async (f: string): Promise<Record<string, unknown> | null> => {
    const t = await readInside(f);
    if (t === null) return null;
    const j = parseJson(t);
    if (j.ok && isObj(j.value)) return j.value;
    out.push(badJson(ctx(f), j.ok ? "top-level value is not an object" : j.error));
    return null;
  };
  const pj = `${root}/.claude-plugin/plugin.json`;
  const manifest = await obj(pj);

  // keyed by real path, so a file reached twice counts once
  const files = new Map<string, [string, Kind]>();
  const add = async (f: string, kind: Kind) => {
    const real = await realInside(f);
    if (real && !files.has(real)) files.set(real, [f, kind]);
  };
  const defaults = await extensionFiles(host, root);
  for (const [key, kind] of COMPONENTS) {
    const declared = manifest?.[key];
    // declared command and agent paths replace the default folder; declared skill paths add to it
    const replaced = kind !== "skill" && (typeof declared === "string" || Array.isArray(declared));
    if (!replaced) for (const f of defaults) if (f.startsWith(`${root}/${key}/`)) await add(f, kind);
    for (const rel of strings([declared].flat())) {
      const p = insideRoot(root, rel);
      const real = p && (await realInside(p));
      if (!p || !real) continue;
      // stat and list the real path: the desktop stat does not follow a symlink
      if (!(await host.stat(real))?.isDir) {
        if (kind !== "skill" && p.endsWith(".md")) await add(p, kind);
      } else if (kind === "command") {
        for (const e of await host.list(real)) if (!e.isDir && e.name.endsWith(".md")) await add(`${p}/${e.name}`, kind);
      } else if (kind === "skill" && (await host.stat(`${real}/SKILL.md`))) {
        await add(`${p}/SKILL.md`, kind);
      } else if (kind === "skill") {
        for (const e of await host.list(real)) if (await host.stat(`${real}/${e.name}/SKILL.md`)) await add(`${p}/${e.name}/SKILL.md`, kind);
      }
    }
  }
  for (const [f, kind] of files.values()) {
    const t = await readInside(f);
    if (t !== null) out.push(textItem(ctx(f), t, undefined, kind));
  }

  // each has a default file, and plugin.json may add files and inline objects, alone or in a list
  for (const [key, toItems, standard] of [["hooks", hookItems, "hooks/hooks.json"], ["mcpServers", mcpItems, ".mcp.json"]] as const) {
    const fromFile = async (f: string) => {
      const v = await obj(f);
      const body = v?.[key] ?? v;
      if (isObj(body)) out.push(...toItems(ctx(f), body, [key]));
    };
    await fromFile(`${root}/${standard}`);
    const declared = manifest?.[key];
    for (const [n, entry] of [declared].flat().entries()) {
      // the list position keeps the ids of two inline objects apart
      if (isObj(entry)) out.push(...toItems(ctx(pj), entry, Array.isArray(declared) ? [key, String(n)] : [key]));
      const named = typeof entry === "string" ? insideRoot(root, entry) : null;
      if (named && named !== `${root}/${standard}`) await fromFile(named);
    }
  }
  const by = manifest?.author;
  const about = { version: str(manifest?.version), description: str(manifest?.description), author: str(isObj(by) ? by.name : by) };
  return { items: out, about };
}

// A synced plugin is named by its plugin.json, so one that does not parse is in no plugin list.
async function brokenSyncedItems(host: Host): Promise<Item[]> {
  const top = paths(host.home).syncedPlugins;
  const out: Item[] = [];
  for (const a of await host.list(top)) {
    if (!a.isDir) continue;
    for (const b of await host.list(`${top}/${a.name}`)) {
      if (!b.isDir) continue;
      const dir = `${top}/${a.name}/${b.name}`;
      const f = `${dir}/.claude-plugin/plugin.json`;
      const root = await host.realpath(dir).catch(() => null); // a dangling folder link throws
      const real = root && (await realWithin(host, root, f));
      const text = real ? await readText(host, real) : null;
      if (text === null) continue;
      const r = parseJson(text);
      if (!r.ok || !isObj(r.value)) out.push(badJson({ layer: "plugin", file: f, readonly: true }, r.ok ? "top-level value is not an object" : r.error));
    }
  }
  return out;
}

export const SYNCED_SKILL = "anthropic-skills:";

// claude.ai skills sit one folder deeper than the user's own, per account. A sync rewrites them, so they are read-only and untracked.
async function syncedSkillItems(host: Host): Promise<Item[]> {
  const top = `${paths(host.home).claudeDir}/skills/synced`;
  const out: Item[] = [];
  for (const a of await host.list(top)) {
    if (!a.isDir) continue;
    for (const e of await host.list(`${top}/${a.name}`)) {
      const file = `${top}/${a.name}/${e.name}/SKILL.md`;
      const text = e.isDir ? await readText(host, file) : null;
      if (text === null) continue;
      const item = textItem({ layer: "global", file, readonly: true }, text, undefined, "skill");
      out.push({ ...item, name: `${SYNCED_SKILL}${item.name}`, detail: "claude.ai" });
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
  // the registry only feeds the plugin list; here it can just be broken
  if (t.layer === "plugin") {
    const r = parseJson(text);
    return r.ok && isObj(r.value) ? [] : [badJson(c, r.ok ? "top-level value is not an object" : r.error)];
  }
  if (t.layer === "desktop" && !t.keyPaths) return extensionItems({ ...c, readonly: true }, text);
  return isText(t.path) ? [textItem(c, text, t.project)] : jsonItems(c, text, t);
}

export async function buildModel(host: Host, tracked: Tracked[], plugins?: Plugin[]): Promise<{ items: Item[]; missingProjects: string[]; plugins: Plugin[] }> {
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
    items.push(...(await syncedSkillItems(host)));
  } catch (e) {
    items.push(failed({ layer: "global", file: `${paths(host.home).claudeDir}/skills/synced`, readonly: true }, e));
  }
  let list: Plugin[] = [];
  try {
    list = plugins ?? (await pluginsFromFiles(host));
  } catch (e) {
    items.push(failed({ layer: "plugin", file: paths(host.home).syncedPlugins, readonly: true }, e));
  }
  const described = [...list];
  for (const [n, plugin] of list.entries()) {
    const { id, installPath, enabled } = plugin;
    if (!installPath) continue;
    const root = expandHome(host.home, installPath);
    try {
      const { items: found, about } = await pluginRootItems(host, id, root);
      described[n] = { ...plugin, ...about };
      items.push(...(enabled ? found : found.map((i) => ({ ...i, disabled: true }))));
    } catch (e) {
      items.push(failed({ layer: "plugin", file: root, readonly: true, fromPlugin: id }, e));
    }
  }
  // An empty list means the listing failed, so nothing is called missing. The home folder's settings are not per-project.
  if (list.length) {
    const here = (id: string, project: string) => list.some((p) => p.id === id && (!p.projects || p.projects.includes(project)));
    for (const i of items) if (i.kind === "plugin" && i.project && i.project !== host.home && !here(i.name, i.project)) i.missing = true;
  }
  // after the listed plugins: where both report one file, the entry that names the plugin is kept
  try {
    items.push(...(await brokenSyncedItems(host)));
  } catch (e) {
    items.push(failed({ layer: "plugin", file: paths(host.home).syncedPlugins, readonly: true }, e));
  }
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
  const unique = [...mergeExtensions(items), ...mcpStateItems(items, live, cj, known, list), ...pluginStateItems(items, live, list, host.home), ...skillStateItems(items, live, host.home)].filter((i) => !seen.has(i.id) && seen.add(i.id));
  return { items: unique, missingProjects, plugins: described };
}
