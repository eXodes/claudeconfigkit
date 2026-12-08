import { shellQuote } from "../actions";
import { getAt, parseJson } from "../json/keypath";
import { claudeBin } from "../platform/claude-bin";
import { expandHome, type ExecResult, type Host } from "../platform/host";
import { paths } from "../platform/paths";
import type { Item } from "./model";
import { MANAGED_DIR, readText } from "./tracked";

export type Plugin = {
  id: string;
  source: "marketplace" | "synced" | "builtin";
  enabled: boolean;
  installPath?: string;
  projects?: string[]; // set only when every install record is project or local scope
  enabledIn?: string[]; // with `projects`: those where it is on
  version?: string;
  description?: string;
  author?: string;
};

export const PLUGIN_LIST_ARGS = "plugin list --json";

// One install record; `project` is set for project and local scope only.
type Install = { id: string; enabled: boolean; installPath?: string; project?: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const projectOf = (r: Record<string, unknown>) => (r.scope === "project" || r.scope === "local" ? str(r.projectPath) : undefined);
const isDir = async (host: Host, path: string) => !!(await host.stat(path))?.isDir;

async function readValue(host: Host, path: string): Promise<unknown> {
  const text = await readText(host, path, Infinity);
  const r = text === null ? null : parseJson(text);
  return r?.ok ? r.value : undefined;
}

function consolidate(installs: Install[]): Plugin[] {
  return [...new Set(installs.map((i) => i.id))].map((id) => {
    const all = installs.filter((i) => i.id === id);
    const source = id.endsWith("@synced") ? "synced" : id.endsWith("@builtin") ? "builtin" : "marketplace";
    const user = all.find((i) => !i.project);
    const pick = user ?? all.find((i) => i.enabled) ?? all[0];
    const on = (list: Install[]) => [...new Set(list.map((i) => i.project!))];
    return {
      id,
      source,
      enabled: pick.enabled,
      ...(pick.installPath ? { installPath: pick.installPath } : {}),
      ...(user ? {} : { projects: on(all), enabledIn: on(all.filter((i) => i.enabled)) }),
    };
  });
}

async function runList(host: Host, bin: string, cwd: string, timeoutMs: number): Promise<Record<string, unknown>[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // the desktop timeout should end the process; the race is a backstop so a scan never hangs
  const late = new Promise<ExecResult>((r) => (timer = setTimeout(() => r({ stdout: "", stderr: "", code: null, timedOut: true }), timeoutMs)));
  try {
    const res = await Promise.race([host.exec(`${shellQuote(bin)} ${PLUGIN_LIST_ARGS}`, cwd, { timeout: timeoutMs }), late]);
    const out = res.code === 0 ? parseJson(res.stdout) : null;
    if (!out?.ok || !Array.isArray(out.value)) throw new Error("plugin list failed");
    return out.value.filter((r): r is Record<string, unknown> => isObj(r) && !!str(r.id));
  } finally {
    clearTimeout(timer);
  }
}

type Listed = { plugins: Plugin[]; fallback?: boolean };

const fromFiles = async (host: Host): Promise<Listed> => ({ plugins: await pluginsFromFiles(host), fallback: true });

export const listPlugins = async (host: Host, timeoutMs = 15_000): Promise<Plugin[]> => (await list(host, timeoutMs)).plugins;

async function list(host: Host, timeoutMs: number): Promise<Listed> {
  const bin = await claudeBin(host);
  if (!bin) return fromFiles(host);
  try {
    const records = await runList(host, bin, host.home, timeoutMs);
    // the home run reports project installs as off, so ask again inside each project
    const there = new Map<string, Record<string, unknown>[]>();
    for (const p of new Set(records.flatMap((r) => projectOf(r) ?? [])))
      if (await isDir(host, p)) there.set(p, await runList(host, bin, p, timeoutMs));
    const plugins = consolidate(
      records.map((r) => {
        const id = r.id as string;
        const project = projectOf(r);
        const enabled = project ? !!there.get(project)?.some((x) => x.id === id && x.projectPath === project && x.enabled === true) : r.enabled === true;
        return { id, enabled, installPath: str(r.installPath), project };
      }),
    );
    return { plugins };
  } catch {
    return fromFiles(host);
  }
}

const enabledMap = async (host: Host, path: string) => {
  const v = getAt(await readValue(host, path), ["enabledPlugins"]);
  return isObj(v) ? v : {};
};

const projectSettings = (p: string) => [`${p}/.claude/settings.local.json`, `${p}/.claude/settings.json`];

export async function pluginsFromFiles(host: Host): Promise<Plugin[]> {
  const { claudeDir, syncedPlugins } = paths(host.home);
  // lazy: managed-settings.d is not merged here; the CLI path covers it
  const managed = await enabledMap(host, `${MANAGED_DIR}/managed-settings.json`);
  const global = await enabledMap(host, `${claudeDir}/settings.json`);
  const installs: Install[] = [];

  const file = await readValue(host, `${claudeDir}/plugins/installed_plugins.json`);
  const registry = isObj(file) ? (isObj(file.plugins) ? file.plugins : file) : {};
  for (const [id, value] of Object.entries(registry))
    for (const r of Array.isArray(value) ? value : [value]) {
      if (!isObj(r)) continue;
      const project = projectOf(r);
      let own: Record<string, unknown> = {};
      const live = !project || (await isDir(host, project));
      if (project && live) for (const f of projectSettings(project).reverse()) own = { ...own, ...(await enabledMap(host, f)) };
      const set = managed[id] ?? own[id] ?? global[id];
      const path = str(r.installPath);
      installs.push({ id, enabled: live && set !== undefined && set !== false, installPath: path && expandHome(host.home, path), project });
    }

  for (const account of await host.list(syncedPlugins)) {
    if (!account.isDir) continue;
    for (const e of await host.list(`${syncedPlugins}/${account.name}`)) {
      if (!e.isDir) continue;
      const installPath = `${syncedPlugins}/${account.name}/${e.name}`;
      const manifest = await readValue(host, `${installPath}/.claude-plugin/plugin.json`);
      if (!isObj(manifest) || !str(manifest.name)) continue;
      const id = `${manifest.name}@synced`;
      const set = managed[id] ?? global[id] ?? manifest.defaultEnabled;
      installs.push({ id, enabled: set !== false, installPath });
    }
  }
  return consolidate(installs);
}

// Everything that can change what the CLI reports. Whole settings files are not compared, so unrelated edits cost nothing.
async function cacheKey(host: Host, projects: string[]): Promise<string> {
  const { claudeDir, syncedPlugins } = paths(host.home);
  const parts: unknown[] = [await readText(host, `${claudeDir}/plugins/installed_plugins.json`, Infinity)];
  for (const a of await host.list(syncedPlugins)) if (a.isDir) parts.push(await readText(host, `${syncedPlugins}/${a.name}/manifest.json`, Infinity));
  const settings = [`${claudeDir}/settings.json`, `${MANAGED_DIR}/managed-settings.json`, ...projects.flatMap(projectSettings)];
  for (const f of settings) parts.push([f, await enabledMap(host, f)]);
  return JSON.stringify(parts);
}

const RETRY_MS = 60_000;
// `failedAt` is set when the plugins came from files, so the CLI is asked again later
const cache = new WeakMap<Host, { key: string; plugins: Plugin[]; failedAt?: number }>();
const folders = (projects: string[], plugins: Plugin[]) => [...new Set([...projects, ...plugins.flatMap((p) => p.projects ?? [])])].sort();

export async function loadPlugins(host: Host, projects: string[], force: boolean): Promise<Plugin[]> {
  const hit = cache.get(host);
  const before = folders(projects, hit?.plugins ?? []);
  const key = await cacheKey(host, before);
  const expired = hit?.failedAt !== undefined && host.now() - hit.failedAt > RETRY_MS;
  if (!force && !expired && hit?.key === key) return hit.plugins;
  const { plugins, fallback } = await list(host, 15_000);
  const after = folders(projects, plugins);
  // the key taken before listing is kept when possible, so an edit made during the call is not missed
  cache.set(host, { key: after.join("\n") === before.join("\n") ? key : await cacheKey(host, after), plugins, ...(fallback ? { failedAt: host.now() } : {}) });
  return plugins;
}

// remote-settings.json is the cached copy of server-managed settings
export const isManaged = (i: Item) => i.layer === "managed" || (i.layer === "global" && i.file.endsWith("/remote-settings.json"));

// server-managed settings outrank the managed files; among the files the last wins (managed-settings.d follows managed-settings.json)
export function managedEntry(entries: Item[]): Item | undefined {
  const managed = entries.filter(isManaged);
  return managed.find((i) => i.layer === "global") ?? managed.at(-1);
}

const settingsFor = (plugin: Plugin, items: Item[]) => items.filter((i) => i.kind === "plugin" && i.name === plugin.id);

export function pluginOn(plugin: Plugin, items: Item[], project: string): boolean {
  if (plugin.projects && !plugin.projects.includes(project)) return false;
  const own = settingsFor(plugin, items);
  const at = (layer: Item["layer"], p?: string) => own.filter((i) => i.layer === layer && i.project === p).at(-1)?.value;
  const set = managedEntry(own)?.value ?? at("project-local", project) ?? at("project-shared", project);
  if (set !== undefined) return set !== false;
  return plugin.projects ? !!plugin.enabledIn?.includes(project) : plugin.enabled;
}

export function decidedBy(plugin: Plugin, items: Item[], name: (p: string) => string): string {
  if (plugin.projects) return `${plugin.projects.map(name).join(", ")} only`;
  const own = settingsFor(plugin, items);
  if (own.some(isManaged)) return "managed";
  if (own.some((i) => i.layer === "global")) return "global";
  return plugin.source === "builtin" ? "builtin" : "default";
}
