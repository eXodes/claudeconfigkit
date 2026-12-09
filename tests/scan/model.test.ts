import { describe, expect, it } from "vitest";
import { hookMissingScript } from "../../src/lib/checks/hook-missing-script";
import { buildModel, type Item } from "../../src/lib/scan/model";
import type { Plugin } from "../../src/lib/scan/plugins";
import { listTracked } from "../../src/lib/scan/tracked";
import { createMemoryHost } from "../support/memory-host";
import { APP, GONE, homeFiles } from "../fixtures/home";

const H = "/Users/exo";
const D = `${H}/Library/Application Support/Claude`;
const scan = async (files = homeFiles(), projects = [APP]) => {
  const host = createMemoryHost(files);
  return buildModel(host, await listTracked(host, projects, true));
};
const find = (items: Item[], f: (i: Item) => boolean) => items.find(f);

describe("buildModel", () => {
  it("builds setting, hook and plugin items from user settings", async () => {
    const { items } = await scan();
    const model = find(items, (i) => i.kind === "setting" && i.name === "model" && i.layer === "global")!;
    expect(model).toMatchObject({ value: "sonnet", keyPath: ["model"], file: `${H}/.claude/settings.json`, readonly: false });
    expect(find(items, (i) => i.kind === "setting" && i.name === "permissions")?.value).toEqual({ allow: ["Bash(npm run *)"] });
    expect(find(items, (i) => i.kind === "setting" && i.name === "hooks")).toBeUndefined();
    expect(find(items, (i) => i.kind === "setting" && i.name === "enabledPlugins")).toBeUndefined();
    const hook = find(items, (i) => i.kind === "hook" && i.layer === "global" && i.name.startsWith("PreToolUse"))!;
    expect(hook.name).toBe("PreToolUse:Bash");
    expect(hook.keyPath).toEqual(["hooks", "PreToolUse", "0"]);
    expect(hook.value).toMatchObject({ matcher: "Bash" });
    expect(find(items, (i) => i.kind === "hook" && i.name === "Stop")).toBeDefined();
    const pl = find(items, (i) => i.kind === "plugin" && i.name === "old@acme")!;
    expect(pl).toMatchObject({ value: false, keyPath: ["enabledPlugins", "old@acme"], layer: "global" });
  });

  it("builds agent, skill, command and memory items with frontmatter", async () => {
    const { items } = await scan();
    const agent = find(items, (i) => i.kind === "agent" && i.layer === "global")!;
    expect(agent.name).toBe("reviewer");
    expect(agent.value).toMatchObject({ frontmatter: { name: "reviewer", description: "Reviews code: carefully", tools: "Read, Grep" }, body: "You review code.\n" });
    const skill = find(items, (i) => i.kind === "skill" && i.layer === "global")!;
    expect(skill.name).toBe("deploy");
    expect((skill.value as { frontmatter: Record<string, unknown> }).frontmatter["allowed-tools"]).toEqual(["Bash", "Read"]);
    expect(find(items, (i) => i.kind === "command" && i.layer === "global")).toMatchObject({ name: "ship" });
    expect(find(items, (i) => i.kind === "memory" && i.file === `${H}/.claude/CLAUDE.md`)?.value).toBe("# Global rules\n");
  });

  it("builds ~/.claude.json mcp items and config keys; never runtime keys", async () => {
    const { items } = await scan();
    expect(find(items, (i) => i.kind === "mcp" && i.name === "user-http")).toMatchObject({ layer: "global", keyPath: ["mcpServers", "user-http"], readonly: false });
    expect(find(items, (i) => i.kind === "mcp" && i.name === "local-stdio")).toMatchObject({ layer: "project-local", project: APP, keyPath: ["projects", APP, "mcpServers", "local-stdio"], readonly: false });
    expect(find(items, (i) => i.kind === "setting" && i.name === "autoConnectIde")).toMatchObject({ layer: "global", readonly: true, value: true });
    expect(find(items, (i) => i.name === "disabledMcpServers")).toMatchObject({ layer: "project-local", project: APP, readonly: true });
    expect(find(items, (i) => i.name === "hasTrustDialogAccepted" && i.project === APP)?.readonly).toBe(true);
    const names = items.map((i) => i.name);
    for (const n of ["numStartups", "oauthAccount", "lastCost", "lastSessionId", "projects"]) expect(names).not.toContain(n);
  });

  it("lists the MCP servers that apply to each project with their state", async () => {
    const files = homeFiles();
    const cj = JSON.parse(files[`${H}/.claude.json`]);
    cj.projects[APP].enabledMcpServers = ["claude.ai Gmail"];
    cj.projects[APP].disabledMcpServers = ["user-http", "claude.ai Drive", "local-stdio"];
    files[`${H}/.claude.json`] = JSON.stringify(cj);
    files[`${APP}/.claude/settings.local.json`] = JSON.stringify({ disabledMcpjsonServers: ["shared"] });
    files[`${H}/work/empty/README`] = "x";
    const { items } = await scan(files, [APP, `${H}/work/empty`, GONE]);
    const st = items.filter((i) => i.kind === "mcp-state");
    expect(st.filter((i) => i.project === APP).map((i) => [i.name, i.value])).toEqual([
      ["local-stdio", { origin: "local", enabled: false }],
      ["shared", { origin: "project", enabled: false }],
      ["user-http", { origin: "user", enabled: false }],
      ["plugin:fmt:fmt-server", { origin: "plugin", enabled: true }],
      ["corp", { origin: "managed", enabled: true, locked: "Set by your organization" }],
      ["claude.ai Gmail", { origin: "connector", enabled: true }],
      ["claude.ai Drive", { origin: "connector", enabled: false }],
    ]);
    expect(st.find((i) => i.name === "shared")?.file).toBe(`${APP}/.mcp.json`);
    expect(st.find((i) => i.name === "user-http")).toMatchObject({ file: `${H}/.claude.json`, layer: "project-local", disabled: true, readonly: false });
    expect(st.filter((i) => i.project === `${H}/work/empty`).map((i) => [i.name, i.value])).toEqual([
      ["user-http", { origin: "user", enabled: true, localLocked: "Open this project in Claude Code once first" }],
      ["plugin:fmt:fmt-server", { origin: "plugin", enabled: true, localLocked: "Open this project in Claude Code once first" }],
      ["corp", { origin: "managed", enabled: true, locked: "Set by your organization" }],
    ]);
    expect(st.some((i) => i.project === GONE)).toBe(false);
    expect(items.find((i) => i.name === "disabledMcpServers")?.readonly).toBe(true);
  });

  it("marks the home folder's server states, whose project settings are the user settings", async () => {
    const { items } = await scan(homeFiles(), [H, APP]);
    const marked = (p: string) => items.filter((i) => i.kind === "mcp-state" && i.project === p).map((i) => (i.value as { homeFolder?: boolean }).homeFolder);
    expect(marked(H).length).toBeGreaterThan(0);
    expect(marked(H).every((m) => m === true)).toBe(true);
    expect(marked(APP).every((m) => m === undefined)).toBe(true);
  });

  it("locks .mcp.json servers disabled in shared settings", async () => {
    const files = homeFiles();
    files[`${APP}/.mcp.json`] = JSON.stringify({ mcpServers: { shared: {}, other: {} } });
    files[`${APP}/.claude/settings.json`] = JSON.stringify({ disabledMcpjsonServers: ["shared"] });
    files[`${APP}/.claude/settings.local.json`] = JSON.stringify({ disabledMcpjsonServers: ["other"] });
    const st = (await scan(files)).items.filter((i) => i.kind === "mcp-state" && i.file === `${APP}/.mcp.json`);
    expect(st.map((i) => [i.name, i.value])).toEqual([
      ["shared", { origin: "project", enabled: false, localLocked: "Disabled in shared settings" }],
      ["other", { origin: "project", enabled: false }],
    ]);
  });

  describe("deniedMcpServers", () => {
    const MANAGED_FILE = "/Library/Application Support/ClaudeCode/managed-settings.json";
    const USER = `${H}/.claude/settings.json`;
    const LOCAL = `${APP}/.claude/settings.local.json`;
    const SHARED = `${APP}/.claude/settings.json`;
    const EMPTY = `${H}/work/empty`;
    const deny = (...names: string[]) => JSON.stringify({ deniedMcpServers: names.map((serverName) => ({ serverName })) });
    const rows = async (extra: Record<string, string>, project = APP) => {
      const base = homeFiles();
      const cj = JSON.parse(base[`${H}/.claude.json`]);
      delete cj.projects[APP].disabledMcpServers; // the fixture already turns user-http off there
      cj.claudeAiMcpEverConnected = ["claude.ai Gmail"];
      const files = { ...base, [`${H}/.claude.json`]: JSON.stringify(cj), [`${EMPTY}/README`]: "x", ...extra };
      const { items } = await scan(files, [APP, EMPTY]);
      return Object.fromEntries(items.filter((i) => i.kind === "mcp-state" && i.project === project).map((i) => [i.name, i.value]));
    };

    it.each([MANAGED_FILE, `${H}/.claude/remote-settings.json`])("turns a server off and credits the organization for %s", async (file) => {
      expect((await rows({ [file]: deny("user-http") }))["user-http"]).toEqual({ origin: "user", enabled: false, locked: "Set by your organization" });
    });

    it.each([USER, LOCAL])("locks a server denied in %s and names the file", async (file) => {
      expect((await rows({ [file]: deny("user-http") }))["user-http"]).toEqual({ origin: "user", enabled: false, locked: `Blocked by deniedMcpServers in ${file}` });
    });

    it("leaves a server the shared project file denies to the project level", async () => {
      const st = await rows({ [SHARED]: deny("user-http", "shared", "plugin:fmt:fmt-server", "claude.ai Gmail") });
      const localLocked = "Blocked by this project's settings";
      expect(st["user-http"]).toEqual({ origin: "user", enabled: false, localLocked });
      expect(st.shared).toEqual({ origin: "project", enabled: false, localLocked });
      expect(st["plugin:fmt:fmt-server"]).toEqual({ origin: "plugin", enabled: false, localLocked });
      expect(st["claude.ai Gmail"]).toEqual({ origin: "connector", enabled: false, localLocked });
    });

    it("applies one project's denial to that project only", async () => {
      expect((await rows({ [SHARED]: deny("user-http") }, EMPTY))["user-http"]).toMatchObject({ enabled: true });
    });

    it("prefers a hard lock over a project-level one", async () => {
      const st = await rows({ [USER]: deny("user-http"), [SHARED]: deny("user-http") }, EMPTY);
      expect(st["user-http"]).toEqual({ origin: "user", enabled: false, locked: `Blocked by deniedMcpServers in ${USER}` });
    });

    it("ignores ~/.claude/settings.local.json and entries without a server name", async () => {
      const other = JSON.stringify({ deniedMcpServers: ["user-http", null, { serverUrl: "user-http" }, { serverName: 1 }] });
      const st = await rows({ [`${H}/.claude/settings.local.json`]: deny("user-http"), [SHARED]: other });
      expect(st["user-http"]).toEqual({ origin: "user", enabled: true });
    });
  });

  it("marks managed items readonly", async () => {
    const { items } = await scan();
    const managed = items.filter((i) => i.layer === "managed");
    expect(managed.map((i) => i.name).sort()).toEqual(["CLAUDE.md", "availableModels", "corp", "disableAllHooks"].sort());
    expect(managed.every((i) => i.readonly)).toBe(true);
  });

  it("builds desktop mcp items and readonly extensions", async () => {
    const { items } = await scan();
    expect(find(items, (i) => i.layer === "desktop" && i.kind === "mcp")).toMatchObject({ name: "filesystem", readonly: false, keyPath: ["mcpServers", "filesystem"] });
    expect(items.some((i) => i.layer === "desktop" && i.name === "preferences")).toBe(false);
    const ext = items.filter((i) => i.kind === "extension");
    expect(ext).toHaveLength(1);
    expect(ext[0]).toMatchObject({ readonly: true, layer: "desktop", name: "ext-a", file: `${D}/extensions-installations.json`, detail: "1.0.0" });
    expect(ext[0].sources).toEqual([{ file: `${D}/Claude Extensions Settings/ext-a.json`, value: { isEnabled: true, userConfig: {} } }]);
  });

  it("merges each extension into one item labelled from its manifest", async () => {
    const id = "ant.dir.ant.anthropic.filesystem";
    const manifest = { name: "filesystem", display_name: "Filesystem", version: "2026.7.10", author: { name: "Anthropic" } };
    const files = {
      ...homeFiles(),
      [`${D}/extensions-installations.json`]: JSON.stringify({ extensions: { [id]: { id, version: "2026.7.10", manifest }, "ant.dir.x": { id: "ant.dir.x", manifest: { name: "x" } } } }),
      [`${D}/Claude Extensions Settings/${id}.json`]: JSON.stringify({ isEnabled: false, userConfig: { allowed_directories: ["/tmp"] } }),
      [`${D}/Claude Extensions Settings/orphan.json`]: JSON.stringify({ isEnabled: true }),
    };
    const ext = (await scan(files)).items.filter((i) => i.kind === "extension");
    expect(ext.map((i) => [i.name, i.detail ?? ""])).toEqual([["Filesystem", "2026.7.10 · Anthropic"], ["x", ""], ["ext-a", ""], ["orphan", ""]]);
    expect(ext[0].id).toContain(`:extension:${id}`);
    expect(ext[0].sources?.map((s) => s.value)).toEqual([{ isEnabled: false, userConfig: { allowed_directories: ["/tmp"] } }]);
    expect(ext[3]).toMatchObject({ file: `${D}/Claude Extensions Settings/orphan.json` });
    expect(ext[3].sources).toBeUndefined();
  });

  it("builds project items per layer", async () => {
    const { items } = await scan();
    const p = items.filter((i) => i.project === APP);
    expect(p.find((i) => i.name === "model")).toMatchObject({ layer: "project-shared", value: "opus" });
    expect(p.find((i) => i.name === "permissions")?.layer).toBe("project-local");
    expect(p.find((i) => i.kind === "mcp" && i.name === "shared")?.layer).toBe("project-shared");
    expect(p.find((i) => i.kind === "agent")).toMatchObject({ name: "planner", layer: "project-shared" });
    expect(p.find((i) => i.kind === "memory" && i.file === `${APP}/CLAUDE.local.md`)?.layer).toBe("project-local");
    expect(p.find((i) => i.kind === "memory" && i.file === `${APP}/packages/web/CLAUDE.md`)).toBeDefined();
    expect(p.some((i) => i.file.includes("node_modules"))).toBe(false);
  });

  it("builds readonly plugin-contributed items with fromPlugin", async () => {
    const { items } = await scan();
    const pl = items.filter((i) => i.layer === "plugin");
    expect(pl.map((i) => `${i.kind}:${i.name}`).sort()).toEqual(["agent:fixer", "command:fmt", "hook:PostToolUse:Edit|Write", "mcp:fmt-server", "skill:lint"].sort());
    expect(pl.every((i) => i.readonly && i.fromPlugin === "fmt@acme")).toBe(true);
  });

  it("has unique, stable ids", async () => {
    const a = (await scan()).items.map((i) => i.id);
    const b = (await scan()).items.map((i) => i.id);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(a.length);
    const model = (await scan()).items.find((i) => i.name === "model" && i.layer === "global")!;
    expect(model.id).toBe(`global::${H}/.claude/settings.json#model:setting:model`);
  });

  it("invalid frontmatter yields an item with error", async () => {
    const files = { ...homeFiles(), [`${H}/.claude/agents/bad.md`]: "---\nname: bad\nthis is not yaml\n---\nbody\n", [`${H}/.claude/agents/open.md`]: "---\nname: open\nbody\n" };
    const { items } = await scan(files);
    for (const n of ["bad", "open"]) {
      const i = items.find((x) => x.kind === "agent" && x.name === n)!;
      expect(i.error).toMatch(/^invalid-frontmatter: /);
    }
    expect(items.find((x) => x.name === "reviewer")?.error).toBeUndefined();
  });

  it("broken settings.json becomes an error item; others still present", async () => {
    const files = { ...homeFiles(), [`${H}/.claude/settings.json`]: '{ "model": ' };
    const { items } = await scan(files);
    const bad = items.find((i) => i.file === `${H}/.claude/settings.json`)!;
    expect(bad).toMatchObject({ kind: "setting", name: "settings.json" });
    expect(bad.error).toMatch(/^invalid-json/);
    expect(items.filter((i) => i.file === `${H}/.claude/settings.json` && i.kind !== "plugin-state")).toHaveLength(1);
    expect(items.some((i) => i.kind === "agent")).toBe(true);
    expect(items.some((i) => i.layer === "project-shared" && i.name === "model")).toBe(true);
  });

  it("a tracked project whose folder is gone is reported, not thrown", async () => {
    const { items, missingProjects } = await scan(homeFiles(), [APP, GONE]);
    expect(missingProjects).toEqual([GONE]);
    expect(items.some((i) => i.project === APP)).toBe(true);
    const host = createMemoryHost(homeFiles());
    const r = await buildModel(host, [{ path: `${GONE}/.claude/settings.json`, layer: "project-shared", project: GONE, mode: "json" }], []);
    expect(r).toEqual({ items: [], missingProjects: [GONE], plugins: [] });
  });

  it("handles non-object JSON and an empty tracked list", async () => {
    const host = createMemoryHost({ [`${H}/.claude/settings.json`]: "[1]" });
    const r = await buildModel(host, [{ path: `${H}/.claude/settings.json`, layer: "global", mode: "json" }]);
    expect(r.items[0].error).toMatch(/^invalid-json/);
    expect(await buildModel(host, [])).toEqual({ items: [], missingProjects: [], plugins: [] });
  });
});

describe("connectors and plugins", () => {
  const CJ = `${H}/.claude.json`;
  const IP = `${H}/.claude/plugins/cache/acme/fmt/1.0.0`;
  const SY = `${H}/.claude/plugins/synced`;
  const STRIPE = `${SY}/0b1c-id/7f2e-uuid`;
  const LINEAR = `${SY}/0b1c-id/9a8d-uuid`;
  const MARKET = `${SY}/5e6f-id/c3d4-uuid`;
  const json = (v: unknown) => JSON.stringify(v);
  const patch = (files: Record<string, string>, path: string, v: Record<string, unknown>) => {
    files[path] = json({ ...JSON.parse(files[path]), ...v });
    return files;
  };
  const connectors = () =>
    patch(homeFiles(), CJ, {
      claudeAiMcpEverConnected: ["claude.ai Gmail", "claude.ai Exa"],
      mcpNeedsAuthNoticed: ["claude.ai Exa", "resend", "plugin:design:linear"],
    });
  const synced = (): Record<string, string> => ({
    ...homeFiles(),
    [`${STRIPE}/.claude-plugin/plugin.json`]: json({ name: "stripe" }),
    [`${STRIPE}/.mcp.json`]: json({ mcpServers: { stripe: { type: "http", url: "https://mcp.stripe.example" } } }),
    [`${STRIPE}/skills/pay/SKILL.md`]: "---\nname: pay\ndescription: Pay\n---\nbody\n",
    [`${SY}/0b1c-id/7f2e-uuid.meta.json`]: json({ id: "7f2e-uuid" }),
    [`${LINEAR}/.claude-plugin/plugin.json`]: json({ name: "linear" }),
    [`${LINEAR}/.mcp.json`]: json({ mcpServers: { linear: { type: "http", url: "https://mcp.linear.example" } } }),
    [`${MARKET}/.claude-plugin/marketplace.json`]: json({ name: "market", plugins: [] }),
    [`${MARKET}/.claude-plugin/plugin.json`]: json({ name: "market" }),
    [`${MARKET}/.mcp.json`]: json({ mcpServers: { "market-server": { command: "m" } } }),
  });
  const withDisabledStripe = () => {
    const files = synced();
    const s = JSON.parse(files[`${H}/.claude/settings.json`]);
    s.enabledPlugins["stripe@synced"] = false;
    files[`${H}/.claude/settings.json`] = json(s);
    return files;
  };

  it("lists claude.ai connectors from the connected list", async () => {
    const { items } = await scan(connectors());
    const c = items.filter((i) => i.kind === "mcp" && i.file === CJ && i.name.startsWith("claude.ai "));
    expect(c.map((i) => [i.name, i.detail])).toEqual([
      ["claude.ai Gmail", "claude.ai connector"],
      ["claude.ai Exa", "claude.ai connector · needs sign-in"],
    ]);
    expect(c.every((i) => i.layer === "global" && i.readonly && !i.project)).toBe(true);
    expect(new Set(c.map((i) => i.id)).size).toBe(2);
    expect(JSON.stringify(c.map((i) => i.value))).not.toMatch(/https?:/);
    expect(items.some((i) => i.kind === "setting" && (i.name === "claudeAiMcpEverConnected" || i.name === "mcpNeedsAuthNoticed"))).toBe(false);
    expect(items.some((i) => i.name === "resend" || i.name === "plugin:design:linear")).toBe(false);
  });

  it("a missing, unparseable or connector-free ~/.claude.json yields no connector items", async () => {
    const none = (items: Item[]) => items.filter((i) => i.kind === "mcp" && i.name.startsWith("claude.ai "));
    const { [CJ]: _gone, ...noCj } = connectors();
    expect(none((await scan(noCj)).items)).toEqual([]);
    expect(none((await scan({ ...homeFiles(), [CJ]: '{"claudeAiMcpEverConnected": ["claude.ai Gmail"], ' })).items)).toEqual([]);
    expect(none((await scan(patch(homeFiles(), CJ, { claudeAiMcpEverConnected: "claude.ai Gmail" }))).items)).toEqual([]);
    expect(none((await scan()).items)).toEqual([]);
  });

  it("every connector gets an MCP access row in each project", async () => {
    const st = (await scan(connectors())).items.filter((i) => i.kind === "mcp-state" && i.project === APP);
    const rows = Object.fromEntries(st.map((i) => [i.name, i.value]));
    expect(rows["claude.ai Gmail"]).toEqual({ origin: "connector", enabled: true });
    expect(rows["claude.ai Exa"]).toEqual({ origin: "connector", enabled: true });
    expect(st.find((i) => i.name === "claude.ai Gmail")?.file).toBe(CJ);
  });

  it("reads inline mcpServers from plugin.json", async () => {
    const pj = `${IP}/.claude-plugin/plugin.json`;
    const inline = (await scan({ ...homeFiles(), [pj]: json({ name: "fmt", mcpServers: { inline: { command: "x" } } }) })).items;
    expect(inline.find((i) => i.kind === "mcp" && i.name === "inline")).toMatchObject({ layer: "plugin", file: pj, fromPlugin: "fmt@acme", readonly: true, keyPath: ["mcpServers", "inline"] });
    expect(inline.find((i) => i.name === "fmt-server")).toBeDefined();

    const byPath = (await scan({ ...homeFiles(), [pj]: json({ name: "fmt", mcpServers: "./servers.json" }), [`${IP}/servers.json`]: json({ mcpServers: { fromfile: { command: "y" } } }) })).items;
    expect(byPath.find((i) => i.kind === "mcp" && i.name === "fromfile")).toMatchObject({ file: `${IP}/servers.json`, fromPlugin: "fmt@acme", readonly: true });

    for (const bad of ["../outside.json", "./a/../../outside.json", `${H}/.claude/plugins/cache/acme/fmt/outside.json`]) {
      const files = { ...homeFiles(), [pj]: json({ name: "fmt", mcpServers: bad }), [`${H}/.claude/plugins/cache/acme/fmt/outside.json`]: json({ mcpServers: { escaped: { command: "z" } } }) };
      const host = createMemoryHost(files);
      const touched: string[] = [];
      const [stat, read] = [host.stat.bind(host), host.read.bind(host)];
      host.stat = (p) => (touched.push(p), stat(p));
      host.read = (p) => (touched.push(p), read(p));
      const { items } = await buildModel(host, await listTracked(host, [APP], true));
      expect(items.some((i) => i.name === "escaped")).toBe(false);
      expect(touched.some((p) => p.endsWith("/outside.json"))).toBe(false);
      expect(items.find((i) => i.name === "fmt-server")).toBeDefined();
    }
  });

  it("lists a server once when plugin.json points at the plugin's own .mcp.json", async () => {
    const pj = `${IP}/.claude-plugin/plugin.json`;
    const { items } = await scan({ ...homeFiles(), [pj]: json({ name: "fmt", mcpServers: "./.mcp.json" }) });
    expect(items.filter((i) => i.kind === "mcp" && i.name === "fmt-server")).toHaveLength(1);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it("never returns two items with the same id", async () => {
    const dup = { ...homeFiles(), [`${IP}/.claude-plugin/plugin.json`]: json({ name: "fmt", mcpServers: "./.mcp.json" }) };
    const host = createMemoryHost(dup);
    const tracked = await listTracked(host, [APP], true);
    const { items } = await buildModel(host, [...tracked, ...tracked]);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it("does not read plugin files through a symlink that points outside the plugin root", async () => {
    const pj = `${IP}/.claude-plugin/plugin.json`;
    const out = `${H}/elsewhere`;
    const files: Record<string, string> = { ...homeFiles(), [pj]: json({ name: "fmt", mcpServers: "./servers.json" }), [`${out}/servers.json`]: json({ mcpServers: { viaPath: { command: "a" } } }), [`${out}/mcp.json`]: json({ mcpServers: { viaMcp: { command: "b" } } }), [`${out}/SKILL.md`]: "---\nname: leaked\n---\nx" };
    delete files[`${IP}/.mcp.json`];
    const links = { [`${IP}/servers.json`]: `${out}/servers.json`, [`${IP}/.mcp.json`]: `${out}/mcp.json`, [`${IP}/skills/leak`]: `${out}` };
    const host = createMemoryHost(files, links);
    const { items } = await buildModel(host, await listTracked(host, [APP], true));
    for (const n of ["viaPath", "viaMcp", "leaked"]) expect(items.some((i) => i.name === n)).toBe(false);
  });

  it("still reads a plugin file that is a symlink to another file inside the root", async () => {
    const files: Record<string, string> = { ...homeFiles(), [`${IP}/real.json`]: json({ mcpServers: { inside: { command: "c" } } }) };
    delete files[`${IP}/.mcp.json`];
    const host = createMemoryHost(files, { [`${IP}/.mcp.json`]: `${IP}/real.json` });
    const { items } = await buildModel(host, await listTracked(host, [APP], true));
    expect(items.find((i) => i.name === "inside")).toMatchObject({ kind: "mcp", fromPlugin: "fmt@acme" });
  });

  it("an unparseable plugin.json yields a bad-json item and the scan continues", async () => {
    const pj = `${IP}/.claude-plugin/plugin.json`;
    const { items } = await scan({ ...synced(), [pj]: "{,", [`${LINEAR}/.claude-plugin/plugin.json`]: "{," });
    for (const f of [pj, `${LINEAR}/.claude-plugin/plugin.json`])
      expect(items.find((i) => i.file === f)).toMatchObject({ layer: "plugin", readonly: true, error: expect.stringMatching(/^invalid-json/) });
    expect(items.find((i) => i.name === "fmt-server")).toBeDefined();
    expect(items.find((i) => i.kind === "skill" && i.name === "lint")).toBeDefined();
    expect(items.find((i) => i.kind === "mcp" && i.name === "stripe")).toBeDefined();
    expect(items.some((i) => i.kind === "mcp" && i.name === "linear")).toBe(false);
    expect(items.some((i) => i.kind === "setting" && i.name === "model" && i.layer === "global")).toBe(true);
  });

  it("skips a synced folder that cannot be resolved and checks the others", async () => {
    const host = createMemoryHost({ ...synced(), [`${LINEAR}/.claude-plugin/plugin.json`]: "{," });
    const realpath = host.realpath;
    host.realpath = async (p) => {
      if (p === STRIPE) throw new Error(`ENOENT: ${p}`);
      return realpath(p);
    };
    const { items } = await buildModel(host, await listTracked(host, [APP], true));
    expect(items.find((i) => i.file === `${LINEAR}/.claude-plugin/plugin.json`)?.error).toMatch(/^invalid-json/);
    expect(items.some((i) => i.file === SY && i.error)).toBe(false);
  });

  it("reports an empty synced plugin.json", async () => {
    const pj = `${LINEAR}/.claude-plugin/plugin.json`;
    const { items } = await scan({ ...synced(), [pj]: "" });
    expect(items.find((i) => i.file === pj)?.error).toMatch(/^invalid-json/);
  });

  it("scans synced plugins, whole marketplace checkouts included", async () => {
    const { items } = await scan(synced());
    expect(items.find((i) => i.kind === "mcp" && i.name === "stripe")).toMatchObject({ layer: "plugin", fromPlugin: "stripe@synced", readonly: true, file: `${STRIPE}/.mcp.json` });
    expect(items.find((i) => i.kind === "skill" && i.name === "pay")?.fromPlugin).toBe("stripe@synced");
    expect(items.find((i) => i.kind === "mcp" && i.name === "linear")?.fromPlugin).toBe("linear@synced");
    expect(items.find((i) => i.kind === "mcp" && i.name === "market-server")?.fromPlugin).toBe("market@synced");
  });

  it("marks servers of disabled plugins as disabled", async () => {
    const { items } = await scan(withDisabledStripe());
    expect(items.find((i) => i.kind === "mcp" && i.name === "stripe")?.disabled).toBe(true);
    expect(items.find((i) => i.kind === "skill" && i.name === "pay")?.disabled).toBe(true);
    expect(items.find((i) => i.kind === "mcp" && i.name === "linear")?.disabled).toBeUndefined();
    expect(items.find((i) => i.kind === "mcp" && i.name === "fmt-server")?.disabled).toBeUndefined();
  });

  it("adds plugin and managed servers to MCP access", async () => {
    const files = withDisabledStripe();
    patch(files, CJ, { projects: { ...JSON.parse(files[CJ]).projects, [APP]: { disabledMcpServers: ["plugin:linear:linear"] } } });
    files[`${H}/work/empty/README`] = "x";
    const st = (await scan(files, [APP, `${H}/work/empty`])).items.filter((i) => i.kind === "mcp-state");
    const rows = (p: string) => Object.fromEntries(st.filter((i) => i.project === p).map((i) => [i.name, i.value]));
    const app = rows(APP);
    expect(app["plugin:fmt:fmt-server"]).toEqual({ origin: "plugin", enabled: true });
    expect(app["plugin:linear:linear"]).toEqual({ origin: "plugin", enabled: false });
    expect(app.corp).toEqual({ origin: "managed", enabled: true, locked: "Set by your organization" });
    expect(Object.keys(app).some((n) => n.includes("stripe"))).toBe(false);
    const empty = rows(`${H}/work/empty`);
    expect(empty["plugin:fmt:fmt-server"]).toEqual({ origin: "plugin", enabled: true, localLocked: "Open this project in Claude Code once first" });
    expect(empty.corp).toEqual({ origin: "managed", enabled: true, locked: "Set by your organization" });
  });
});

describe("plugin components", () => {
  const ROOT = `${H}/.claude/plugins/synced/acc/one`;
  const json = (v: unknown) => JSON.stringify(v);
  const md = (name: string) => `---\nname: ${name}\n---\nbody\n`;
  const plugin = (manifest: Record<string, unknown>, files: Record<string, string> = {}): Record<string, string> => ({
    ...homeFiles(),
    [`${ROOT}/.claude-plugin/plugin.json`]: json({ name: "ui", ...manifest }),
    ...Object.fromEntries(Object.entries(files).map(([f, v]) => [`${ROOT}/${f}`, v])),
  });
  const mine = (items: Item[]) => items.filter((i) => i.fromPlugin === "ui@synced");
  const names = (items: Item[]) => mine(items).map((i) => `${i.kind}:${i.name}`).sort();

  it("reads components at custom paths", async () => {
    const files = plugin(
      { skills: ["./ui"], agents: "./helpers/rev.md", commands: ["./cmds"], hooks: { Stop: [{ hooks: [] }] } },
      { "ui/SKILL.md": md("look"), "helpers/rev.md": md("rev"), "cmds/go.md": "Go\n" },
    );
    const { items, plugins } = await scan(files);
    expect(names(items)).toEqual(["agent:rev", "command:go", "hook:Stop", "skill:look"]);
    expect(mine(items).every((i) => i.layer === "plugin" && i.readonly)).toBe(true);
    expect(plugins.map((p) => p.id)).toContain("ui@synced");
  });

  it("a skills path may be a folder of skill folders", async () => {
    const files = plugin({ skills: "./extra" }, { "extra/one/SKILL.md": md("one"), "skills/two/SKILL.md": md("two") });
    expect(names((await scan(files)).items)).toEqual(["skill:one", "skill:two"]);
  });

  it("the plugin root itself may be a skill", async () => {
    const files = plugin({ skills: "./" }, { "SKILL.md": md("root") });
    expect(names((await scan(files)).items)).toEqual(["skill:root"]);
  });

  it("hooks may be a file path", async () => {
    const hooks = (event: string) => json({ hooks: { [event]: [{ hooks: [] }] } });
    const other = plugin({ hooks: "./h.json" }, { "h.json": hooks("Stop"), "hooks/hooks.json": hooks("PreCompact") });
    expect(names((await scan(other)).items)).toEqual(["hook:PreCompact", "hook:Stop"]);
    const same = plugin({ hooks: "./hooks/hooks.json" }, { "hooks/hooks.json": hooks("Stop") });
    expect(names((await scan(same)).items)).toEqual(["hook:Stop"]);
  });

  it("a file reached twice counts once", async () => {
    const files = plugin({ skills: ["./skills", "./skills/two"] }, { "skills/two/SKILL.md": md("two") });
    expect(names((await scan(files)).items)).toEqual(["skill:two"]);
  });

  it("component paths stay inside the root", async () => {
    const out = `${H}/elsewhere`;
    const files = {
      ...plugin({ skills: ["../other", "/etc", "./link"], agents: "./agent.md", commands: "./link", hooks: "../other/h.json" }),
      [`${H}/.claude/plugins/synced/acc/other/SKILL.md`]: md("sibling"),
      [`${H}/.claude/plugins/synced/acc/other/h.json`]: json({ hooks: { Stop: [{ hooks: [] }] } }),
      "/etc/SKILL.md": md("etc"),
      [`${out}/SKILL.md`]: md("linked"),
      [`${out}/a.md`]: md("agent"),
    };
    const host = createMemoryHost(files, { [`${ROOT}/link`]: out, [`${ROOT}/agent.md`]: `${out}/a.md` });
    const listed: string[] = [];
    const list = host.list.bind(host);
    host.list = (p) => (listed.push(p), list(p));
    const { items } = await buildModel(host, await listTracked(host, [APP], true));
    expect(mine(items)).toEqual([]);
    expect(listed.some((p) => p === `${ROOT}/link` || p === out || p === "/etc")).toBe(false);
  });

  it("declared commands and agents replace the default folders, skills add to theirs", async () => {
    const files = plugin(
      { commands: "./cmds", agents: ["./helpers/rev.md"], skills: "./extra" },
      { "cmds/go.md": "Go\n", "commands/old.md": "Old\n", "helpers/rev.md": md("rev"), "agents/old.md": md("old"), "extra/one/SKILL.md": md("one"), "skills/two/SKILL.md": md("two") },
    );
    expect(names((await scan(files)).items)).toEqual(["agent:rev", "command:go", "skill:one", "skill:two"]);
  });

  it("agents and skills are declared as files and folders respectively", async () => {
    const files = plugin({ agents: "./helpers", skills: "./notes/loose.md" }, { "helpers/rev.md": md("rev"), "notes/loose.md": md("loose") });
    expect(names((await scan(files)).items)).toEqual([]);
  });

  it("hooks and mcpServers take a list of paths and inline objects", async () => {
    const stop = { Stop: [{ hooks: [] }] };
    const files = plugin(
      { hooks: ["./h.json", stop, stop], mcpServers: ["./m.json", { two: { command: "b" } }] },
      { "h.json": json({ hooks: { PreCompact: [{ hooks: [] }] } }), "hooks/hooks.json": json({ hooks: { SessionStart: [{ hooks: [] }] } }), "m.json": json({ mcpServers: { one: { command: "a" } } }), ".mcp.json": json({ mcpServers: { std: { command: "c" } } }) },
    );
    expect(names((await scan(files)).items)).toEqual(["hook:PreCompact", "hook:SessionStart", "hook:Stop", "hook:Stop", "mcp:one", "mcp:std", "mcp:two"]);
  });

  it("finds a missing script of a hook declared outside hooks.json", async () => {
    const host = createMemoryHost(plugin({ hooks: { Stop: [{ hooks: [{ type: "command", command: "${CLAUDE_PLUGIN_ROOT}/gone.sh" }] }] } }));
    const { items } = await buildModel(host, []);
    expect((await hookMissingScript.run(mine(items), host)).map((f) => f.message)).toEqual([`Hook script not found: ${ROOT}/gone.sh`]);
  });

  const EMPTY = `${H}/work/empty`;
  const server = (id: string, extra: Partial<Plugin>): Plugin => ({ id, source: "marketplace", enabled: true, installPath: ROOT, ...extra });
  const rows = async (files: Record<string, string>, plugins: Plugin[]) => {
    const host = createMemoryHost({ ...files, [`${ROOT}/.mcp.json`]: json({ mcpServers: { srv: { command: "s" } } }), [`${EMPTY}/README`]: "x" });
    const { items } = await buildModel(host, await listTracked(host, [APP, EMPTY], true), plugins);
    return items.filter((i) => i.kind === "mcp-state" && i.name === "plugin:ck:srv").map((i) => i.project);
  };

  it("a project-only plugin serves only its project", async () => {
    expect(await rows(homeFiles(), [server("ck@m", { projects: [APP], enabledIn: [APP] })])).toEqual([APP]);
  });

  it("a project's enabledPlugins overrides the user state in MCP access", async () => {
    const files = { ...homeFiles(), [`${APP}/.claude/settings.local.json`]: json({ enabledPlugins: { "ck@m": true } }) };
    expect(await rows(files, [server("ck@m", { enabled: false })])).toEqual([APP]);
  });
});

describe("invalid keyed files", () => {
  it("an unparsable keyed file is read-only, a plain one stays editable", async () => {
    const host = createMemoryHost({ ...homeFiles(), "/Users/exo/.claude.json": "{,", [`${APP}/.mcp.json`]: "{," });
    const r = await buildModel(host, await listTracked(host, [APP], true));
    const cj = r.items.find((i) => i.file === "/Users/exo/.claude.json");
    expect(cj?.error).toMatch(/^invalid-json/);
    expect(cj?.readonly).toBe(true);
    const mcp = r.items.find((i) => i.file === `${APP}/.mcp.json`);
    expect(mcp?.error).toMatch(/^invalid-json/);
    expect(mcp?.readonly).toBe(false);
  });
});

describe("per-project plugin state", () => {
  const EMPTY = `${H}/work/empty`;
  const LOCAL = `${APP}/.claude/settings.local.json`;
  const plugin = (id: string, enabled: boolean, more: Partial<Plugin> = {}): Plugin => ({ id, source: "marketplace", enabled, ...more });
  const run = async () => {
    const host = createMemoryHost({
      ...homeFiles(),
      [`${EMPTY}/README`]: "x",
      [LOCAL]: JSON.stringify({ enabledPlugins: { "a@m": false } }),
      "/Library/Application Support/ClaudeCode/managed-settings.json": JSON.stringify({ enabledPlugins: { "corp@m": true } }),
    });
    const plugins = [plugin("a@m", true), plugin("corp@m", false), plugin("there@m", true, { projects: [EMPTY], enabledIn: [EMPTY] })];
    const { items } = await buildModel(host, await listTracked(host, [APP, EMPTY, GONE], true), plugins);
    return items.filter((i) => i.kind === "plugin-state");
  };
  const of = (items: Item[], project: string) => items.filter((i) => i.project === project).map((i) => [i.name, i.value, !!i.disabled]);

  it("says whether each applicable plugin is on in each project, locked when managed", async () => {
    const st = await run();
    const managed = { enabled: true, locked: "Set by your organization" };
    expect(of(st, APP)).toEqual([["a@m", { enabled: false }, true], ["corp@m", managed, false]]);
    expect(of(st, EMPTY)).toEqual([["a@m", { enabled: true }, false], ["corp@m", managed, false], ["there@m", { enabled: true }, false]]);
    expect(of(st, GONE)).toEqual([]);
  });

  it("points at the project's local settings, where a toggle is written", async () => {
    expect((await run()).find((i) => i.project === APP)).toEqual({
      id: `project-local:${APP}:${LOCAL}#enabledPlugins.a@m:plugin-state:a@m`,
      kind: "plugin-state", name: "a@m", layer: "project-local", project: APP, file: LOCAL, value: { enabled: false }, readonly: false, disabled: true,
    });
  });
});

describe("global plugin state", () => {
  const GS = `${H}/.claude/settings.json`;
  const plugin = (id: string, enabled: boolean, more: Partial<Plugin> = {}): Plugin => ({ id, source: "marketplace", enabled, ...more });
  const globals = async (files: Record<string, string>, plugins: Plugin[]) => {
    const host = createMemoryHost({ ...homeFiles(), ...files });
    const { items } = await buildModel(host, await listTracked(host, [APP], true), plugins);
    return items.filter((i) => i.kind === "plugin-state" && i.layer === "global");
  };

  it("has one item per user-installed plugin, with or without an enabledPlugins entry", async () => {
    const st = await globals({}, [plugin("a@synced", true), plugin("b@m", false), plugin("p@m", true, { projects: [APP] })]);
    expect(st).toEqual([
      { id: `global::${GS}#enabledPlugins.a@synced:plugin-state:a@synced`, kind: "plugin-state", name: "a@synced", layer: "global", file: GS, value: { enabled: true }, readonly: false },
      { id: `global::${GS}#enabledPlugins.b@m:plugin-state:b@m`, kind: "plugin-state", name: "b@m", layer: "global", file: GS, value: { enabled: false }, readonly: false, disabled: true },
    ]);
  });

  it("still emits a state when settings.json is invalid JSON", async () => {
    const st = await globals({ [GS]: '{ "model": ' }, [plugin("a@m", true)]);
    expect(st.map((i) => i.name)).toEqual(["a@m"]);
  });

  it("is locked when managed settings name the plugin", async () => {
    const managed = { "/Library/Application Support/ClaudeCode/managed-settings.json": JSON.stringify({ enabledPlugins: { "c@m": true } }) };
    const [c] = await globals(managed, [plugin("c@m", true)]);
    expect(c.value).toEqual({ enabled: true, locked: "Set by your organization" });
  });
});

describe("per-project plugin state that cannot be changed", () => {
  const LOCAL = `${APP}/.claude/settings.local.json`;
  const plugin = (id: string, enabled: boolean): Plugin => ({ id, source: "marketplace", enabled });
  const enabledPlugins = (v: Record<string, boolean>) => JSON.stringify({ enabledPlugins: v });
  const states = async (files: Record<string, string>, projects: string[], plugins: Plugin[]) => {
    const host = createMemoryHost({ ...homeFiles(), ...files });
    const { items } = await buildModel(host, await listTracked(host, projects, true), plugins);
    return items.filter((i) => i.kind === "plugin-state" && i.project).map((i) => [i.project, i.name, i.value]);
  };

  it("lets server-managed settings lock a plugin and decide it over local and managed-file entries", async () => {
    const files = {
      [`${H}/.claude/remote-settings.json`]: enabledPlugins({ "a@m": false, "b@m": true }),
      "/Library/Application Support/ClaudeCode/managed-settings.json": enabledPlugins({ "b@m": false }),
      [LOCAL]: enabledPlugins({ "a@m": true, "b@m": false }),
    };
    const locked = "Set by your organization";
    expect(await states(files, [APP], [plugin("a@m", true), plugin("b@m", false)])).toEqual([
      [APP, "a@m", { enabled: false, locked }],
      [APP, "b@m", { enabled: true, locked }],
    ]);
  });

  it("locks every plugin in the home folder, whose local settings every folder under it shares", async () => {
    expect(await states({}, [H, APP], [plugin("a@m", true)])).toEqual([
      [H, "a@m", { enabled: true, locked: "The home folder's local settings are not a per-project override" }],
      [APP, "a@m", { enabled: true }],
    ]);
  });
});

describe("plugins a project names but this machine lacks", () => {
  const enabledPlugins = JSON.stringify({ enabledPlugins: { "have@m": true, "lack@m": true } });
  const files = (root: string) => ({ [`${root}/.claude/settings.json`]: enabledPlugins, [`${root}/.claude/settings.local.json`]: enabledPlugins });
  const missing = async (projects: string[], plugins: Plugin[]) => {
    const host = createMemoryHost({ ...homeFiles(), ...files(H), ...files(APP) });
    const { items } = await buildModel(host, await listTracked(host, projects, true), plugins);
    return items.filter((i) => i.missing).map((i) => [i.project, i.layer, i.name]);
  };
  const have: Plugin = { id: "have@m", source: "marketplace", enabled: true };

  it("marks only project entries, never global ones or the home folder's", async () => {
    expect(await missing([H, APP], [have])).toEqual([
      [APP, "project-shared", "lack@m"],
      [APP, "project-local", "lack@m"],
    ]);
  });

  it("counts a plugin installed only for other projects as missing", async () => {
    const only = (project: string): Plugin => ({ ...have, id: "lack@m", projects: [project], enabledIn: [project] });
    expect(await missing([APP], [have, only(GONE)])).toEqual([
      [APP, "project-shared", "lack@m"],
      [APP, "project-local", "lack@m"],
    ]);
    expect(await missing([APP], [have, only(APP)])).toEqual([]);
  });

  it("marks nothing when the plugin list is empty", async () => {
    expect(await missing([APP], [])).toEqual([]);
  });
});

describe("skills synced from claude.ai", () => {
  const at = `${H}/.claude/skills/synced/acct-1`;
  const files = () => ({ ...homeFiles(), [`${at}/manifest.json`]: "{}", [`${at}/pdf/SKILL.md`]: "---\nname: pdf\ndescription: d\n---\nBody\n" });

  it("are listed read-only under the name Claude Code gives them", async () => {
    const { items } = await scan(files());
    const skill = find(items, (i) => i.kind === "skill" && i.name === "anthropic-skills:pdf")!;
    expect(skill).toMatchObject({ layer: "global", file: `${at}/pdf/SKILL.md`, readonly: true, detail: "claude.ai" });
  });

  it("are not tracked in history, since a sync rewrites them", async () => {
    const tracked = await listTracked(createMemoryHost(files()), [], false);
    expect(tracked.filter((t) => t.path.includes("/skills/synced/"))).toEqual([]);
  });
});

describe("per-project skill state", () => {
  const EMPTY = `${H}/work/empty`;
  const LOCAL = `${APP}/.claude/settings.local.json`;
  const md = (name: string) => `---\nname: ${name}\n---\nBody\n`;
  const overrides = (v: Record<string, string>) => JSON.stringify({ skillOverrides: v });
  const run = async (projects = [APP, EMPTY, GONE]) => {
    const host = createMemoryHost({
      ...homeFiles(),
      [`${EMPTY}/README`]: "x",
      [`${APP}/.claude/skills/mine/SKILL.md`]: md("mine"),
      [`${APP}/.claude/skills/deploy/SKILL.md`]: md("deploy"),
      [`${H}/.claude/skills/bad/SKILL.md`]: md("__proto__"),
      [`${H}/.claude/skills/synced/acct/pdf/SKILL.md`]: md("pdf"),
      [`${H}/.claude/plugins/synced/acc/one/.claude-plugin/plugin.json`]: JSON.stringify({ name: "ui" }),
      [`${H}/.claude/plugins/synced/acc/one/skills/paint/SKILL.md`]: md("paint"),
      "/Library/Application Support/ClaudeCode/managed-settings.json": overrides({ "anthropic-skills:pdf": "name-only" }),
      [LOCAL]: overrides({ deploy: "off" }),
    });
    const { items } = await buildModel(host, await listTracked(host, projects, true));
    return items;
  };
  const of = (items: Item[], project: string) =>
    items.filter((i) => i.kind === "skill-state" && i.project === project).map((i) => [i.name, i.value, !!i.disabled]).sort();

  it("lists each skill a live project loads once, never a plugin's, locked when managed", async () => {
    const items = await run();
    expect(items.some((i) => i.kind === "skill" && i.name === "paint" && i.fromPlugin)).toBe(true);
    const pdf = ["anthropic-skills:pdf", { mode: "name-only", locked: "Set by your organization" }, false];
    expect(of(items, APP)).toEqual([pdf, ["deploy", { mode: "off" }, true], ["mine", { mode: "on" }, false]]);
    expect(of(items, EMPTY)).toEqual([pdf, ["deploy", { mode: "on" }, false]]);
    expect(of(items, GONE)).toEqual([]);
  });

  it("points at the project's local settings, where a toggle is written", async () => {
    expect((await run()).find((i) => i.kind === "skill-state" && i.project === APP && i.name === "deploy")).toEqual({
      id: `project-local:${APP}:${LOCAL}#skillOverrides.deploy:skill-state:deploy`,
      kind: "skill-state", name: "deploy", layer: "project-local", project: APP, file: LOCAL, value: { mode: "off" }, readonly: false, disabled: true,
    });
  });

  it("locks every skill in the home folder, whose local settings every folder under it shares", async () => {
    const locks = of(await run([H]), H).map((s) => (s[1] as { locked?: string }).locked);
    expect(locks).toEqual(["Set by your organization", "The home folder's local settings are not a per-project override"]);
  });
});

describe("plugin manifest details", () => {
  const root = "/p/plug";
  const build = async (manifest: object) => {
    const host = createMemoryHost({ [`${root}/.claude-plugin/plugin.json`]: JSON.stringify(manifest) });
    const input: Plugin[] = [{ id: "plug@m", source: "marketplace", enabled: true, installPath: root }];
    return { input, plugins: (await buildModel(host, [], input)).plugins };
  };

  it("keeps the manifest's version, description and author on the plugin", async () => {
    const { input, plugins } = await build({ name: "plug", version: "1.2.0", description: "Lints.", author: { name: "Jane" } });
    expect(plugins[0]).toMatchObject({ version: "1.2.0", description: "Lints.", author: "Jane" });
    expect(input[0]).not.toHaveProperty("version");
  });

  it("accepts a string author and drops fields of the wrong type", async () => {
    const { plugins } = await build({ version: 2, author: "Jane" });
    expect(plugins[0].author).toBe("Jane");
    expect(plugins[0].version).toBeUndefined();
  });
});
