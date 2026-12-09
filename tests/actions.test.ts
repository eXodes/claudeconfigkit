import { afterEach, describe, expect, it, vi } from "vitest";
import { availableActions, CLI_TIMEOUT_MS, disabledDesktopServers, runAction, shellQuote } from "../src/lib/actions";
import { HistoryStore } from "../src/lib/history/store";
import type { Ctx } from "../src/lib/write";
import type { Item } from "../src/lib/scan/model";
import { canEdit } from "../src/lib/editable";
import { pluginStateItems } from "../src/lib/scan/plugin-state";
import { skillStateItems } from "../src/lib/scan/skill-state";
import type { Tracked } from "../src/lib/scan/tracked";
import { createMemoryHost } from "./support/memory-host";
import { CLAUDE_PROBE, claudeBin } from "../src/lib/platform/claude-bin";
import { trackedScope } from "../src/lib/scan/tracked";
import { applyRestore, planUndo } from "../src/lib/history/restore";

const H = "/Users/exo";
const CJ = `${H}/.claude.json`;
const DC = `${H}/Library/Application Support/Claude/claude_desktop_config.json`;
const STASH = `${H}/Library/Application Support/ClaudeConfigKit/desktop-mcp-disabled.json`;
const GS = `${H}/.claude/settings.json`;
const PRJ = "/work/app";

const item = (o: Partial<Item>): Item => ({
  id: "x", kind: "setting", name: "n", layer: "global", file: GS, value: null, readonly: false, ...o,
});
const BIN = "/usr/local/bin/claude";
const run = (cmd: string) => cmd.replace(/^claude /, `'${BIN}' `);
const setup = async (files: Record<string, string>, handlers = {}) => {
  const host = createMemoryHost(files, {}, { [CLAUDE_PROBE]: { stdout: `${BIN}\n`, stderr: "", code: 0 }, ...handlers });
  const ctx: Ctx = {
    host,
    store: await HistoryStore.open(host, "/app/history"),
    keyedUnits: (p) => (p === CJ ? [["mcpServers"], ["projects"]] : p === DC ? [["mcpServers"]] : undefined),
  };
  await claudeBin(host);
  host.execs.length = 0;
  return { host, ctx };
};
const json = (host: { files: Map<string, string> }, p: string) => JSON.parse(host.files.get(p)!);

const plugin = (layer: Item["layer"], on: boolean, project?: string): Item =>
  item({ kind: "plugin", name: "p@m", layer, ...(project ? { project } : {}), file: layer === "global" ? GS : `${PRJ}/.claude/settings.json`, keyPath: ["enabledPlugins", "p@m"], value: on });

describe("availableActions", () => {
  it("is empty for readonly, managed, plugin-provided, extension and error items", () => {
    expect(availableActions(plugin("global", true))).toContain("disable");
    expect(availableActions({ ...plugin("global", true), readonly: true })).toEqual([]);
    expect(availableActions(item({ kind: "mcp", layer: "managed", keyPath: ["mcpServers", "a"] }))).toEqual([]);
    expect(availableActions(item({ kind: "skill", fromPlugin: "p@m", file: "/x/skills/a/SKILL.md" }))).toEqual([]);
    expect(availableActions(item({ kind: "extension", layer: "desktop" }))).toEqual([]);
    expect(availableActions({ ...plugin("global", true), error: "bad" })).toEqual([]);
  });

  it("returns [] for UNVERIFIED routes: user/local mcp toggle is absent, agents have no off-switch", () => {
    const u = item({ kind: "mcp", file: CJ, keyPath: ["mcpServers", "a"] });
    expect(availableActions(u)).toEqual(["add", "remove"]);
    expect(availableActions(item({ kind: "agent", file: `${H}/.claude/agents/a.md` }))).toEqual(["remove"]);
    expect(availableActions(item({ kind: "setting" }))).toEqual([]);
  });
});

describe("plugins", () => {
  it("disable runs the scoped CLI and records drift as editor with the command as note", async () => {
    const cmd = "claude plugin disable --scope user -- 'p@m'";
    const { host, ctx } = await setup({ [GS]: '{"enabledPlugins":{"p@m":true}}\n' });
    const tracked: Tracked[] = [{ path: GS, layer: "global", mode: "json" }];
    await ctx.store.append({ source: "baseline", files: [{ path: GS, before: null, after: await ctx.store.put('{"enabledPlugins":{"p@m":true}}\n') }] });
    host.exec = async (c) => {
      host.execs.push(c);
      host.files.set(GS, '{"enabledPlugins":{"p@m":false}}\n');
      return { stdout: "", stderr: "", code: 0 };
    };
    const r = await runAction(ctx, plugin("global", true), "disable", undefined, tracked);
    expect(host.execs).toEqual([cmd].map(run));
    expect(r).toMatchObject({ ok: true, entry: { source: "editor", note: cmd } });
    expect((await ctx.store.entries())[0].note).toBe(cmd);
  });

  it("project scope uses --scope project and the project as cwd; project-local uses local", async () => {
    const { host, ctx } = await setup({});
    const cwds: (string | undefined)[] = [];
    host.exec = async (c, cwd) => (host.execs.push(c), cwds.push(cwd), { stdout: "", stderr: "", code: 0 });
    await runAction(ctx, plugin("project-shared", false, PRJ), "enable", undefined, []);
    await runAction(ctx, plugin("project-local", false, PRJ), "enable", undefined, []);
    expect(host.execs).toEqual(["claude plugin enable --scope project -- 'p@m'", "claude plugin enable --scope local -- 'p@m'"].map(run));
    expect(cwds).toEqual([PRJ, PRJ]);
  });

  it("non-zero exit fails with stderr and records nothing", async () => {
    const cmd = "claude plugin enable --scope user -- 'p@m'";
    const { ctx } = await setup({ [GS]: "{}" }, { [run(cmd)]: { stdout: "", stderr: "already enabled", code: 1 } });
    const r = await runAction(ctx, plugin("global", false), "enable", undefined, [{ path: GS, layer: "global", mode: "json" }]);
    expect(r).toEqual({ ok: false, reason: "io", message: "already enabled" });
    expect((await ctx.store.entries()).filter((e) => e.source === "editor")).toHaveLength(0);
  });

  it("add installs by input.name and remove uninstalls; add without name is invalid", async () => {
    const { host, ctx } = await setup({});
    expect(await runAction(ctx, plugin("global", true), "add", {}, [])).toMatchObject({ ok: false, reason: "invalid" });
    await runAction(ctx, plugin("global", true), "add", { name: "q@m" }, []);
    await runAction(ctx, plugin("global", true), "remove", undefined, []);
    expect(host.execs).toEqual(["claude plugin install --scope user -- 'q@m'", "claude plugin uninstall --scope user -y -- 'p@m'"].map(run));
  });

  it("shell-quotes names containing a quote and a space", async () => {
    expect(shellQuote("a b'c")).toBe(`'a b'\\''c'`);
    const { host, ctx } = await setup({});
    const r = await runAction(ctx, plugin("global", true), "add", { name: "x y'; rm -rf ~ #" }, []);
    expect(r).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.execs).toEqual([]);
  });
});

describe("a plugin a project names but this machine lacks", () => {
  const missing = (layer: Item["layer"], name = "p@m"): Item => ({ ...plugin(layer, true, PRJ), name, missing: true });

  it("offers install and nothing else", () => {
    expect(availableActions(missing("project-shared"))).toEqual(["install"]);
  });

  it("installs in the project at the scope of the file that names it", async () => {
    const { host, ctx } = await setup({});
    const cwds: (string | undefined)[] = [];
    host.exec = async (c, cwd) => (host.execs.push(c), cwds.push(cwd), { stdout: "", stderr: "", code: 0 });
    await runAction(ctx, missing("project-shared"), "install", undefined, []);
    await runAction(ctx, missing("project-local"), "install", undefined, []);
    expect(host.execs).toEqual(["claude plugin install --scope project -- 'p@m'", "claude plugin install --scope local -- 'p@m'"].map(run));
    expect(cwds).toEqual([PRJ, PRJ]);
  });

  it("offers nothing for synced, built-in or malformed ids, and runs nothing", async () => {
    const { host, ctx } = await setup({});
    for (const name of ["x@synced", "x@builtin", "-x@m", "x@m; rm -rf ~", "plain"]) {
      expect(availableActions(missing("project-shared", name))).toEqual([]);
      expect(await runAction(ctx, missing("project-shared", name), "install", undefined, [])).toMatchObject({ ok: false, reason: "invalid" });
    }
    expect(host.execs).toEqual([]);
  });

  it("offers nothing for an entry that turns the plugin off, and runs nothing", async () => {
    const { host, ctx } = await setup({});
    const off = { ...missing("project-shared"), value: false };
    expect(availableActions(off)).toEqual([]);
    expect(await runAction(ctx, off, "install", undefined, [])).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.execs).toEqual([]);
  });

  it("returns the CLI's message when the install fails", async () => {
    const cmd = "claude plugin install --scope project -- 'p@m'";
    const { ctx } = await setup({}, { [run(cmd)]: { stdout: "", stderr: 'Marketplace "m" not found', code: 1 } });
    expect(await runAction(ctx, missing("project-shared"), "install", undefined, [])).toEqual({ ok: false, reason: "io", message: 'Marketplace "m" not found' });
  });
});

describe("global plugin state", () => {
  const state = (enabled: boolean, more: Partial<Item> = {}) =>
    item({ kind: "plugin-state", name: "p@synced", layer: "global", value: { enabled }, ...(enabled ? {} : { disabled: true }), ...more });

  it("offers the opposite of the current state, nothing when locked or for a whole project", () => {
    expect(availableActions(state(true))).toEqual(["disable"]);
    expect(availableActions(state(false))).toEqual(["enable"]);
    expect(availableActions(state(true), true)).toEqual([]);
    expect(availableActions(state(true, { value: { enabled: true, locked: "Set by your organization" } }))).toEqual([]);
  });

  it("disable runs the user-scope CLI without a project", async () => {
    const cmd = "claude plugin disable --scope user -- 'p@synced'";
    const { host, ctx } = await setup({});
    const cwds: (string | undefined)[] = [];
    host.exec = async (c, cwd) => {
      host.execs.push(c);
      cwds.push(cwd);
      host.files.set(GS, '{"enabledPlugins":{"p@synced":false}}\n');
      return { stdout: "", stderr: "", code: 0 };
    };
    const r = await runAction(ctx, state(true), "disable", undefined, []);
    expect(host.execs).toEqual([run(cmd)]);
    expect(cwds).toEqual([undefined]);
    expect(r).toMatchObject({ ok: true, entry: { source: "editor", note: cmd, files: [{ path: GS }] } });
  });

  it("refuses an id that is not name@marketplace", async () => {
    const { host, ctx } = await setup({});
    expect(await runAction(ctx, state(true, { name: "plain" }), "disable", undefined, [])).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.execs).toEqual([]);
  });
});

describe("per-project plugin state", () => {
  const LOCAL = `${PRJ}/.claude/settings.local.json`;
  const state = (enabled: boolean, more: Partial<Item> = {}) =>
    item({ kind: "plugin-state", name: "a@synced", layer: "project-local", project: PRJ, file: LOCAL, value: { enabled }, ...more });

  it("offers the opposite of the current state only, nothing when locked, and is never editable", () => {
    expect(availableActions(state(true))).toEqual(["disable"]);
    expect(availableActions(state(false, { disabled: true }))).toEqual(["enable"]);
    expect(availableActions(state(true, { value: { enabled: true, locked: "Set by your organization" } }))).toEqual([]);
    expect(canEdit(state(true))).toBe(false);
  });

  it("runs nothing for the home folder", async () => {
    const [home] = pluginStateItems([], [H], [{ id: "a@synced", source: "synced", enabled: true }], H);
    expect(availableActions(home)).toEqual([]);
    const { host, ctx } = await setup({});
    expect(await runAction(ctx, home, "disable", undefined, [])).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.execs).toEqual([]);
  });

  it("disable runs the local-scope CLI in the project and records the file it wrote", async () => {
    const cmd = "claude plugin disable --scope local -- 'a@synced'";
    const { host, ctx } = await setup({});
    const cwds: (string | undefined)[] = [];
    host.exec = async (c, cwd) => {
      host.execs.push(c);
      cwds.push(cwd);
      host.files.set(LOCAL, '{"enabledPlugins":{"a@synced":false}}\n');
      return { stdout: "", stderr: "", code: 0 };
    };
    const r = await runAction(ctx, state(true), "disable", undefined, []);
    expect(host.execs).toEqual([run(cmd)]);
    expect(cwds).toEqual([PRJ]);
    expect(r).toMatchObject({ ok: true, entry: { source: "editor", note: cmd, files: [{ path: LOCAL }] } });
  });

  it("enable shows the CLI's message when it refuses", async () => {
    const cmd = "claude plugin enable --scope local -- 'a@synced'";
    const { ctx } = await setup({}, { [run(cmd)]: { stdout: "", stderr: "required by your organization", code: 1 } });
    expect(await runAction(ctx, state(false), "enable", undefined, [])).toEqual({ ok: false, reason: "io", message: "required by your organization" });
  });

  it("refuses an id that is not name@marketplace without running anything", async () => {
    const { host, ctx } = await setup({});
    for (const name of ["-a@m", "a@m; rm -rf ~", "plain"])
      expect(await runAction(ctx, state(true, { name }), "disable", undefined, [])).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.execs).toEqual([]);
  });
});

describe("skills, agents, commands", () => {
  it("disable patches skillOverrides in the layer's settings file, preserving other keys", async () => {
    const { host, ctx } = await setup({ [GS]: '{"theme":"x"}\n' });
    const i = item({ kind: "skill", name: "sk", file: `${H}/.claude/skills/sk/SKILL.md` });
    const r = await runAction(ctx, i, "disable");
    expect(r).toMatchObject({ ok: true, entry: { source: "editor" } });
    expect(json(host, GS)).toEqual({ theme: "x", skillOverrides: { sk: "off" } });
    await runAction(ctx, i, "enable");
    expect(json(host, GS).skillOverrides.sk).toBe("on");
    expect(host.execs).toEqual([]);
  });

  it("project skill writes the project's settings.json", async () => {
    const { host, ctx } = await setup({});
    const i = item({ kind: "skill", name: "sk", layer: "project-shared", project: PRJ, file: `${PRJ}/.claude/skills/sk/SKILL.md` });
    await runAction(ctx, i, "disable");
    expect(json(host, `${PRJ}/.claude/settings.json`)).toEqual({ skillOverrides: { sk: "off" } });
  });

  it("remove trashes the whole skill folder and records the removal", async () => {
    const f = `${H}/.claude/skills/sk/SKILL.md`;
    const { host, ctx } = await setup({ [f]: "# hi", [`${H}/.claude/skills/sk/ref.md`]: "r" });
    const r = await runAction(ctx, item({ kind: "skill", name: "sk", file: f }), "remove");
    expect(host.trashed).toEqual([`${H}/.claude/skills/sk`]);
    expect(host.files.has(f)).toBe(false);
    expect(r).toMatchObject({ ok: true, entry: { source: "editor", note: `removed ${H}/.claude/skills/sk`, files: [{ path: f, after: null }, { path: `${H}/.claude/skills/sk/ref.md`, after: null }] } });
  });

  it("remove of an agent trashes just the file", async () => {
    const f = `${H}/.claude/agents/a.md`;
    const { host, ctx } = await setup({ [f]: "x" });
    await runAction(ctx, item({ kind: "agent", name: "a", file: f }), "remove");
    expect(host.trashed).toEqual([f]);
  });

  it("enable on an agent is rejected", async () => {
    const { ctx } = await setup({});
    expect(await runAction(ctx, item({ kind: "agent", file: `${H}/.claude/agents/a.md` }), "enable")).toMatchObject({ ok: false, reason: "invalid" });
  });
});

describe("project .mcp.json servers", () => {
  const srv = item({ kind: "mcp", name: "s1", layer: "project-shared", project: PRJ, file: `${PRJ}/.mcp.json`, keyPath: ["mcpServers", "s1"], value: {} });
  const LS = `${PRJ}/.claude/settings.local.json`;

  it("disable adds to disabledMcpjsonServers and removes from enabled", async () => {
    const { host, ctx } = await setup({ [LS]: '{"enabledMcpjsonServers":["s1","s2"]}\n' });
    const r = await runAction(ctx, srv, "disable");
    expect(r.ok).toBe(true);
    expect(json(host, LS)).toEqual({ enabledMcpjsonServers: ["s2"], disabledMcpjsonServers: ["s1"] });
    expect(await ctx.store.entries()).toHaveLength(1);
  });

  it("enable is the mirror and a no-op when already enabled", async () => {
    const { host, ctx } = await setup({ [LS]: '{"disabledMcpjsonServers":["s1"]}\n' });
    await runAction(ctx, srv, "enable");
    expect(json(host, LS)).toEqual({ disabledMcpjsonServers: [], enabledMcpjsonServers: ["s1"] });
    expect(await runAction(ctx, srv, "enable")).toEqual({ ok: true, entry: null });
  });

  it("add and remove use the project-scoped CLI with quoted JSON", async () => {
    const { host, ctx } = await setup({});
    await runAction(ctx, srv, "add", { name: "it_s", json: '{"command":"x y\'z"}' }, []);
    await runAction(ctx, { ...srv, name: "-h" }, "remove", undefined, []);
    expect(host.execs).toEqual([`claude mcp add-json --scope project -- 'it_s' '{"command":"x y'\\''z"}'`, "claude mcp remove --scope project -- '-h'"].map(run));
  });

  it("add rejects option-like and quote/space names before running anything", async () => {
    const { host, ctx } = await setup({});
    for (const name of ["-h", "--scope", "a b", "it's", ""])
      expect(await runAction(ctx, srv, "add", { name, json: "{}" }, [])).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.execs).toEqual([]);
  });

  it("plugin add rejects leading dash and missing marketplace", async () => {
    const { host, ctx } = await setup({});
    for (const name of ["-x@m", "plain"])
      expect(await runAction(ctx, plugin("global", true), "add", { name }, [])).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.execs).toEqual([]);
  });

  it("CLI routes require tracked and run nothing without it", async () => {
    const { host, ctx } = await setup({});
    expect(await runAction(ctx, srv, "remove")).toMatchObject({ ok: false, reason: "invalid" });
    expect(await runAction(ctx, plugin("global", true), "disable")).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.execs).toEqual([]);
  });

  it("drift after a CLI run only covers files the command can touch", async () => {
    const { host, ctx } = await setup({ [GS]: "{}", [`${PRJ}/.mcp.json`]: "{}" });
    const tr: Tracked[] = [{ path: GS, layer: "global", mode: "json" }, { path: `${PRJ}/.mcp.json`, layer: "project-shared", project: PRJ, mode: "json" }];
    host.exec = async () => (host.files.set(GS, '{"x":1}'), host.files.set(`${PRJ}/.mcp.json`, '{"y":1}'), { stdout: "", stderr: "", code: 0 });
    const r = await runAction(ctx, srv, "remove", undefined, tr);
    expect(r).toMatchObject({ ok: true, entry: { files: [{ path: `${PRJ}/.mcp.json` }] } });
    expect((r as { entry: { files: unknown[] } }).entry.files).toHaveLength(1);
  });

  it("drift after a CLI run leaves unrelated deletions to drift detection", async () => {
    const { host, ctx } = await setup({ [GS]: "{}", [`${PRJ}/.mcp.json`]: "{}" });
    const tr: Tracked[] = [{ path: GS, layer: "global", mode: "json" }, { path: `${PRJ}/.mcp.json`, layer: "project-shared", project: PRJ, mode: "json" }];
    await ctx.store.append({ source: "baseline", files: [{ path: GS, before: null, after: await ctx.store.put("{}") }, { path: `${PRJ}/.mcp.json`, before: null, after: await ctx.store.put("{}") }] });
    host.files.delete(GS);
    host.exec = async () => (host.files.set(`${PRJ}/.mcp.json`, '{"y":1}'), { stdout: "", stderr: "", code: 0 });
    const r = await runAction(ctx, srv, "remove", undefined, [tr[1]]);
    expect((r as { entry: { files: { path: string }[] } }).entry.files.map((f) => f.path)).toEqual([`${PRJ}/.mcp.json`]);
  });

  it("records a project .mcp.json the command creates", async () => {
    const { host, ctx } = await setup({ [GS]: "{}" });
    host.exec = async () => (host.files.set(`${PRJ}/.mcp.json`, '{"mcpServers":{"a":{}}}'), { stdout: "", stderr: "", code: 0 });
    const r = await runAction(ctx, srv, "add", { name: "a", json: "{}" }, [{ path: GS, layer: "global", mode: "json" }]);
    expect(r).toMatchObject({ ok: true, entry: { source: "editor", files: [{ path: `${PRJ}/.mcp.json`, before: null }] } });
  });

  it("records a scope settings file and keyed ~/.claude.json units the command creates", async () => {
    const { host, ctx } = await setup({});
    host.exec = async () => (host.files.set(`${PRJ}/.claude/settings.local.json`, '{"enabledPlugins":{"p@m":true}}'), { stdout: "", stderr: "", code: 0 });
    const r = await runAction(ctx, plugin("project-local", false, PRJ), "enable", undefined, []);
    expect(r).toMatchObject({ ok: true, entry: { files: [{ path: `${PRJ}/.claude/settings.local.json`, before: null }] } });
    host.exec = async () => (host.files.set(CJ, '{"mcpServers":{"u":{}}}'), { stdout: "", stderr: "", code: 0 });
    const u = item({ kind: "mcp", name: "u", file: CJ, keyPath: ["mcpServers", "u"] });
    const r2 = await runAction(ctx, u, "add", { name: "u", json: "{}" }, []);
    expect(r2).toMatchObject({ ok: true, entry: { files: [{ path: CJ, keyPath: ["mcpServers"], before: null }] } });
  });

  it("add rejects non-object json", async () => {
    const { ctx } = await setup({});
    expect(await runAction(ctx, srv, "add", { name: "a", json: "[1]" }, [])).toMatchObject({ ok: false, reason: "invalid" });
  });
});

describe("user/local mcp", () => {
  it("remove uses --scope user or local with the project cwd; enable/disable refused", async () => {
    const { host, ctx } = await setup({});
    const cwds: (string | undefined)[] = [];
    host.exec = async (c, cwd) => (host.execs.push(c), cwds.push(cwd), { stdout: "", stderr: "", code: 0 });
    const user = item({ kind: "mcp", name: "u", file: CJ, keyPath: ["mcpServers", "u"] });
    const local = item({ kind: "mcp", name: "l", layer: "project-local", project: PRJ, file: CJ, keyPath: ["projects", PRJ, "mcpServers", "l"] });
    await runAction(ctx, user, "remove", undefined, []);
    await runAction(ctx, local, "remove", undefined, []);
    expect(host.execs).toEqual(["claude mcp remove --scope user -- 'u'", "claude mcp remove --scope local -- 'l'"].map(run));
    expect(cwds).toEqual([undefined, PRJ]);
    expect(await runAction(ctx, user, "disable")).toMatchObject({ ok: false, reason: "invalid" });
  });
});

describe("desktop mcp", () => {
  const live = (name: string, value: unknown): Item => item({ kind: "mcp", name, layer: "desktop", file: DC, keyPath: ["mcpServers", name], value });
  const cfg = '{\n  "preferences": {"a":1},\n  "mcpServers": {"a": {"command":"x"}, "b": {"command":"y"}}\n}\n';

  it("remove deletes only that key path", async () => {
    const { host, ctx } = await setup({ [DC]: cfg });
    const r = await runAction(ctx, live("a", { command: "x" }), "remove");
    expect(r).toMatchObject({ ok: true, message: "Restart Claude Desktop to apply" });
    expect(json(host, DC)).toEqual({ preferences: { a: 1 }, mcpServers: { b: { command: "y" } } });
    expect(host.files.has(STASH)).toBe(false);
  });

  it("disable stashes the entry; disabledDesktopServers lists it; enable restores and clears it", async () => {
    const { host, ctx } = await setup({ [DC]: cfg });
    const r = await runAction(ctx, live("a", { command: "x" }), "disable");
    expect(r).toMatchObject({ ok: true, message: "Restart Claude Desktop to apply" });
    expect(json(host, DC).mcpServers).toEqual({ b: { command: "y" } });
    expect(json(host, STASH)).toEqual({ a: { command: "x" } });
    const [d] = await disabledDesktopServers(host);
    expect(d).toMatchObject({ kind: "mcp", name: "a", layer: "desktop", readonly: false, disabled: true, value: { command: "x" } });
    expect(availableActions(d)).toEqual(["enable", "remove"]);
    expect(await runAction(ctx, d, "enable")).toMatchObject({ ok: true });
    expect(json(host, DC).mcpServers).toEqual({ b: { command: "y" }, a: { command: "x" } });
    expect(json(host, STASH)).toEqual({});
    expect(await disabledDesktopServers(host)).toEqual([]);
  });

  it("disable refuses to overwrite an existing stash entry", async () => {
    const { host, ctx } = await setup({ [DC]: cfg, [STASH]: '{"a":{"command":"orig"}}' });
    const r = await runAction(ctx, live("a", { command: "x" }), "disable");
    expect(r).toMatchObject({ ok: false, reason: "conflict" });
    expect(json(host, STASH)).toEqual({ a: { command: "orig" } });
    expect(json(host, DC).mcpServers.a).toEqual({ command: "x" });
  });

  it("stash writes go through tmp + rename", async () => {
    const { host, ctx } = await setup({ [DC]: cfg });
    const writes: string[] = [];
    const w = host.write;
    host.write = async (p, d) => (writes.push(p), w(p, d));
    await runAction(ctx, live("a", { command: "x" }), "disable");
    expect(writes).toContain(`${STASH}.tmp`);
    expect(writes).not.toContain(STASH);
    expect(host.files.has(`${STASH}.tmp`)).toBe(false);
  });

  it("a corrupt stash surfaces as one error item and blocks disable", async () => {
    const { host, ctx } = await setup({ [DC]: cfg, [STASH]: "{oops" });
    const items = await disabledDesktopServers(host);
    expect(items).toHaveLength(1);
    expect(items[0].error).toBeTruthy();
    expect(availableActions(items[0])).toEqual([]);
    expect(await runAction(ctx, live("a", { command: "x" }), "disable")).toMatchObject({ ok: false, reason: "io" });
  });

  it("a failed config write rolls the stash back", async () => {
    const { host, ctx } = await setup({ [DC]: cfg });
    const r = await runAction(ctx, live("a", { command: "changed" }), "disable");
    expect(r).toMatchObject({ ok: false, reason: "conflict" });
    expect(json(host, STASH)).toEqual({});
  });

  it("add writes input.json under mcpServers; remove of a disabled server only clears the stash", async () => {
    const { host, ctx } = await setup({ [DC]: cfg, [STASH]: '{"z":{"command":"q"}}' });
    await runAction(ctx, live("a", {}), "add", { name: "n", json: '{"command":"n"}' });
    expect(json(host, DC).mcpServers.n).toEqual({ command: "n" });
    const [d] = await disabledDesktopServers(host);
    expect(await runAction(ctx, d, "remove")).toEqual({ ok: true, entry: null, message: '{"command":"q"}' });
    expect(json(host, STASH)).toEqual({});
  });
});

describe("claude CLI", () => {
  afterEach(() => vi.useRealTimers());
  const MISSING = "Couldn't find the claude command. Install Claude Code or add it to your PATH.";

  it("passes a timeout and reports a timed-out command without recording", async () => {
    const { host, ctx } = await setup({ [GS]: "{}" });
    const opts: unknown[] = [];
    host.exec = async (_c, _w, o) => (opts.push(o), { stdout: "", stderr: "", code: null, timedOut: true });
    const r = await runAction(ctx, plugin("global", false), "enable", undefined, [{ path: GS, layer: "global", mode: "json" }]);
    expect(r).toEqual({ ok: false, reason: "io", message: "The claude command timed out" });
    expect(opts).toEqual([{ timeout: 120000 }]);
    expect((await ctx.store.entries()).filter((e) => e.source === "editor")).toHaveLength(0);
  });

  it("gives up on a command that never returns", async () => {
    vi.useFakeTimers();
    const { host, ctx } = await setup({});
    host.exec = () => new Promise(() => {});
    const r = runAction(ctx, plugin("global", false), "enable", undefined, []);
    await vi.advanceTimersByTimeAsync(CLI_TIMEOUT_MS + 5000);
    expect(await r).toEqual({ ok: false, reason: "io", message: "The claude command timed out" });
  });

  it("resolves the binary once from a login shell and runs it by absolute path", async () => {
    const host = createMemoryHost({}, {}, { [CLAUDE_PROBE]: { stdout: "banner\n/Users/exo/bin/claude\n", stderr: "", code: 0 } });
    const ctx: Ctx = { host, store: await HistoryStore.open(host, "/app/history") };
    await runAction(ctx, plugin("global", false), "enable", undefined, []);
    await runAction(ctx, plugin("global", true), "disable", undefined, []);
    expect(host.execs).toEqual([CLAUDE_PROBE, "'/Users/exo/bin/claude' plugin enable --scope user -- 'p@m'", "'/Users/exo/bin/claude' plugin disable --scope user -- 'p@m'"]);
  });

  it("falls back to the first existing install location", async () => {
    const host = createMemoryHost({ "/opt/homebrew/bin/claude": "", [`${H}/.claude/local/claude`]: "" }, {}, { [CLAUDE_PROBE]: { stdout: "", stderr: "", code: 1 } });
    const ctx: Ctx = { host, store: await HistoryStore.open(host, "/app/history") };
    await runAction(ctx, plugin("global", false), "enable", undefined, []);
    expect(host.execs.at(-1)).toBe("'/opt/homebrew/bin/claude' plugin enable --scope user -- 'p@m'");
  });

  it("explains a missing binary instead of running anything", async () => {
    const host = createMemoryHost({}, {}, { [CLAUDE_PROBE]: { stdout: "", stderr: "", code: 1 } });
    const ctx: Ctx = { host, store: await HistoryStore.open(host, "/app/history") };
    expect(await runAction(ctx, plugin("global", false), "enable", undefined, [])).toEqual({ ok: false, reason: "io", message: MISSING });
    expect(host.execs).toEqual([CLAUDE_PROBE]);
  });

  it("explains exit 127", async () => {
    const cmd = "claude plugin enable --scope user -- 'p@m'";
    const { ctx } = await setup({}, { [run(cmd)]: { stdout: "", stderr: "zsh: command not found", code: 127 } });
    expect(await runAction(ctx, plugin("global", false), "enable", undefined, [])).toEqual({ ok: false, reason: "io", message: MISSING });
  });
});

describe("project MCP and connector toggles", () => {
  const cj = (proj: Record<string, unknown>) =>
    JSON.stringify({ numStartups: 3, oauthAccount: { emailAddress: "a@b" }, mcpServers: { u: { command: "u" } }, projects: { [PRJ]: { lastCost: 1, ...proj }, "/other": { disabledMcpServers: ["u"] } } }, null, 2) + "\n";
  const open = async (files: Record<string, string>) => {
    const host = createMemoryHost(files);
    const ctx: Ctx = { host, store: await HistoryStore.open(host, "/app/history"), keyedUnits: trackedScope(H, [PRJ], false).keyedUnits, tracks: trackedScope(H, [PRJ], false).tracks };
    return { host, ctx };
  };
  const state = (name: string, origin: string, enabled: boolean) =>
    item({ kind: "mcp-state", name, layer: "project-local", project: PRJ, file: origin === "project" ? `${PRJ}/.mcp.json` : CJ, value: { origin, enabled } });
  const { projects: _p, ...rest } = JSON.parse(cj({}));

  it("offers the opposite of the current state only, and nothing when locked", () => {
    expect(availableActions(state("u", "user", true))).toEqual(["disable"]);
    expect(availableActions(state("claude.ai Gmail", "connector", false))).toEqual(["enable"]);
    expect(availableActions({ ...state("u", "user", true), value: { origin: "user", enabled: true, locked: "x" } })).toEqual([]);
    expect(availableActions({ ...state("u", "user", true), value: { origin: "user", enabled: false, localLocked: "x" } })).toEqual([]);
  });

  it("managed MCP access rows offer no actions", () => {
    expect(availableActions({ ...state("corp", "managed", true), value: { origin: "managed", enabled: true, locked: "Set by your organization" } })).toEqual([]);
  });

  it("plugin MCP access rows toggle through the connector route", async () => {
    const name = "plugin:fmt:fmt-server";
    expect(availableActions(state(name, "plugin", true))).toEqual(["disable"]);
    expect(availableActions(state(name, "plugin", false))).toEqual(["enable"]);
    const { host, ctx } = await open({ [CJ]: cj({ enabledMcpServers: [name] }) });
    expect(await runAction(ctx, state(name, "plugin", true), "disable")).toMatchObject({ ok: true, entry: { source: "editor" } });
    expect(json(host, CJ).projects[PRJ]).toEqual({ lastCost: 1, enabledMcpServers: [], disabledMcpServers: [name] });
    expect(host.execs).toEqual([]);
  });

  it("refuses to create a projects entry ~/.claude.json does not have", async () => {
    const text = JSON.stringify({ projects: { "/other": {} } });
    const { host, ctx } = await open({ [CJ]: text });
    expect(await runAction(ctx, state("u", "user", true), "disable")).toEqual({ ok: false, reason: "invalid", message: "Open this project in Claude Code once first" });
    expect(host.files.get(CJ)).toBe(text);
    expect(await ctx.store.entries()).toHaveLength(0);
  });

  it("disable adds to disabledMcpServers, drops from enabledMcpServers and touches nothing else", async () => {
    const { host, ctx } = await open({ [CJ]: cj({ enabledMcpServers: ["u", "x"] }) });
    const r = await runAction(ctx, state("u", "user", true), "disable");
    expect(r).toMatchObject({ ok: true, entry: { source: "editor" } });
    const after = json(host, CJ);
    expect(after.projects[PRJ]).toEqual({ lastCost: 1, enabledMcpServers: ["x"], disabledMcpServers: ["u"] });
    expect(after.projects["/other"]).toEqual({ disabledMcpServers: ["u"] });
    const { projects, ...top } = after;
    expect(top).toEqual(rest);
    const files = (r as { entry: { files: { keyPath: string[] }[] } }).entry.files.map((f) => f.keyPath);
    expect(files).toEqual([["projects", PRJ, "disabledMcpServers"], ["projects", PRJ, "enabledMcpServers"]]);
    expect(host.execs).toEqual([]);
  });

  it("enable creates enabledMcpServers when missing and clears the disabled entry", async () => {
    const { host, ctx } = await open({ [CJ]: cj({ disabledMcpServers: ["claude.ai Gmail"] }) });
    await runAction(ctx, state("claude.ai Gmail", "connector", false), "enable");
    expect(json(host, CJ).projects[PRJ]).toEqual({ lastCost: 1, disabledMcpServers: [], enabledMcpServers: ["claude.ai Gmail"] });
    expect(await runAction(ctx, state("claude.ai Gmail", "connector", true), "enable")).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("is a no-op when already in that state and refuses a non-list value", async () => {
    const { ctx } = await open({ [CJ]: cj({ disabledMcpServers: ["u"] }) });
    expect(await runAction(ctx, state("u", "user", true), "disable")).toEqual({ ok: true, entry: null });
    const bad = await open({ [CJ]: cj({ disabledMcpServers: "u" }) });
    expect(await runAction(bad.ctx, state("u", "user", true), "disable")).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("undo restores both arrays", async () => {
    const before = cj({ enabledMcpServers: ["u"] });
    const { host, ctx } = await open({ [CJ]: before });
    const r = await runAction(ctx, state("u", "local", true), "disable");
    if (!r.ok || !r.entry) throw new Error("toggle failed");
    const plan = await planUndo(ctx, r.entry.id);
    expect(plan.changes.map((c) => c.keyPath)).toEqual([["projects", PRJ, "disabledMcpServers"], ["projects", PRJ, "enabledMcpServers"]]);
    expect((await applyRestore(ctx, plan)).ok).toBe(true);
    expect(json(host, CJ)).toEqual(JSON.parse(before));
  });

  it(".mcp.json servers keep the enabledMcpjsonServers route", async () => {
    const { host, ctx } = await open({ [CJ]: cj({}) });
    await runAction(ctx, state("shared", "project", true), "disable");
    expect(json(host, `${PRJ}/.claude/settings.local.json`)).toEqual({ disabledMcpjsonServers: ["shared"] });
    expect(json(host, CJ)).toEqual(JSON.parse(cj({})));
  });
});

describe("review fixes", () => {
  it("a CLI action records pending outside edits to other keys as drift, not as part of the command", async () => {
    const start = { mcpServers: {}, projects: { "/a": { x: 1 } } };
    const { host, ctx } = await setup({ [CJ]: JSON.stringify(start) });
    const tracked: Tracked[] = [{ path: CJ, layer: "global", mode: "json", keyPaths: [["mcpServers"], ["projects"]] }];
    const unit = (v: unknown) => ctx.store.put(JSON.stringify(v, null, 2));
    await ctx.store.append({
      source: "baseline",
      files: [
        { path: CJ, keyPath: ["mcpServers"], before: null, after: await unit({}) },
        { path: CJ, keyPath: ["projects"], before: null, after: await unit(start.projects) },
      ],
    });
    host.files.set(CJ, JSON.stringify({ ...start, projects: { "/a": { x: 2 } } }));
    host.exec = async (c) => {
      host.execs.push(c);
      const cur = JSON.parse(host.files.get(CJ)!);
      host.files.set(CJ, JSON.stringify({ ...cur, mcpServers: { s: { command: "x" } } }));
      return { stdout: "", stderr: "", code: 0 };
    };
    const i = item({ kind: "mcp", name: "a", file: CJ, keyPath: ["mcpServers", "a"] });
    const r = await runAction(ctx, i, "add", { name: "s", json: '{"command":"x"}' }, tracked);
    expect(r).toMatchObject({ ok: true, entry: { source: "editor", files: [{ keyPath: ["mcpServers"] }] } });
    const [editor, drift] = await ctx.store.entries();
    expect(editor.files).toHaveLength(1);
    expect(drift).toMatchObject({ source: "drift", files: [{ keyPath: ["projects"] }] });
  });

  it("removing a skill records every text file so undo brings the whole skill back", async () => {
    const d = `${H}/.claude/skills/sk`;
    const files = { [`${d}/SKILL.md`]: "# hi", [`${d}/scripts/run.sh`]: "echo hi", [`${d}/bin.dat`]: "a\0b" };
    const { host, ctx } = await setup(files);
    const r = await runAction(ctx, item({ kind: "skill", name: "sk", file: `${d}/SKILL.md` }), "remove");
    if (!r.ok || !r.entry) throw new Error("remove failed");
    expect(r.entry.note).toBe(`removed ${d} (not restorable: bin.dat)`);
    expect(r.entry.files.map((f) => f.path)).toEqual([`${d}/SKILL.md`, `${d}/scripts/run.sh`]);
    expect(await applyRestore(ctx, await planUndo(ctx, r.entry.id))).toMatchObject({ ok: true });
    expect(host.files.get(`${d}/SKILL.md`)).toBe("# hi");
    expect(host.files.get(`${d}/scripts/run.sh`)).toBe("echo hi");
  });
});

describe("applying a toggle to the whole project", () => {
  const SHARED = `${PRJ}/.claude/settings.json`;
  const LOCAL = `${PRJ}/.claude/settings.local.json`;
  const plug = (more: Record<string, unknown> = {}) =>
    item({ kind: "plugin-state", name: "a@m", layer: "project-local", project: PRJ, file: LOCAL, value: { enabled: true, ...more } });
  const mcp = (name: string, origin: string, more: Record<string, unknown> = {}) =>
    item({ kind: "mcp-state", name, layer: "project-local", project: PRJ, file: origin === "project" ? `${PRJ}/.mcp.json` : CJ, value: { origin, enabled: true, ...more } });
  const text = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
  const apply = (ctx: Ctx, i: Item, a: "enable" | "disable") => runAction(ctx, i, a, undefined, undefined, true);
  const other = { permissions: { allow: ["Read"] }, enabledPlugins: { "z@m": true }, deniedMcpServers: [{ serverUrl: "https://x/*" }], enabledMcpjsonServers: ["z"] };

  it("offers both verbs when ticked, even without a personal toggle, and nothing when no level can change it", () => {
    expect(availableActions(plug(), true)).toEqual(["enable", "disable"]);
    expect(availableActions(mcp("u", "user", { localLocked: "x" }), true)).toEqual(["enable", "disable"]);
    expect(availableActions(plug({ locked: "x" }), true)).toEqual([]);
    expect(availableActions(mcp("u", "user", { locked: "x" }), true)).toEqual([]);
    expect(availableActions(mcp("u", "user", { homeFolder: true }), true)).toEqual([]);
    expect(availableActions(mcp("u", "user", { homeFolder: true }))).toEqual(["disable"]);
    expect(availableActions(plug())).toEqual(["disable"]);
  });

  it.each([
    ["disable", plug(), { enabledPlugins: { "z@m": true, "a@m": false } }],
    ["enable", plug(), { enabledPlugins: { "z@m": true, "a@m": true } }],
    ["disable", mcp("s", "project"), { disabledMcpjsonServers: ["s"] }],
    ["enable", mcp("s", "project"), { enabledMcpjsonServers: ["z", "s"] }],
    ["disable", mcp("claude.ai Gmail", "connector"), { deniedMcpServers: [{ serverUrl: "https://x/*" }, { serverName: "claude.ai Gmail" }] }],
  ] as const)("%s writes the committed settings, keeps other keys and records one entry (%#)", async (action, i, change) => {
    const { host, ctx } = await setup({ [SHARED]: text(other) });
    expect(await apply(ctx, i, action)).toMatchObject({ ok: true, entry: { source: "editor", files: [{ path: SHARED }] } });
    expect(host.files.get(SHARED)).toBe(text({ ...other, ...change }));
    expect(await ctx.store.entries()).toHaveLength(1);
    expect([...host.files.keys()].filter((k) => k.startsWith(PRJ) || k === CJ || k === GS)).toEqual([SHARED]);
    expect(host.execs).toEqual([]);
  });

  it("enabling a .mcp.json server clears the project's rejection and denial of that name only", async () => {
    const { host, ctx } = await setup({
      [SHARED]: text({ disabledMcpjsonServers: ["s", "t"], deniedMcpServers: [{ serverName: "s" }, { serverName: "t" }] }),
    });
    expect(await apply(ctx, mcp("s", "project"), "enable")).toMatchObject({ ok: true });
    expect(json(host, SHARED)).toEqual({ disabledMcpjsonServers: ["t"], deniedMcpServers: [{ serverName: "t" }], enabledMcpjsonServers: ["s"] });
    expect(await ctx.store.entries()).toHaveLength(1);
  });

  it("enabling any other server removes its denial", async () => {
    const { host, ctx } = await setup({ [SHARED]: text({ deniedMcpServers: [{ serverName: "u" }, { serverName: "t" }] }) });
    await apply(ctx, mcp("u", "user"), "enable");
    expect(json(host, SHARED)).toEqual({ deniedMcpServers: [{ serverName: "t" }] });
  });

  it("creates the file and keeps an existing file's indentation", async () => {
    const { host, ctx } = await setup({});
    await apply(ctx, plug(), "disable");
    expect(host.files.get(SHARED)).toBe(text({ enabledPlugins: { "a@m": false } }));
    host.files.set(SHARED, '{\n\t"model": "x"\n}');
    await apply(ctx, plug(), "disable");
    expect(host.files.get(SHARED)).toBe('{\n\t"model": "x",\n\t"enabledPlugins": {\n\t\t"a@m": false\n\t}\n}');
  });

  it.each([
    ["{oops", plug(), "disable"],
    ["", plug(), "disable"],
    ["[1]", plug(), "disable"],
    ["null", mcp("u", "user"), "disable"],
    ['{"enabledPlugins":["a@m"]}', plug(), "disable"],
    ['{"enabledPlugins":null}', plug(), "enable"],
    ['{"deniedMcpServers":{"serverName":"u"}}', mcp("u", "user"), "disable"],
    ['{"deniedMcpServers":"u"}', mcp("u", "user"), "enable"],
    ['{"deniedMcpServers":"s"}', mcp("s", "project"), "enable"],
    ['{"disabledMcpjsonServers":"s"}', mcp("s", "project"), "disable"],
    ['{"enabledMcpjsonServers":"s"}', mcp("s", "project"), "enable"],
    ["{}", { ...plug(), name: "plain" }, "disable"],
    ["{}", mcp(" u", "user"), "disable"],
  ] as const)("writes nothing for %s (%#)", async (before, i, action) => {
    const { host, ctx } = await setup({ [SHARED]: before });
    expect(await apply(ctx, i, action)).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.files.get(SHARED)).toBe(before);
    expect(await ctx.store.entries()).toHaveLength(0);
  });

  it("never writes the user settings through the home folder", async () => {
    const { host, ctx } = await setup({ [GS]: "{}" });
    expect(await apply(ctx, { ...mcp("u", "user"), project: H }, "disable")).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.files.get(GS)).toBe("{}");
  });

  it("offers nothing and writes nothing when locked", async () => {
    const { host, ctx } = await setup({});
    expect(await apply(ctx, plug({ locked: "x" }), "disable")).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.files.has(SHARED)).toBe(false);
  });

  it("says so when nothing changes, keeping a version constraint", async () => {
    const before = text({ enabledPlugins: { "a@m": ["^1.0.0"] } });
    const { host, ctx } = await setup({ [SHARED]: before });
    expect(await apply(ctx, plug(), "enable")).toEqual({ ok: true, entry: null, message: "The project's settings already say this." });
    expect(host.files.get(SHARED)).toBe(before);
    expect(await ctx.store.entries()).toHaveLength(0);
  });

  const OVERRIDE = "Your own setting still overrides this.";
  it.each([
    [LOCAL, { enabledPlugins: { "a@m": false } }, plug(), "enable"],
    [LOCAL, { enabledPlugins: { "a@m": true } }, plug(), "disable"],
    [LOCAL, { disabledMcpjsonServers: ["s"] }, mcp("s", "project"), "enable"],
    [CJ, { projects: { [PRJ]: { disabledMcpServers: ["u"] } } }, mcp("u", "user"), "enable"],
  ] as const)("keeps a personal setting and says it overrides (%#)", async (file, mine, i, action) => {
    const { host, ctx } = await setup({ [file]: text(mine), [SHARED]: text({ deniedMcpServers: [{ serverName: "u" }] }) });
    expect(await apply(ctx, i, action)).toMatchObject({ ok: true, entry: { files: [{ path: SHARED }] }, message: OVERRIDE });
    expect(host.files.get(file)).toBe(text(mine));
    expect(await apply(ctx, i, action)).toEqual({ ok: true, entry: null, message: `The project's settings already say this. ${OVERRIDE}` });
  });

  it("says nothing about a personal setting that agrees, or a local approval a project rejection outranks", async () => {
    const { ctx } = await setup({ [LOCAL]: text({ enabledPlugins: { "a@m": false }, enabledMcpjsonServers: ["s"] }) });
    for (const i of [plug(), mcp("s", "project")]) expect(await apply(ctx, i, "disable")).not.toHaveProperty("message");
  });
});

describe("per-project skill state", () => {
  const SHARED = `${PRJ}/.claude/settings.json`;
  const LOCAL = `${PRJ}/.claude/settings.local.json`;
  const skill = (mode = "on", more: Partial<Item> = {}, locked?: string) =>
    item({ kind: "skill-state", name: "sk", layer: "project-local", project: PRJ, file: LOCAL, value: { mode, ...(locked ? { locked } : {}) }, ...more });
  const text = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
  const other = { permissions: { allow: ["Read"] }, skillOverrides: { z: "off" } };
  const written = (host: { files: Map<string, string> }) => [...host.files.keys()].filter((k) => k.startsWith(PRJ) || k === CJ || k === GS);

  it("offers the opposite of on and off, both otherwise or for the whole project, and nothing when locked", () => {
    expect(availableActions(skill("on"))).toEqual(["disable"]);
    expect(availableActions(skill("off"))).toEqual(["enable"]);
    expect(availableActions(skill("name-only"))).toEqual(["enable", "disable"]);
    expect(availableActions(skill("user-invocable-only"))).toEqual(["enable", "disable"]);
    expect(availableActions(skill("on"), true)).toEqual(["enable", "disable"]);
    expect(availableActions(skill("on", {}, "x"))).toEqual([]);
    expect(availableActions(skill("on", {}, "x"), true)).toEqual([]);
    expect(canEdit(skill())).toBe(false);
  });

  it.each([
    [false, "disable", "off", LOCAL],
    [false, "enable", "on", LOCAL],
    [true, "disable", "off", SHARED],
    [true, "enable", "on", SHARED],
  ] as const)("whole project %s: %s writes %s to one file, keeping other keys, with one history entry", async (whole, action, value, file) => {
    const { host, ctx } = await setup({ [file]: text(other) });
    const mode = action === "enable" ? "off" : "on";
    expect(await runAction(ctx, skill(mode), action, undefined, undefined, whole)).toMatchObject({ ok: true, entry: { source: "editor", files: [{ path: file }] } });
    expect(host.files.get(file)).toBe(text({ ...other, skillOverrides: { z: "off", sk: value } }));
    expect(written(host)).toEqual([file]);
    expect(await ctx.store.entries()).toHaveLength(1);
    expect(host.execs).toEqual([]);
  });

  it("creates the file, keeps its indentation and records nothing when nothing changes", async () => {
    const { host, ctx } = await setup({});
    await runAction(ctx, skill(), "disable");
    expect(host.files.get(LOCAL)).toBe(text({ skillOverrides: { sk: "off" } }));
    expect(await runAction(ctx, skill(), "disable")).toEqual({ ok: true, entry: null });
    host.files.set(LOCAL, '{\n\t"model": "x"\n}');
    await runAction(ctx, skill(), "disable");
    expect(host.files.get(LOCAL)).toBe('{\n\t"model": "x",\n\t"skillOverrides": {\n\t\t"sk": "off"\n\t}\n}');
  });

  it.each(["{oops", "", "[1]", "null", '{"skillOverrides":"off"}', '{"skillOverrides":["sk"]}', '{"skillOverrides":null}'])("writes nothing for %s", async (before) => {
    for (const [whole, file] of [[false, LOCAL], [true, SHARED]] as const) {
      const { host, ctx } = await setup({ [file]: before });
      expect(await runAction(ctx, skill(), "disable", undefined, undefined, whole)).toMatchObject({ ok: false, reason: "invalid" });
      expect(host.files.get(file)).toBe(before);
      expect(await ctx.store.entries()).toHaveLength(0);
    }
  });

  it("refuses __proto__ and locked states, and writes nothing for the home folder", async () => {
    const { host, ctx } = await setup({ [GS]: "{}" });
    expect(await runAction(ctx, skill("on", { name: "__proto__" }), "disable")).toMatchObject({ ok: false, reason: "invalid" });
    expect(await runAction(ctx, item({ kind: "skill", name: "__proto__", file: `${H}/.claude/skills/p/SKILL.md` }), "disable")).toMatchObject({ ok: false, reason: "invalid" });
    expect(await runAction(ctx, skill("on", {}, "x"), "disable")).toMatchObject({ ok: false, reason: "invalid" });
    const [home] = skillStateItems([item({ kind: "skill", name: "sk" })], [H], H);
    for (const whole of [false, true]) expect(await runAction(ctx, home, "disable", undefined, undefined, whole)).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.files.get(GS)).toBe("{}");
    expect(written(host)).toEqual([GS]);
    expect(await ctx.store.entries()).toHaveLength(0);
  });

  it("says the local setting still overrides a project-wide write that contradicts it", async () => {
    const mine = text({ skillOverrides: { sk: "name-only" } });
    const { host, ctx } = await setup({ [LOCAL]: mine });
    expect(await runAction(ctx, skill("name-only"), "disable", undefined, undefined, true)).toMatchObject({ ok: true, message: "Your own setting still overrides this." });
    expect(host.files.get(LOCAL)).toBe(mine);
    host.files.set(LOCAL, text({ skillOverrides: { sk: "on" } }));
    expect(await runAction(ctx, skill("on"), "enable", undefined, undefined, true)).not.toHaveProperty("message");
  });

  it("turns a claude.ai skill opened from Global on or off in user settings, and never removes it", async () => {
    const f = `${H}/.claude/skills/synced/acct/pdf/SKILL.md`;
    const synced = item({ kind: "skill", name: "anthropic-skills:pdf", file: f, readonly: true });
    expect(availableActions(synced)).toEqual(["enable", "disable"]);
    expect(availableActions({ ...synced, name: "pdf" })).toEqual([]);
    const { host, ctx } = await setup({ [GS]: '{"theme":"x"}\n', [f]: "x" });
    expect(await runAction(ctx, synced, "remove")).toMatchObject({ ok: false, reason: "invalid" });
    expect(await runAction(ctx, synced, "disable")).toMatchObject({ ok: true });
    expect(json(host, GS)).toEqual({ theme: "x", skillOverrides: { "anthropic-skills:pdf": "off" } });
    expect(host.trashed).toEqual([]);
  });

  it.each(['{"skillOverrides":"off"}', '{"skillOverrides":[]}', "[]"])("writes nothing to user settings holding %s", async (before) => {
    const { host, ctx } = await setup({ [GS]: before });
    const own = item({ kind: "skill", name: "sk", file: `${H}/.claude/skills/sk/SKILL.md` });
    expect(await runAction(ctx, own, "disable")).toMatchObject({ ok: false, reason: "invalid" });
    expect(host.files.get(GS)).toBe(before);
  });
});
