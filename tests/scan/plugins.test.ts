import { describe, expect, it } from "vitest";
import { shellQuote } from "../../src/lib/actions";
import { CLAUDE_PROBE } from "../../src/lib/platform/claude-bin";
import type { ExecResult } from "../../src/lib/platform/host";
import type { Item } from "../../src/lib/scan/model";
import { decidedBy, listPlugins, loadPlugins, PLUGIN_LIST_ARGS, pluginOn, pluginsFromFiles, type Plugin } from "../../src/lib/scan/plugins";
import { MANAGED_DIR } from "../../src/lib/scan/tracked";
import { createMemoryHost, type MemoryHost } from "../support/memory-host";

const HOME = "/Users/exo";
const LIST = `${shellQuote("/bin/claude")} ${PLUGIN_LIST_ARGS}`;
const PLUGINS = `${HOME}/.claude/plugins`;
const INSTALLED = `${PLUGINS}/installed_plugins.json`;
const SETTINGS = `${HOME}/.claude/settings.json`;

const ok = (stdout: string, code = 0): ExecResult => ({ stdout, stderr: "", code });
const json = (v: unknown) => JSON.stringify(v);
const rec = (id: string, enabled: boolean, scope = "user", projectPath?: string, installPath = `/i/${id}`) => ({ id, enabled, scope, installPath, ...(projectPath ? { projectPath } : {}) });

// `runs` maps a folder to what the list command prints there; the home folder is the default.
function cli(home: unknown[], runs: Record<string, unknown[]> = {}, files: Record<string, string> = {}) {
  const handlers: Record<string, ExecResult> = { [CLAUDE_PROBE]: ok("/bin/claude\n"), [LIST]: ok(json(home)) };
  for (const [cwd, out] of Object.entries(runs)) handlers[`${cwd}$ ${LIST}`] = ok(json(out));
  return createMemoryHost(files, {}, handlers);
}
const lists = (h: MemoryHost) => h.execs.filter((c) => c === LIST).length;
const folder = (...dirs: string[]) => Object.fromEntries(dirs.map((d) => [`${d}/x`, ""]));

describe("listPlugins with the CLI", () => {
  it("reads id, source and state", async () => {
    const host = cli([rec("a@m", true), { id: "s@synced", enabled: false, scope: "synced", installPath: "/i/s" }, { id: "b@builtin", enabled: true, scope: "user" }]);
    expect(await listPlugins(host)).toEqual([
      { id: "a@m", source: "marketplace", enabled: true, installPath: "/i/a@m" },
      { id: "s@synced", source: "synced", enabled: false, installPath: "/i/s" },
      { id: "b@builtin", source: "builtin", enabled: true },
    ]);
  });

  it("takes a project install's state from that folder", async () => {
    const host = cli([rec("ck@m", false, "local", "/p")], { "/p": [rec("ck@m", true, "local", "/p")] }, folder("/p"));
    expect(await listPlugins(host)).toMatchObject([{ enabled: true, projects: ["/p"], enabledIn: ["/p"] }]);
  });

  it("treats a deleted project folder as off without running there", async () => {
    const host = cli([rec("ck@m", false, "local", "/p")], { "/p": [rec("ck@m", true, "local", "/p")] });
    expect(await listPlugins(host)).toMatchObject([{ enabled: false, projects: ["/p"], enabledIn: [] }]);
    expect(lists(host)).toBe(1);
  });

  it("lets a user record win over a project record", async () => {
    const both = [rec("a@m", false, "user", undefined, "/i/user"), rec("a@m", true, "local", "/p")];
    const host = cli(both, { "/p": both }, folder("/p"));
    expect(await listPlugins(host)).toEqual([{ id: "a@m", source: "marketplace", enabled: false, installPath: "/i/user" }]);
  });

  it("merges two project records and uses the enabled one's install path", async () => {
    const p = (on: boolean) => rec("ck@m", on, "local", "/p", "/i/p");
    const q = (on: boolean) => rec("ck@m", on, "local", "/q", "/i/q");
    const host = cli([p(false), q(false)], { "/p": [p(false), q(false)], "/q": [p(false), q(true)] }, folder("/p", "/q"));
    expect(await listPlugins(host)).toEqual([{ id: "ck@m", source: "marketplace", enabled: true, installPath: "/i/q", projects: ["/p", "/q"], enabledIn: ["/q"] }]);
  });

  const installed = { [INSTALLED]: json({ plugins: { "a@m": [{ scope: "user", installPath: "/i/a" }] } }) };

  it.each([
    ["a warning before the JSON", ok("warn\n[]")],
    ["output that is not a list", ok("{}")],
    ["a failing command", ok("[]", 1)],
  ])("falls back to files on %s", async (_, result) => {
    const host = createMemoryHost(installed, {}, { [CLAUDE_PROBE]: ok("/bin/claude\n"), [LIST]: result });
    const out = await listPlugins(host);
    expect(out).toEqual(await pluginsFromFiles(host));
    expect(out).toHaveLength(1);
  });

  it("falls back to files when a project run fails", async () => {
    const host = createMemoryHost({ ...installed, ...folder("/p") }, {}, {
      [CLAUDE_PROBE]: ok("/bin/claude\n"), [LIST]: ok(json([rec("ck@m", false, "local", "/p")])), [`/p$ ${LIST}`]: ok("", 1),
    });
    expect(await listPlugins(host)).toEqual(await pluginsFromFiles(host));
  });

  it("falls back to files when the command hangs", async () => {
    const host = cli([], {}, installed);
    const exec = host.exec;
    host.exec = (cmd, cwd) => (cmd === LIST ? new Promise<never>(() => {}) : exec(cmd, cwd));
    expect(await listPlugins(host, 20)).toEqual(await pluginsFromFiles(host));
  });
});

const synced = (dir: string, manifest: object) => ({ [`${PLUGINS}/synced/acc/${dir}/.claude-plugin/plugin.json`]: json(manifest) });

describe("pluginsFromFiles", () => {
  it("lists marketplace and synced plugins with their default state", async () => {
    const host = createMemoryHost({
      [INSTALLED]: json({ plugins: { "a@m": [{ scope: "user", installPath: "/i/a" }], "b@m": { scope: "user", installPath: "~/i/b" } } }),
      [SETTINGS]: json({ enabledPlugins: { "a@m": true } }),
      ...synced("one", { name: "checkout" }),
      [`${PLUGINS}/synced/acc/one/.claude-plugin/marketplace.json`]: "{}",
      ...synced("two", { name: "quiet", defaultEnabled: false }),
    });
    expect(await pluginsFromFiles(host)).toEqual([
      { id: "a@m", source: "marketplace", enabled: true, installPath: "/i/a" },
      { id: "b@m", source: "marketplace", enabled: false, installPath: `${HOME}/i/b` },
      { id: "checkout@synced", source: "synced", enabled: true, installPath: `${PLUGINS}/synced/acc/one` },
      { id: "quiet@synced", source: "synced", enabled: false, installPath: `${PLUGINS}/synced/acc/two` },
    ]);
  });

  it("lets managed settings win", async () => {
    const host = createMemoryHost({
      [INSTALLED]: json({ plugins: { "a@m": [{ scope: "user", installPath: "/i/a" }] } }),
      [SETTINGS]: json({ enabledPlugins: { "a@m": true } }),
      [`${MANAGED_DIR}/managed-settings.json`]: json({ enabledPlugins: { "a@m": false } }),
    });
    expect(await pluginsFromFiles(host)).toMatchObject([{ enabled: false }]);
  });

  it("reads a project record's state from that project's settings", async () => {
    const host = createMemoryHost({
      [INSTALLED]: json({ plugins: { "ck@m": [{ scope: "local", projectPath: "/p", installPath: "/i/ck" }] } }),
      "/p/.claude/settings.local.json": json({ enabledPlugins: { "ck@m": true } }),
    });
    expect(await pluginsFromFiles(host)).toMatchObject([{ enabled: true, projects: ["/p"], enabledIn: ["/p"] }]);
  });
});

describe("loadPlugins", () => {
  const MANIFEST = `${PLUGINS}/synced/acc/manifest.json`;
  const LOCAL = "/p/.claude/settings.local.json";
  const files = () => ({ [INSTALLED]: "{}", [MANIFEST]: "{}", [SETTINGS]: json({ model: "a" }), [LOCAL]: "{}" });

  it("reuses the cached list", async () => {
    const host = cli([rec("a@m", true)], {}, files());
    const first = await loadPlugins(host, ["/p"], false);
    expect(await loadPlugins(host, ["/p"], false)).toEqual(first);
    expect(lists(host)).toBe(1);
  });

  it("reuses the cache when a record names a project that was not passed in", async () => {
    const host = cli([rec("ck@m", false, "local", "/q")], {}, { ...files(), "/q/.claude/settings.json": "{}" });
    await loadPlugins(host, [], false);
    const n = lists(host);
    await loadPlugins(host, [], false);
    expect(lists(host)).toBe(n);
  });

  it.each([
    ["global enabledPlugins", SETTINGS, json({ model: "a", enabledPlugins: { "a@m": true } })],
    ["installed_plugins.json", INSTALLED, json({ plugins: {} })],
    ["the synced manifest", MANIFEST, json({ v: 2 })],
    ["a project's enabledPlugins", LOCAL, json({ enabledPlugins: { "a@m": true } })],
  ])("lists again after a change to %s", async (_, path, text) => {
    const host = cli([rec("a@m", true)], {}, files());
    await loadPlugins(host, ["/p"], false);
    host.files.set(path, text);
    await loadPlugins(host, ["/p"], false);
    expect(lists(host)).toBe(2);
  });

  it("lists again when forced", async () => {
    const host = cli([rec("a@m", true)], {}, files());
    await loadPlugins(host, ["/p"], false);
    await loadPlugins(host, ["/p"], true);
    expect(lists(host)).toBe(2);
  });

  it("lists again a minute after the command failed, and keeps a good answer", async () => {
    const host = cli([rec("a@m", true)], {}, files());
    const exec = host.exec;
    let failing = true;
    let now = 0;
    host.now = () => now;
    host.exec = async (cmd, cwd) => {
      const result = await exec(cmd, cwd);
      return failing && cmd === LIST ? ok("", 1) : result;
    };
    await loadPlugins(host, [], false);
    now = 60_000;
    await loadPlugins(host, [], false);
    expect(lists(host)).toBe(1);
    failing = false;
    now = 60_001;
    expect(await loadPlugins(host, [], false)).toMatchObject([{ id: "a@m" }]);
    now = 600_000;
    await loadPlugins(host, [], false);
    expect(lists(host)).toBe(2);
  });

  it("ignores unrelated settings edits", async () => {
    const host = cli([rec("a@m", true)], {}, files());
    await loadPlugins(host, ["/p"], false);
    host.files.set(SETTINGS, json({ model: "b" }));
    await loadPlugins(host, ["/p"], false);
    expect(lists(host)).toBe(1);
  });
});

const item = (layer: Item["layer"], value: unknown, project?: string, name = "a@m"): Item => ({ id: `${layer}${project}`, kind: "plugin", name, layer, project, file: "/f", value, readonly: false });
const plugin: Plugin = { id: "a@m", source: "marketplace", enabled: true };

describe("pluginOn", () => {
  it("ranks managed over project-local over project-shared over the plugin's state", () => {
    const shared = item("project-shared", false, "/p");
    const local = item("project-local", true, "/p");
    expect(pluginOn(plugin, [], "/p")).toBe(true);
    expect(pluginOn(plugin, [shared], "/p")).toBe(false);
    expect(pluginOn(plugin, [shared, local], "/p")).toBe(true);
    expect(pluginOn(plugin, [shared, local, item("managed", false)], "/p")).toBe(false);
  });

  it("ignores other projects and other plugins", () => {
    expect(pluginOn(plugin, [item("project-local", false, "/q"), item("project-local", false, "/p", "b@m")], "/p")).toBe(true);
  });

  it("keeps a project-only plugin out of other projects", () => {
    const only: Plugin = { ...plugin, projects: ["/p", "/q"], enabledIn: ["/q"] };
    expect(pluginOn(only, [], "/p")).toBe(false);
    expect(pluginOn(only, [], "/q")).toBe(true);
    expect(pluginOn(only, [item("managed", true)], "/other")).toBe(false);
  });
});

describe("decidedBy", () => {
  const name = (p: string) => p.slice(1);

  it("names the highest source", () => {
    expect(decidedBy(plugin, [item("global", true), item("managed", true)], name)).toBe("managed");
    expect(decidedBy(plugin, [item("global", true)], name)).toBe("global");
    expect(decidedBy({ ...plugin, source: "builtin" }, [], name)).toBe("builtin");
    expect(decidedBy({ ...plugin, source: "synced" }, [], name)).toBe("default");
  });

  it("lists the projects of a project-only plugin", () => {
    expect(decidedBy({ ...plugin, projects: ["/p", "/q"], enabledIn: [] }, [], name)).toBe("p, q only");
  });
});
