import type { ExecResult } from "../../src/lib/platform/host";
import type { MemoryHost } from "./memory-host";

type Json = Record<string, any>;

const OK: ExecResult = { stdout: "", stderr: "", code: 0 };

// splits on spaces and undoes shellQuote: single-quoted runs, with \' between them for a literal quote
function words(cmd: string): string[] {
  return (cmd.match(/(?:'[^']*'|\\.|[^\s'\\])+/g) ?? []).map((w) => w.replace(/'([^']*)'|\\(.)/g, (_, quoted, escaped) => quoted ?? escaped));
}

export async function fakeCli(host: MemoryHost, cmd: string, cwd?: string): Promise<ExecResult | null> {
  const [, group, verb, ...rest] = words(cmd);
  const end = rest.indexOf("--");
  const [name, value] = rest.slice(end + 1);
  const scope = rest[rest.indexOf("--scope") + 1];
  const verbs: Record<string, string[]> = { plugin: ["enable", "disable", "install", "uninstall"], mcp: ["add-json", "remove"] };
  if (end < 0 || !verbs[group]?.includes(verb)) return null;
  host.execs.push(cmd);

  const patch = async (path: string, edit: (root: Json) => void | false) => {
    const root: Json = JSON.parse((await host.read(path)) ?? "{}");
    if (edit(root) !== false) await host.write(path, JSON.stringify(root, null, 2) + "\n");
  };

  if (group === "plugin") {
    const settings = `${scope === "user" ? host.home : cwd}/.claude/${scope === "local" ? "settings.local.json" : "settings.json"}`;
    if (verb === "install" || verb === "uninstall")
      await patch(`${host.home}/.claude/plugins/installed_plugins.json`, (root) => {
        root.plugins ??= {};
        if (verb === "uninstall") delete root.plugins[name];
        else (root.plugins[name] ??= []).push({ scope, ...(scope === "user" ? {} : { projectPath: cwd }) });
      });
    await patch(settings, (root) => {
      root.enabledPlugins ??= {};
      if (verb === "uninstall") delete root.enabledPlugins[name];
      else root.enabledPlugins[name] = verb !== "disable";
    });
    return OK;
  }

  const file = scope === "project" ? `${cwd}/.mcp.json` : `${host.home}/.claude.json`;
  let found = false;
  await patch(file, (root) => {
    const owner: Json = scope === "local" ? ((root.projects ??= {})[cwd!] ??= {}) : root;
    const servers: Json = (owner.mcpServers ??= {});
    found = Object.hasOwn(servers, name);
    if (verb === "remove" && !found) return false;
    if (verb === "add-json") servers[name] = JSON.parse(value);
    else delete servers[name];
  });
  return verb === "remove" && !found ? { stdout: "", stderr: `No MCP server named "${name}" in ${scope} config`, code: 1 } : OK;
}
