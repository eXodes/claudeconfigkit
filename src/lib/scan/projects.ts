import { expandHome, type Host } from "../platform/host";
import { paths } from "../platform/paths";
import { getAt, parseJson } from "../json/keypath";
import type { Layer } from "./tracked";

const trim = (p: string) => p.replace(/\/+$/, "") || "/";
export const isHome = (home: string, p: string) => trim(expandHome(home, p.trim())) === trim(home);

export type ProjectMeta = { name?: string; label?: string; hidden?: boolean };

export const baseName = (p: string) => p.slice(p.lastIndexOf("/") + 1) || p;
export const projectName = (meta: Record<string, ProjectMeta>, p: string) => meta[p]?.name ?? baseName(p);

// A linked worktree's .git is a file: "gitdir: <repo>/.git/worktrees/<name>". Submodules point at .git/modules instead.
const linked = (gitFile: string | null) => /^gitdir:.*\/worktrees\//m.test(gitFile ?? "");

// The path check also catches Claude Code worktrees that were deleted but are still listed in ~/.claude.json.
export async function isWorktree(host: Host, path: string): Promise<boolean> {
  if (path.includes("/.claude/worktrees/")) return true;
  const git = await host.stat(`${path}/.git`);
  // reading a directory throws, so only read when .git is a file
  return !!git && !git.isDir && linked(await host.read(`${path}/.git`));
}

export async function suggestProjects(host: Host): Promise<{ path: string; exists: boolean }[]> {
  const text = await host.read(paths(host.home).claudeJson);
  const r = text === null ? null : parseJson(text);
  const projects = r?.ok ? getAt(r.value, ["projects"]) : undefined;
  if (typeof projects !== "object" || projects === null) return [];
  const rows = await Promise.all(
    Object.keys(projects)
      .filter((p) => !isHome(host.home, p))
      .map(async (path) => ({ path, exists: (await host.stat(path)) !== null, worktree: await isWorktree(host, path) })),
  );
  return rows.filter((r) => !r.worktree).map(({ path, exists }) => ({ path, exists }));
}

const esc = (s: string) => s.replace(/[.+^${}()|[\]\\?]/g, "\\$&");
const GLOB: Record<string, string> = { "**/": "(?:.*/)?", "**": ".*", "*": "[^/]*", "?": "[^/]" };
const globRe = (s: string) => new RegExp(`^${s.split(/(\*\*\/|\*\*|\*|\?)/).map((t) => GLOB[t] ?? esc(t)).join("")}$`);

function ignorer(text: string | null) {
  const rules = (text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("!"))
    .map((l) => {
      const dirOnly = l.endsWith("/");
      const s = dirOnly ? l.slice(0, -1) : l;
      const anchored = s.includes("/");
      const re = globRe(s.replace(/^\//, ""));
      return { dirOnly, anchored, re };
    });
  return (rel: string, isDir: boolean) =>
    rules.some((r) => (!r.dirOnly || isDir) && r.re.test(r.anchored ? rel : rel.slice(rel.lastIndexOf("/") + 1)));
}

const MEMORY: Record<string, Layer> = { "CLAUDE.md": "project-shared", "CLAUDE.local.md": "project-local" };

const walked = new WeakMap<Host, Map<string, { path: string; layer: Layer }[]>>();

// Gitignore applies to the walk only: settings.local.json and CLAUDE.local.md are normally gitignored but still config.
// lazy: with rescan false the last walk is reused, so a new nested CLAUDE.md shows up on the next refresh, not the next tick
export async function projectFiles(host: Host, root: string, rescan = true): Promise<{ path: string; layer: Layer }[]> {
  const cache = walked.get(host) ?? walked.set(host, new Map()).get(host)!;
  const hit = cache.get(root);
  if (!rescan && hit) return hit;
  const out = new Map<string, Layer>([
    [`${root}/.claude/settings.json`, "project-shared"],
    [`${root}/.claude/settings.local.json`, "project-local"],
    [`${root}/.mcp.json`, "project-shared"],
    [`${root}/.claude/CLAUDE.md`, "project-shared"],
    [`${root}/CLAUDE.md`, "project-shared"],
    [`${root}/CLAUDE.local.md`, "project-local"],
  ]);
  const ignored = ignorer(await host.read(`${root}/.gitignore`));
  const walk = async (dir: string, rel: string): Promise<void> => {
    const entries = await host.list(dir);
    // a worktree nested in the project is its own checkout, not part of this project (the root itself is whatever the user tracked)
    if (rel && entries.some((e) => e.name === ".git" && !e.isDir) && linked(await host.read(`${dir}/.git`))) return;
    for (const e of entries) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.name === "node_modules" || e.name === ".git" || ignored(r, e.isDir)) continue;
      if (e.isDir) await walk(`${dir}/${e.name}`, r);
      else if (e.name in MEMORY) out.set(`${dir}/${e.name}`, MEMORY[e.name]);
    }
  };
  await walk(root, "");
  const files = [...out].map(([path, layer]) => ({ path, layer }));
  cache.set(root, files);
  return files;
}
