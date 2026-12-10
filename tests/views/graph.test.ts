import { describe, expect, it } from "vitest";
import { columnOf, graph, highlight, only, related, rule, type Node } from "../../src/lib/views/graph";
import type { Item } from "../../src/lib/scan/model";
import type { Plugin } from "../../src/lib/scan/plugins";

let n = 0;
const item = (o: Partial<Item> & Pick<Item, "kind" | "name">): Item => ({ id: `i${n++}`, layer: "global", file: "/f", value: null, readonly: false, ...o });
const local = { layer: "project-local", project: "/p" } as const;
const shared = { layer: "project-shared", project: "/p" } as const;
const name = (p: string) => p.slice(1).toUpperCase();
const opts = { project: "/p", showOff: true, name };
const edges = (g: ReturnType<typeof graph>) => g.edges.map((e) => `${e.from}>${e.to}:${e.kind}`).sort();
const node = (g: ReturnType<typeof graph>, id: string) => g.nodes.find((x) => x.id === id);

const three = [item({ kind: "mcp", name: "github" }), item({ kind: "mcp", name: "github", ...shared }), item({ kind: "mcp", name: "github", ...local })];

describe("graph", () => {
  it("maps kinds to columns", () => {
    expect(columnOf("hooks")).toBe("settings");
    expect(columnOf("commands")).toBe("skills");
    expect(columnOf("mcp")).toBe("mcp");
  });

  it("an MCP server in three layers applies from the closest and beats the other two", () => {
    const g = graph(three, [], opts);
    expect(edges(g)).toEqual([
      "src:global>entry:mcp:github:beaten",
      "src:project-local:/p>entry:mcp:github:applies",
      "src:project-shared:/p>entry:mcp:github:beaten",
    ]);
    expect(node(g, "entry:mcp:github")).toMatchObject({ label: "github", group: "mcp", winner: "project-local", beaten: 2 });
    expect(node(g, "src:project-local:/p")).toMatchObject({ group: "source", layer: "project-local", project: "/p", rank: 1, beaten: 0 });
    expect(node(g, "src:global")).toMatchObject({ label: "Global", layer: "global", rank: 3 });
  });

  it("memory only loads", () => {
    const g = graph([item({ kind: "memory", name: "CLAUDE.md" }), item({ kind: "memory", name: "CLAUDE.md", ...shared })], [], opts);
    expect(edges(g)).toEqual(["src:global>entry:memory:CLAUDE.md:loads", "src:project-shared:/p>entry:memory:CLAUDE.md:loads"]);
    expect(node(g, "entry:memory:CLAUDE.md")).toMatchObject({ group: "memory", beaten: 0 });
    expect(node(g, "entry:memory:CLAUDE.md")?.winner).toBeUndefined();
  });

  it("a merged setting merges with no winner", () => {
    const g = graph([item({ kind: "setting", name: "permissions", value: { allow: ["A"] } }), item({ kind: "setting", name: "permissions", value: { allow: ["B"] }, ...shared })], [], opts);
    expect(edges(g)).toEqual(["src:global>entry:settings:permissions:merges", "src:project-shared:/p>entry:settings:permissions:merges"]);
    expect(node(g, "entry:settings:permissions")?.winner).toBeUndefined();
    expect(node(g, "entry:settings:permissions")?.beaten).toBe(0);
  });

  it("hooks sit in the settings column and load", () => {
    const g = graph([item({ kind: "hook", name: "Stop" })], [], opts);
    expect(node(g, "entry:hooks:Stop")?.group).toBe("settings");
    expect(edges(g)).toEqual(["src:global>entry:hooks:Stop:loads"]);
  });

  it("an off entry is marked, and showOff: false drops it with its edges", () => {
    const list: Plugin[] = [{ id: "sp@m", source: "marketplace", enabled: false }];
    const its = [item({ kind: "mcp", name: "x", layer: "plugin", fromPlugin: "sp@m" }), item({ kind: "mcp", name: "on" })];
    const g = graph(its, list, opts);
    expect(node(g, "entry:mcp:plugin:sp:x")).toMatchObject({ state: "off", reason: "Plugin disabled here" });
    expect(edges(g)).toContain("src:plugin>entry:mcp:plugin:sp:x:loads");
    const h = graph([...its, item({ kind: "mcp", name: "plugin:sp:x", layer: "desktop" })], list, { ...opts, showOff: false });
    expect(node(h, "entry:mcp:plugin:sp:x")).toBeUndefined();
    expect(h.edges.some((e) => e.to === "entry:mcp:plugin:sp:x")).toBe(false);
    expect(node(h, "entry:mcp:on")).toBeDefined();
  });

  it("without a project each project has its own sources and entries they define leave the winner open", () => {
    const its = [
      item({ kind: "mcp", name: "a" }),
      item({ kind: "mcp", name: "a", ...shared }),
      item({ kind: "mcp", name: "a", layer: "project-local", project: "/q" }),
      item({ kind: "setting", name: "permissions", value: { allow: ["A"] }, ...shared }),
      item({ kind: "memory", name: "CLAUDE.md", layer: "project-local", project: "/q" }),
      item({ kind: "mcp", name: "g" }),
    ];
    const g = graph(its, [], { showOff: true, name });
    expect(edges(g).filter((e) => e.includes("entry:mcp:a"))).toEqual([
      "src:global>entry:mcp:a:loads",
      "src:project-local:/q>entry:mcp:a:loads",
      "src:project-shared:/p>entry:mcp:a:loads",
    ]);
    expect(node(g, "src:project-shared:/p")).toMatchObject({ project: "/p", detail: "P" });
    expect(node(g, "src:project-shared:/q")).toBeUndefined();
    const pick = "Pick a project to see which applies";
    expect(node(g, "entry:mcp:a")).toMatchObject({ note: pick, beaten: 0 });
    expect(node(g, "entry:mcp:a")?.winner).toBeUndefined();
    expect(node(g, "entry:settings:permissions")?.note).toBe(pick);
    expect(node(g, "entry:memory:CLAUDE.md")?.note).toBe(pick);
    expect(node(g, "entry:mcp:g")?.note).toBeUndefined();
    expect(node(g, "entry:mcp:g")?.winner).toBe("global");
  });

  it("draws a claude.ai source only when an item has that layer", () => {
    expect(graph(three, [], opts).nodes.some((x) => x.id === "src:claude-ai")).toBe(false);
    const g = graph([...three, item({ kind: "mcp", name: "github", keyPath: ["claudeAiMcpEverConnected"] })], [], opts);
    expect(node(g, "src:claude-ai")).toMatchObject({ layer: "claude-ai", rank: 5 });
    expect(edges(g)).toContain("src:claude-ai>entry:mcp:claude-ai:github:applies");
    expect(node(g, "entry:mcp:github")).toMatchObject({ winner: "project-local", beaten: 2 });
  });

  it("Desktop MCP loads from a neutral Desktop source into its own entries", () => {
    const g = graph([...three, item({ kind: "mcp", name: "github", layer: "desktop" }), item({ kind: "mcp", name: "fs", layer: "desktop" })], [], opts);
    expect(node(g, "src:desktop")).toMatchObject({ group: "source", layer: "desktop", beaten: 0 });
    expect(node(g, "src:desktop")?.rank).toBeUndefined();
    expect(edges(g)).toContain("src:desktop>entry:mcp:desktop:github:loads");
    expect(edges(g)).toContain("src:desktop>entry:mcp:desktop:fs:loads");
    expect(g.edges.some((e) => e.from === "src:desktop" && e.to === "entry:mcp:github")).toBe(false);
    expect(node(g, "entry:mcp:github")).toMatchObject({ winner: "project-local", beaten: 2 });
    expect(node(g, "entry:mcp:desktop:github")).toMatchObject({ label: "github", group: "mcp", beaten: 0 });
  });

  it("ignores items with an error", () => {
    expect(graph([item({ kind: "mcp", name: "bad", error: "invalid-json: x" })], [], opts)).toEqual({ nodes: [], edges: [] });
  });

  it("is empty for no items", () => {
    expect(graph([], [], opts)).toEqual({ nodes: [], edges: [] });
    expect(graph([], [], { showOff: false, name })).toEqual({ nodes: [], edges: [] });
  });
});

describe("only", () => {
  const its = [...three, item({ kind: "memory", name: "CLAUDE.md" }), item({ kind: "hook", name: "Stop", ...shared })];
  const g = graph(its, [], opts);

  it("keeps every node without a column", () => {
    expect(only(g)).toBe(g);
  });

  it("keeps one column and only the sources that draw into it", () => {
    const m = only(g, "settings");
    expect(m.nodes.map((x) => x.id)).toEqual(["entry:hooks:Stop", "src:project-shared:/p"]);
    expect(edges(m)).toEqual(["src:project-shared:/p>entry:hooks:Stop:loads"]);
  });
});

describe("rule", () => {
  const its = [
    ...three,
    item({ kind: "memory", name: "CLAUDE.md" }),
    item({ kind: "hook", name: "Stop" }),
    item({ kind: "setting", name: "permissions", value: { allow: ["A"] } }),
    item({ kind: "setting", name: "permissions", value: { allow: ["B"] }, ...shared }),
    item({ kind: "setting", name: "maxEffortLevel", value: "high" }),
    item({ kind: "skill", name: "deploy", layer: "plugin", fromPlugin: "fmt@acme" }),
    item({ kind: "mcp", name: "fs", layer: "desktop" }),
    item({ kind: "mcp", name: "github", layer: "plugin", fromPlugin: "fmt@acme" }),
    item({ kind: "mcp", name: "github", keyPath: ["claudeAiMcpEverConnected"] }),
  ];
  const at = (g: ReturnType<typeof graph>, id: string) => rule(g, node(g, id)!);
  const g = graph(its, [], opts);

  it("names the order for an entry with a winner", () => {
    expect(at(g, "entry:mcp:github")).toBe("The first source in this order applies: Managed, Project local, Project, Global, Plugin, claude.ai.");
  });

  it("says every source counts where nothing is beaten, even before a project is picked", () => {
    expect(at(g, "entry:memory:CLAUDE.md")).toBe("All of these load; none overrides another.");
    expect(at(g, "entry:hooks:Stop")).toBe("All of these run; none overrides another.");
    const open = graph([item({ kind: "memory", name: "CLAUDE.md", ...shared })], [], { showOff: true, name });
    expect(at(open, "entry:memory:CLAUDE.md")).toBe("All of these load; none overrides another.");
  });

  it("explains a merge, a key with its own rule and a plugin's namespaced entry", () => {
    expect(at(g, "entry:settings:permissions")).toBe("The sources merge; where they set the same key, the first in this order applies: Managed, Project local, Project, Global.");
    expect(at(g, "entry:settings:maxEffortLevel")).toBe("The lowest cap wins, even from a lower source.");
    expect(at(g, "entry:skills:fmt:deploy")).toBe("A plugin's own entries carry the plugin's name, so they never clash with others.");
  });

  it("keeps plugin servers and claude.ai connectors out of the order", () => {
    const own = "Plugin servers and claude.ai connectors are matched by endpoint, not name; Map does not compare endpoints, so this one never beats or loses to another.";
    expect(at(g, "entry:mcp:plugin:fmt:github")).toBe(own);
    expect(at(g, "entry:mcp:claude-ai:github")).toBe(own);
  });

  it("keeps Claude Desktop out of the order", () => {
    expect(at(g, "entry:mcp:desktop:fs")).toBe("Claude Desktop runs its own servers and takes no part in which source applies.");
  });

  it("has no rule for a source", () => {
    expect(rule(g, node(g, "src:global")!)).toBeUndefined();
  });
});

describe("related and highlight", () => {
  const its = [...three, item({ kind: "mcp", name: "solo" }), item({ kind: "memory", name: "CLAUDE.md", ...shared })];
  const g = graph(its, [], opts);

  it("selecting an entry lights its sources, including beaten ones", () => {
    expect([...related(g, ["entry:mcp:github"])].sort()).toEqual(["entry:mcp:github", "src:global", "src:project-local:/p", "src:project-shared:/p"]);
  });

  it("selecting a source lights the entries it defines", () => {
    expect([...related(g, ["src:project-shared:/p"])].sort()).toEqual(["entry:mcp:github", "entry:memory:CLAUDE.md", "src:project-shared:/p"]);
  });

  it("a node is a conflict when it beats another source", () => {
    const c = highlight(g, { query: "", conflicts: true })!;
    expect(c).toEqual(related(g, ["entry:mcp:github"]));
    expect(c.has("entry:mcp:solo")).toBe(false);
    const quiet = { nodes: [{ id: "x", label: "x", group: "mcp", state: "off", beaten: 0 } as Node], edges: [] };
    expect(highlight(quiet, { query: "", conflicts: true })!.size).toBe(0);
  });

  it("combines focus, query and conflicts", () => {
    expect(highlight(g, { query: "", conflicts: false })).toBeNull();
    const q = highlight(g, { query: "GIT", conflicts: false })!;
    expect(q).toEqual(related(g, ["entry:mcp:github"]));
    expect(highlight(g, { focus: "nope", query: "", conflicts: false })).toBeNull();
    expect(highlight(g, { focus: "entry:mcp:solo", query: "git", conflicts: true })).toEqual(related(g, ["entry:mcp:solo"]));
    expect(highlight(g, { focus: "nope", query: "solo", conflicts: false })).toEqual(highlight(g, { query: "solo", conflicts: false }));
    expect(highlight(g, { query: "solo", conflicts: true })!.size).toBe(0);
  });
});
