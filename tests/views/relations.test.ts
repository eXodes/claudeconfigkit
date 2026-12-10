import { describe, expect, it } from "vitest";
import { relations, type Entry } from "../../src/lib/views/relations";
import { effective } from "../../src/lib/views/effective";
import { SETTING_RULES, relKind } from "../../src/lib/relationships";
import { buildModel, type Item } from "../../src/lib/scan/model";
import type { Plugin } from "../../src/lib/scan/plugins";
import { listTracked } from "../../src/lib/scan/tracked";
import { createMemoryHost } from "../support/memory-host";
import { APP, homeFiles } from "../fixtures/home";

let n = 0;
const item = (o: Partial<Item> & Pick<Item, "kind" | "name">): Item => ({ id: `i${n++}`, layer: "global", file: "/f", value: null, readonly: false, ...o });
const local = { layer: "project-local", project: "/p" } as const;
const shared = { layer: "project-shared", project: "/p" } as const;
const connector = { keyPath: ["claudeAiMcpEverConnected"] };
const entry = (es: Entry[], id: string) => es.find((e) => e.id === id)!;
const off = (id: string): Plugin => ({ id, source: "marketplace", enabled: false });

describe("relations", () => {
  it("the closest MCP definition applies and beats the rest in rank order", () => {
    const es = relations([item({ kind: "mcp", name: "github" }), item({ kind: "mcp", name: "github", ...shared }), item({ kind: "mcp", name: "github", ...local })], [], "/p");
    expect(entry(es, "mcp:github")).toMatchObject({
      kind: "mcp", name: "github", mode: "override", winner: "project-local", beaten: ["project-shared", "global"],
      sources: ["project-local", "project-shared", "global"], projects: ["/p"],
    });
  });

  it("managed MCP beats global", () => {
    expect(entry(relations([item({ kind: "mcp", name: "a" }), item({ kind: "mcp", name: "a", layer: "managed" })], [], "/p"), "mcp:a").winner).toBe("managed");
    const remote = item({ kind: "mcp", name: "a", file: "/h/.claude/remote-settings.json" });
    expect(entry(relations([item({ kind: "mcp", name: "a", ...shared }), remote], [], "/p"), "mcp:a")).toMatchObject({ winner: "managed", sources: ["managed", "project-shared"] });
  });

  it("plugin servers and claude.ai connectors are their own entries, never beating or losing to a same-name server", () => {
    const es = relations([
      item({ kind: "mcp", name: "c", ...connector }),
      item({ kind: "mcp", name: "c" }),
      item({ kind: "mcp", name: "c", layer: "plugin", fromPlugin: "sp@m" }),
    ], [], "/p");
    expect(entry(es, "mcp:c")).toMatchObject({ winner: "global", sources: ["global"], beaten: [] });
    expect(entry(es, "mcp:claude-ai:c")).toMatchObject({ name: "c", winner: "claude-ai", sources: ["claude-ai"], beaten: [] });
    expect(entry(es, "mcp:plugin:sp:c")).toMatchObject({ name: "plugin:sp:c", winner: "plugin", sources: ["plugin"], beaten: [] });
  });

  it("a local false beats a project true for a plugin and turns it off", () => {
    const es = relations([item({ kind: "plugin", name: "superpowers@m", value: true, ...shared }), item({ kind: "plugin", name: "superpowers@m", value: false, ...local })], [], "/p");
    expect(entry(es, "plugins:superpowers@m")).toMatchObject({ winner: "project-local", beaten: ["project-shared"], off: { reason: "Disabled" } });
  });

  it("a plugin record decides whether the plugin is off", () => {
    const es = relations([item({ kind: "plugin", name: "sp@m", value: true })], [off("sp@m")], "/p");
    expect(entry(es, "plugins:sp@m")).toMatchObject({ winner: "global", off: { reason: "Disabled" } });
    expect(entry(relations([item({ kind: "plugin", name: "sp@m", value: true })], [], "/p"), "plugins:sp@m").off).toBeUndefined();
  });

  it("settings merge lists, take whole values from the closest source, and name no winner when the strictest wins", () => {
    const es = relations([
      item({ kind: "setting", name: "permissions", value: { allow: ["A"] } }),
      item({ kind: "setting", name: "permissions", value: { allow: ["B"] }, ...shared }),
      item({ kind: "setting", name: "fallbackModel", value: ["a"] }),
      item({ kind: "setting", name: "fallbackModel", value: ["b"], ...shared }),
      item({ kind: "setting", name: "maxEffortLevel", value: "high" }),
      item({ kind: "setting", name: "maxEffortLevel", value: "low", ...local }),
    ], [], "/p");
    const perms = entry(es, "settings:permissions");
    expect(perms).toMatchObject({ mode: "merge", sources: ["project-shared", "global"], beaten: [] });
    expect(perms.winner).toBeUndefined();
    expect(entry(es, "settings:fallbackModel")).toMatchObject({ mode: "override", winner: "project-shared", beaten: ["global"] });
    const effort = entry(es, "settings:maxEffortLevel");
    expect(effort.winner).toBeUndefined();
    expect(effort.note).toBe(SETTING_RULES.noSingleWinner.get("maxEffortLevel"));
  });

  it("memory and hooks all apply, with no winner", () => {
    const es = relations([
      item({ kind: "memory", name: "CLAUDE.md", layer: "managed" }),
      item({ kind: "memory", name: "CLAUDE.md" }),
      item({ kind: "memory", name: "CLAUDE.md", ...shared }),
      item({ kind: "hook", name: "Stop" }),
      item({ kind: "hook", name: "Stop", ...local }),
    ], [], "/p");
    expect(entry(es, "memory:CLAUDE.md")).toMatchObject({ mode: "all", sources: ["managed", "global", "project-shared"], beaten: [] });
    expect(entry(es, "hooks:Stop")).toMatchObject({ mode: "all", sources: ["project-local", "global"], beaten: [] });
    expect(es.every((e) => e.winner === undefined)).toBe(true);
  });

  it("a global skill beats a project one, the reverse of agents, and plugin skills are their own entries", () => {
    const es = relations([
      item({ kind: "skill", name: "deploy" }),
      item({ kind: "skill", name: "deploy", ...shared }),
      item({ kind: "skill", name: "deploy", layer: "plugin", fromPlugin: "sp@m" }),
      item({ kind: "agent", name: "reviewer" }),
      item({ kind: "agent", name: "reviewer", ...shared }),
    ], [], "/p");
    expect(entry(es, "skills:deploy")).toMatchObject({ winner: "global", beaten: ["project-shared"] });
    expect(entry(es, "skills:sp:deploy")).toMatchObject({ name: "sp:deploy", winner: "plugin", sources: ["plugin"] });
    expect(entry(es, "agents:reviewer")).toMatchObject({ winner: "project-shared", beaten: ["global"] });
  });

  it("an entry whose only source is one plugin belongs to that plugin", () => {
    const p = { layer: "plugin", fromPlugin: "fmt@acme" } as const;
    const es = relations([
      item({ kind: "skill", name: "deploy", ...p }),
      item({ kind: "mcp", name: "db", ...p }),
      item({ kind: "hook", name: "PreToolUse:Bash", ...p }),
      item({ kind: "agent", name: "linter", ...p }),
      item({ kind: "agent", name: "reviewer", ...p }),
      item({ kind: "agent", name: "reviewer", ...shared }),
      item({ kind: "hook", name: "Stop", layer: "plugin", fromPlugin: "a@m" }),
      item({ kind: "hook", name: "Stop", layer: "plugin", fromPlugin: "b@m" }),
    ], [], "/p");
    for (const id of ["skills:fmt:deploy", "mcp:plugin:fmt:db", "hooks:PreToolUse:Bash", "agents:linter"])
      expect(entry(es, id), id).toMatchObject({ sources: ["plugin"], plugin: "fmt@acme" });
    expect(entry(es, "agents:reviewer")).toMatchObject({ winner: "project-shared", beaten: ["plugin"] });
    expect(entry(es, "agents:reviewer").plugin).toBeUndefined();
    expect(entry(es, "hooks:Stop").sources).toEqual(["plugin"]);
    expect(entry(es, "hooks:Stop").plugin).toBeUndefined();
  });

  it("a plugin installed only for other projects is absent from this one", () => {
    const only: Plugin = { id: "ck@m", source: "marketplace", enabled: true, projects: ["/e"], enabledIn: ["/e"] };
    const its = [item({ kind: "skill", name: "go", layer: "plugin", fromPlugin: "ck@m" }), item({ kind: "hook", name: "Stop", layer: "plugin", fromPlugin: "ck@m" }), item({ kind: "skill", name: "mine", ...shared })];
    expect(relations(its, [only], "/p").map((e) => e.id).sort()).toEqual(["skills:mine"]);
    expect(relations(its, [only], "/e").map((e) => e.id).sort()).toEqual(["hooks:Stop", "skills:ck:go"]);
    expect(relations(its, [only]).map((e) => e.id)).toContain("skills:ck:go");
  });

  it("two plugins that share a name stay apart, each owning its own entries", () => {
    const a = { layer: "plugin", fromPlugin: "sp@official" } as const;
    const b = { layer: "plugin", fromPlugin: "sp@synced" } as const;
    const es = relations([
      item({ kind: "skill", name: "brainstorming", ...a }),
      item({ kind: "skill", name: "brainstorming", ...b }),
      item({ kind: "mcp", name: "db", ...a }),
      item({ kind: "mcp", name: "db", ...b }),
      item({ kind: "skill", name: "solo", ...a }),
      item({ kind: "skill", name: "deploy", layer: "plugin", fromPlugin: "fmt@acme" }),
    ], [], "/p");
    expect(entry(es, "skills:sp:brainstorming@official")).toMatchObject({ name: "sp:brainstorming", sources: ["plugin"], plugin: "sp@official" });
    expect(entry(es, "skills:sp:brainstorming@synced")).toMatchObject({ name: "sp:brainstorming", sources: ["plugin"], plugin: "sp@synced" });
    expect(entry(es, "mcp:plugin:sp:db@official")).toMatchObject({ plugin: "sp@official" });
    expect(entry(es, "mcp:plugin:sp:db@synced")).toMatchObject({ plugin: "sp@synced" });
    expect(entry(es, "skills:sp:solo@official")).toMatchObject({ plugin: "sp@official" });
    // a plugin whose name nobody else uses keeps the plain key
    expect(entry(es, "skills:fmt:deploy")).toMatchObject({ plugin: "fmt@acme" });
  });

  it("a hook from several plugins is on while any of them is on, and lists every plugin behind it", () => {
    const a = item({ kind: "hook", name: "Stop", layer: "plugin", fromPlugin: "a@m" });
    const b = item({ kind: "hook", name: "Stop", layer: "plugin", fromPlugin: "b@m" });
    for (const order of [[a, b], [b, a]]) {
      const stop = entry(relations(order, [off("a@m")], "/p"), "hooks:Stop");
      expect(stop).toMatchObject({ sources: ["plugin"], offSources: [], plugins: ["a@m", "b@m"], offPlugins: ["a@m"] });
      expect(stop.off).toBeUndefined();
    }
    const both = entry(relations([a, b], [off("a@m"), off("b@m")], "/p"), "hooks:Stop");
    expect(both).toMatchObject({ offSources: ["plugin"], offPlugins: ["a@m", "b@m"], off: { reason: "Plugin disabled here" } });
  });

  it("a global hook with the same event from an off plugin and an on plugin keeps the Plugin source on", () => {
    const es = relations([
      item({ kind: "hook", name: "SessionStart" }),
      item({ kind: "hook", name: "SessionStart", layer: "plugin", fromPlugin: "a@m" }),
      item({ kind: "hook", name: "SessionStart", layer: "plugin", fromPlugin: "b@m" }),
    ], [off("a@m")], "/p");
    expect(entry(es, "hooks:SessionStart")).toMatchObject({ sources: ["global", "plugin"], offSources: [], plugins: ["a@m", "b@m"], offPlugins: ["a@m"] });
  });

  it("a server from a plugin that is off here applies nowhere and leaves a same-name connector alone", () => {
    const es = relations([item({ kind: "mcp", name: "x", layer: "plugin", fromPlugin: "sp@m" }), item({ kind: "mcp", name: "x", ...connector })], [off("sp@m")], "/p");
    const fromOff = entry(es, "mcp:plugin:sp:x");
    expect(fromOff).toMatchObject({ sources: ["plugin"], beaten: [], off: { reason: "Plugin disabled here" } });
    expect(fromOff.winner).toBeUndefined();
    const remote = entry(es, "mcp:claude-ai:x");
    expect(remote).toMatchObject({ winner: "claude-ai", sources: ["claude-ai"], beaten: [] });
    expect(remote.off).toBeUndefined();
  });

  it("a skill from a plugin that is off here is off and never wins", () => {
    const es = relations([item({ kind: "skill", name: "deploy", layer: "plugin", fromPlugin: "sp@m" })], [off("sp@m")], "/p");
    expect(entry(es, "skills:sp:deploy")).toMatchObject({ off: { reason: "Plugin disabled here" }, beaten: [] });
    expect(entry(es, "skills:sp:deploy").winner).toBeUndefined();
  });

  it("a server turned off for the project is off with its reason", () => {
    const state = (name: string, value: unknown, project = "/p") => item({ kind: "mcp-state", name, value, layer: "project-local", project });
    const es = relations([
      item({ kind: "mcp", name: "a" }),
      item({ kind: "mcp", name: "b" }),
      item({ kind: "mcp", name: "c" }),
      state("a", { origin: "user", enabled: false, locked: "Set by your organization" }),
      state("b", { origin: "user", enabled: true }),
      state("c", { origin: "user", enabled: false }, "/q"),
    ], [], "/p");
    expect(entry(es, "mcp:a")).toMatchObject({ winner: "global", off: { reason: "Set by your organization" } });
    expect(entry(es, "mcp:b").off).toBeUndefined();
    expect(entry(es, "mcp:c").off).toBeUndefined();
  });

  it("a plugin server turned off for the project does not apply", () => {
    const es = relations([
      item({ kind: "mcp", name: "x", layer: "plugin", fromPlugin: "sp@m" }),
      item({ kind: "mcp-state", name: "plugin:sp:x", value: { origin: "plugin", enabled: false }, layer: "project-local", project: "/p" }),
    ], [], "/p");
    expect(entry(es, "mcp:plugin:sp:x")).toMatchObject({ off: { reason: "Disabled in this project" }, beaten: [] });
    expect(entry(es, "mcp:plugin:sp:x").winner).toBeUndefined();
  });

  it("ignores items with an error and lists a layer once", () => {
    const es = relations([item({ kind: "mcp", name: "bad", error: "invalid-json: x" }), item({ kind: "mcp", name: "a" }), item({ kind: "mcp", name: "a" })], [], "/p");
    expect(es.map((e) => e.id)).toEqual(["mcp:a"]);
    expect(entry(es, "mcp:a").sources).toEqual(["global"]);
  });

  it("without a project, project sources leave the winner open", () => {
    const es = relations([
      item({ kind: "mcp", name: "a" }),
      item({ kind: "mcp", name: "a", ...shared }),
      item({ kind: "mcp", name: "a", layer: "project-local", project: "/q" }),
      item({ kind: "mcp", name: "g" }),
      item({ kind: "mcp", name: "g", layer: "managed" }),
    ], []);
    const a = entry(es, "mcp:a");
    expect(a).toMatchObject({ note: "Pick a project to see which applies", projects: ["/p", "/q"], beaten: [] });
    expect(a.winner).toBeUndefined();
    expect(entry(es, "mcp:g")).toMatchObject({ winner: "managed", beaten: ["global"], projects: [] });
  });

  it("without a project, merged and all-apply entries a project defines also say to pick one", () => {
    const es = relations([
      item({ kind: "setting", name: "permissions", value: { allow: ["A"] }, ...shared }),
      item({ kind: "hook", name: "Stop", ...local }),
      item({ kind: "memory", name: "CLAUDE.md" }),
    ], []);
    expect(entry(es, "settings:permissions")).toMatchObject({ mode: "merge", note: "Pick a project to see which applies" });
    expect(entry(es, "hooks:Stop")).toMatchObject({ mode: "all", note: "Pick a project to see which applies" });
    expect(entry(es, "memory:CLAUDE.md").note).toBeUndefined();
  });

  it("agrees with Effective on which source applies", async () => {
    const host = createMemoryHost(homeFiles());
    const model = await buildModel(host, await listTracked(host, [APP], true));
    const strict = [item({ kind: "setting", name: "maxEffortLevel", value: "high" }), item({ kind: "setting", name: "maxEffortLevel", value: "low", layer: "project-local", project: APP })];
    const items = [...model.items, ...strict];
    const es = relations(items, [], APP);
    // Desktop is a separate app with no rank, so rows only Desktop defines have no Map entry
    const rows = effective(items, APP).filter((r) => ["setting", "mcp", "plugin"].includes(r.kind) && !r.managed && r.winner !== "desktop");
    expect(rows.some((r) => SETTING_RULES.noSingleWinner.has(r.key.slice(r.key.indexOf(":") + 1)))).toBe(true);
    expect(rows.length).toBeGreaterThan(3);
    for (const r of rows) {
      const name = r.key.slice(r.key.indexOf(":") + 1);
      expect(es.find((e) => e.id === `${relKind(r.kind)}:${name}`)?.winner, r.key).toBe(r.winner);
    }
  });

  it("ignores other projects and state-only kinds", () => {
    const es = relations([
      item({ kind: "mcp", name: "a", layer: "project-local", project: "/q" }),
      item({ kind: "mcp-state", name: "a", layer: "project-local", project: "/p" }),
      item({ kind: "plugin-state", name: "b", layer: "project-local", project: "/p" }),
      item({ kind: "skill-state", name: "c", layer: "project-local", project: "/p" }),
      item({ kind: "extension", name: "d", layer: "desktop" }),
      item({ kind: "mcp", name: "e", layer: "desktop" }),
    ], [], "/p");
    expect(es).toEqual([]);
  });
});
