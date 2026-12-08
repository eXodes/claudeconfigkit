import { describe, expect, it } from "vitest";
import { lensGraph, withoutOff } from "../../src/lib/views/lens";
import type { Item } from "../../src/lib/scan/model";
import type { Plugin } from "../../src/lib/scan/plugins";

let n = 0;
const item = (o: Partial<Item> & Pick<Item, "kind" | "name">): Item => ({ id: `i${n++}`, layer: "global", file: "/f", value: null, readonly: false, ...o });
const mcpState = (project: string, name: string, enabled: boolean, locked?: string) =>
  item({ kind: "mcp-state", name, layer: "project-local", project, value: { origin: "user", enabled, ...(locked ? { locked } : {}) } });
const plugin = (name: string, value: boolean, layer: Item["layer"] = "global", project?: string) =>
  item({ kind: "plugin", name, value, layer, ...(project ? { project } : {}) });
const userServer = (name: string, file = "/h/.claude.json") => item({ kind: "mcp", name, file });
const pluginServer = (name: string, from: string) => item({ kind: "mcp", name, layer: "plugin", fromPlugin: from });

const listed = (id: string, enabled = true, o: Partial<Plugin> = {}): Plugin => ({ id, source: "marketplace", enabled, ...o });
const on = [listed("pl@m")];
const lens = (items: Item[], plugins = on) => lensGraph(items, "/p", undefined, plugins);
const edges = (g: ReturnType<typeof lensGraph>) => g.edges.map((e) => `${e.from}>${e.to}:${e.kind}`);
const node = (g: ReturnType<typeof lensGraph>, id: string) => g.nodes.find((x) => x.id === id);

describe("lensGraph", () => {
  it("inherits global servers and plugins", () => {
    const g = lensGraph([userServer("fs"), plugin("pl@m", true), pluginServer("ps", "pl@m")], "/p", undefined, on);
    expect(edges(g)).toEqual(
      expect.arrayContaining(["layer:global>mcp:fs:inherits", "layer:global>plugin:pl@m:inherits", "plugin:pl@m>mcp:plugin:pl@m:ps:provides"]),
    );
    expect(g.edges).toHaveLength(3);
    expect(g.nodes.filter((x) => x.group !== "layer" && x.group !== "project").every((x) => x.state === "on")).toBe(true);
    expect(node(g, "project:/p")).toBeDefined();
    expect(node(g, "mcp:fs")?.detail).toBe("Inherited from Global");
    expect(node(g, "mcp:plugin:pl@m:ps")?.detail).toBe("From plugin pl@m");
  });

  it("server disabled in the project", () => {
    const base = [userServer("fs")];
    const g = lensGraph([...base, mcpState("/p", "fs", false)], "/p");
    expect(node(g, "mcp:fs")).toMatchObject({ state: "off", reason: "Disabled in this project" });
    expect(edges(g)).toContain("layer:global>mcp:fs:disabled");
    expect(edges(g)).not.toContain("layer:global>mcp:fs:inherits");
    const locked = lensGraph([...base, mcpState("/p", "fs", false, "Disabled in shared settings")], "/p");
    expect(node(locked, "mcp:fs")?.reason).toBe("Disabled in shared settings");
    const projectOnly = item({ kind: "mcp-state", name: "fs", layer: "project-local", project: "/p", value: { origin: "user", enabled: false, localLocked: "Blocked by this project's settings" } });
    expect(node(lensGraph([...base, projectOnly], "/p"), "mcp:fs")?.reason).toBe("Blocked by this project's settings");
  });

  it("plugin disabled by project settings", () => {
    const g = lens([plugin("pl@m", true), plugin("pl@m", false, "project-shared", "/p"), pluginServer("ps", "pl@m")]);
    expect(node(g, "plugin:pl@m")).toMatchObject({ state: "off", reason: "Disabled in this project" });
    expect(edges(g)).toContain("layer:global>plugin:pl@m:disabled");
    expect(node(g, "mcp:plugin:pl@m:ps")).toMatchObject({ state: "off", reason: "Plugin disabled here" });
    expect(edges(g)).toContain("plugin:pl@m>mcp:plugin:pl@m:ps:disabled");
  });

  it("uses the project's own server state for plugin servers", () => {
    const g = lens([plugin("pl@m", true), pluginServer("ps", "pl@m"), mcpState("/p", "plugin:pl:ps", false)]);
    expect(node(g, "mcp:plugin:pl@m:ps")).toMatchObject({ state: "off", reason: "Disabled in this project" });
  });

  it("plugin enabled only by the project", () => {
    const items = [plugin("pl@m", false), plugin("pl@m", true, "project-local", "/p"), pluginServer("ps", "pl@m")];
    const g = lens(items, [listed("pl@m", false)]);
    expect(node(g, "plugin:pl@m")).toMatchObject({ state: "on", detail: "Enabled in this project" });
    expect(edges(g)).toContain("project:/p>plugin:pl@m:provides");
    expect(node(g, "mcp:plugin:pl@m:ps")?.state).toBe("on");
    const none = lens([plugin("pl@m", false), pluginServer("ps", "pl@m")], [listed("pl@m", false)]);
    expect(node(none, "plugin:pl@m")).toBeUndefined();
    expect(node(none, "mcp:plugin:pl@m:ps")).toBeUndefined();
  });

  it("local settings beat shared beat user", () => {
    const state = (...v: [boolean, boolean, boolean]) =>
      node(
        lens([plugin("pl@m", v[0]), plugin("pl@m", v[1], "project-shared", "/p"), plugin("pl@m", v[2], "project-local", "/p")]),
        "plugin:pl@m",
      )?.state;
    expect(state(true, false, true)).toBe("on");
    expect(state(true, true, false)).toBe("off");
  });

  it("plugin with no enabledPlugins entry is on", () => {
    const items = [pluginServer("stripe", "stripe@synced")];
    const synced = [listed("stripe@synced", true, { source: "synced" })];
    const g = lens(items, synced);
    expect(node(g, "plugin:stripe@synced")).toMatchObject({ state: "on" });
    expect(node(g, "mcp:plugin:stripe@synced:stripe")).toMatchObject({ state: "on", label: "stripe" });
    expect(edges(g)).toEqual(expect.arrayContaining(["layer:global>plugin:stripe@synced:inherits", "plugin:stripe@synced>mcp:plugin:stripe@synced:stripe:provides"]));
    const off = lens([...items, mcpState("/p", "plugin:stripe:stripe", false)], synced);
    expect(node(off, "mcp:plugin:stripe@synced:stripe")?.state).toBe("off");
  });

  it("plugin off in user and project drops it and its servers", () => {
    const g = lens([plugin("pl@m", false), plugin("pl@m", false, "project-shared", "/p"), pluginServer("ps", "pl@m")], [listed("pl@m", false)]);
    expect(g.nodes.map((x) => x.id).sort()).toEqual(["layer:global", "project:/p"]);
  });

  it("plugin server keeps its own state beside a same-named user server", () => {
    const items = [userServer("x"), plugin("pl@m", true), plugin("pl@m", false, "project-local", "/p"), pluginServer("x", "pl@m")];
    const g = lens(items);
    expect(node(g, "mcp:x")?.state).toBe("on");
    expect(node(g, "mcp:plugin:pl@m:x")?.state).toBe("off");
    expect(withoutOff(g).nodes.map((x) => x.id)).toContain("mcp:x");
  });

  it("a marketplace plugin the list says is off is not inherited", () => {
    const g = lens([pluginServer("ps", "pl@m")], [listed("pl@m", false)]);
    expect(g.nodes.map((x) => x.id)).toEqual(["layer:global", "project:/p"]);
  });

  it("a project-only plugin appears only in its project, provided by the project", () => {
    const items = [pluginServer("ps", "pl@m")];
    const only = [listed("pl@m", true, { projects: ["/p"], enabledIn: ["/p"] })];
    const g = lens(items, only);
    expect(edges(g)).toContain("project:/p>plugin:pl@m:provides");
    expect(node(g, "plugin:pl@m")?.detail).toBe("Enabled in this project");
    expect(node(lensGraph(items, "/q", undefined, only), "plugin:pl@m")).toBeUndefined();
  });

  it("an enabledPlugins entry for a plugin not in the list draws no node", () => {
    expect(node(lens([plugin("gone@m", true)], []), "plugin:gone@m")).toBeUndefined();
  });

  it("ignores global servers that are not in .claude.json", () => {
    const g = lensGraph([userServer("s", "/h/.claude/settings.json")], "/p");
    expect(node(g, "mcp:s")).toBeUndefined();
  });

  it("warns when a server is defined in more than one place", () => {
    const g = lensGraph([item({ kind: "mcp", name: "x", layer: "project-shared", project: "/p" }), userServer("x")], "/p");
    expect(node(g, "mcp:x")?.warn).toBe("Defined in 2 places: Global, p");
  });

  it("project's own server", () => {
    const g = lensGraph([item({ kind: "mcp", name: "own", layer: "project-shared", project: "/p" })], "/p");
    expect(edges(g)).toContain("project:/p>mcp:own:provides");
    expect(node(g, "mcp:own")?.detail).toBe("Defined in this project");
  });

  it("ignores desktop, managed and other projects", () => {
    const g = lensGraph(
      [
        item({ kind: "mcp", name: "d", layer: "desktop" }),
        item({ kind: "mcp", name: "m", layer: "managed" }),
        item({ kind: "mcp", name: "q", layer: "project-shared", project: "/q" }),
        mcpState("/q", "z", false),
      ],
      "/p",
    );
    expect(g.nodes.map((x) => x.id).sort()).toEqual(["layer:global", "project:/p"]);
  });

  it("empty items gives Global and the project only", () => {
    const g = lensGraph([], "/p");
    expect(g.nodes.map((x) => x.id).sort()).toEqual(["layer:global", "project:/p"]);
    expect(g.edges).toEqual([]);
  });
});

describe("withoutOff", () => {
  it("removes off nodes and their edges", () => {
    const g = withoutOff(lensGraph([userServer("fs"), userServer("b"), mcpState("/p", "fs", false)], "/p"));
    expect(g.nodes.map((x) => x.id)).not.toContain("mcp:fs");
    expect(g.nodes.map((x) => x.id)).toContain("mcp:b");
    expect(g.edges.every((e) => e.from !== "mcp:fs" && e.to !== "mcp:fs")).toBe(true);
    expect(g.edges).toHaveLength(1);
  });
});
