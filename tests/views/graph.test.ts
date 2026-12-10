import { describe, expect, it } from "vitest";
import { agentUses, columnOf, graph, highlight, only, related, rule, type Node } from "../../src/lib/views/graph";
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
    expect(columnOf("settings")).toBeUndefined();
    expect(columnOf("memory")).toBeUndefined();
    expect(columnOf("hooks")).toBe("hooks");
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

  it("a memory file draws no node, no edge and no source of its own", () => {
    const g = graph([item({ kind: "memory", name: "CLAUDE.md" }), item({ kind: "memory", name: "CLAUDE.md", ...shared })], [], opts);
    expect(g.nodes).toEqual([]);
    expect(g.edges).toEqual([]);
  });

  it("a setting draws no node and no edge", () => {
    const g = graph([item({ kind: "setting", name: "permissions", value: { allow: ["A"] } }), item({ kind: "setting", name: "permissions", value: { allow: ["B"] }, ...shared })], [], opts);
    expect(g.nodes).toEqual([]);
    expect(g.edges).toEqual([]);
  });

  it("a hook in two layers loads from each with no winner", () => {
    const g = graph([item({ kind: "hook", name: "Stop" }), item({ kind: "hook", name: "Stop", ...shared })], [], opts);
    expect(node(g, "entry:hooks:Stop")).toMatchObject({ group: "hooks", beaten: 0 });
    expect(node(g, "entry:hooks:Stop")?.winner).toBeUndefined();
    expect(edges(g)).toEqual(["src:global>entry:hooks:Stop:loads", "src:project-shared:/p>entry:hooks:Stop:loads"]);
  });

  it("an off entry is marked, and showOff: false drops it with its edges", () => {
    const its = [
      item({ kind: "mcp", name: "x" }),
      item({ kind: "mcp-state", name: "x", value: { origin: "user", enabled: false }, ...local }),
      item({ kind: "mcp", name: "on" }),
    ];
    const g = graph(its, [], opts);
    expect(node(g, "entry:mcp:x")).toMatchObject({ state: "off", reason: "Disabled in this project" });
    expect(edges(g)).toContain("src:global>entry:mcp:x:applies");
    const h = graph(its, [], { ...opts, showOff: false });
    expect(node(h, "entry:mcp:x")).toBeUndefined();
    expect(h.edges.some((e) => e.to === "entry:mcp:x")).toBe(false);
    expect(node(h, "entry:mcp:on")).toBeDefined();
  });

  it("without a project each project has its own sources and entries they define leave the winner open", () => {
    const its = [
      item({ kind: "mcp", name: "a" }),
      item({ kind: "mcp", name: "a", ...shared }),
      item({ kind: "mcp", name: "a", layer: "project-local", project: "/q" }),
      item({ kind: "setting", name: "permissions", value: { allow: ["A"] }, ...shared }),
      item({ kind: "hook", name: "Stop", layer: "project-local", project: "/q" }),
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
    expect(node(g, "entry:settings:permissions")).toBeUndefined();
    expect(node(g, "entry:hooks:Stop")?.note).toBe(pick);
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

  it("a disabled plugin's hook draws nothing into a hook another source also runs", () => {
    const list: Plugin[] = [{ id: "sp@m", source: "marketplace", enabled: false }];
    const its = [item({ kind: "hook", name: "Stop" }), item({ kind: "hook", name: "Stop", layer: "plugin", fromPlugin: "sp@m" })];
    for (const showOff of [true, false]) {
      const g = graph(its, list, { ...opts, showOff });
      expect(edges(g)).toEqual(["src:global>entry:hooks:Stop:loads"]);
      expect(node(g, "entry:hooks:Stop")?.state).toBeUndefined();
    }
  });

  describe("a hook that several plugins provide", () => {
    const hook = (name: string, fromPlugin: string) => item({ kind: "hook", name, layer: "plugin", fromPlugin });
    const list: Plugin[] = [{ id: "a@m", source: "marketplace", enabled: false }];

    it("stays one node, on while any plugin is on, provided by each plugin", () => {
      const g = graph([hook("Stop", "a@m"), hook("Stop", "b@m")], list, opts);
      expect(node(g, "entry:hooks:Stop")?.state).toBeUndefined();
      expect(edges(g)).toEqual(["entry:plugins:a@m>entry:hooks:Stop:provides", "entry:plugins:b@m>entry:hooks:Stop:provides", "src:plugin>entry:hooks:Stop:loads"]);
      expect(node(g, "entry:plugins:a@m")).toMatchObject({ state: "off", reason: "Plugin disabled here" });
      expect(node(g, "entry:plugins:b@m")?.state).toBeUndefined();
      const h = graph([hook("Stop", "a@m"), hook("Stop", "b@m")], list, { ...opts, showOff: false });
      expect(edges(h)).toEqual(["entry:plugins:b@m>entry:hooks:Stop:provides", "src:plugin>entry:hooks:Stop:loads"]);
      expect(node(h, "entry:plugins:a@m")).toBeUndefined();
    });

    it("keeps the Plugin source edge next to a global hook of the same event", () => {
      const g = graph([item({ kind: "hook", name: "SessionStart" }), hook("SessionStart", "a@m"), hook("SessionStart", "b@m")], list, opts);
      expect(edges(g)).toEqual([
        "entry:plugins:a@m>entry:hooks:SessionStart:provides",
        "entry:plugins:b@m>entry:hooks:SessionStart:provides",
        "src:global>entry:hooks:SessionStart:loads",
        "src:plugin>entry:hooks:SessionStart:loads",
      ]);
    });
  });

  describe("plugin folding", () => {
    const fmt = { layer: "plugin", fromPlugin: "fmt@acme" } as const;
    const lint = { layer: "plugin", fromPlugin: "lint@acme" } as const;
    const its = [
      item({ kind: "plugin", name: "fmt@acme", value: true }),
      item({ kind: "skill", name: "deploy", ...fmt }),
      item({ kind: "skill", name: "build", ...fmt }),
      item({ kind: "skill", name: "test", ...fmt }),
      item({ kind: "command", name: "go", ...fmt }),
      item({ kind: "mcp", name: "db", ...fmt }),
      item({ kind: "mcp", name: "web", ...fmt }),
      item({ kind: "hook", name: "Stop", ...fmt }),
      item({ kind: "agent", name: "reviewer", ...fmt }),
      item({ kind: "agent", name: "reviewer", ...shared }),
      item({ kind: "skill", name: "deploy", ...lint }),
    ];
    const members = ["entry:skills:fmt:deploy", "entry:skills:fmt:build", "entry:skills:fmt:test", "entry:commands:fmt:go", "entry:mcp:plugin:fmt:db", "entry:mcp:plugin:fmt:web", "entry:hooks:Stop"];
    const into = (g: ReturnType<typeof graph>, id: string) => edges(g).filter((e) => e.split(">")[1].startsWith(`${id}:`));

    it("folds what a plugin provides into one node per column, joined to the plugin node", () => {
      const g = graph(its, [], opts);
      expect(node(g, "fold:fmt@acme:skills")).toMatchObject({ label: "fmt · 3 skills, 1 command", group: "skills", plugin: "fmt@acme", beaten: 0 });
      expect(node(g, "fold:fmt@acme:mcp")).toMatchObject({ label: "fmt · 2 servers", group: "mcp", plugin: "fmt@acme" });
      expect(node(g, "fold:fmt@acme:hooks")).toMatchObject({ label: "fmt · 1 hook", group: "hooks" });
      expect(node(g, "fold:fmt@acme:agents")).toBeUndefined();
      expect(node(g, "fold:fmt@acme:memory")).toBeUndefined();
      for (const c of ["skills", "mcp", "hooks"]) expect(into(g, `fold:fmt@acme:${c}`)).toEqual([`entry:plugins:fmt@acme>fold:fmt@acme:${c}:provides`]);
      for (const m of members) expect(node(g, m), m).toBeUndefined();
      expect(node(g, "entry:plugins:fmt@acme")).toMatchObject({ plugin: "fmt@acme", group: "plugins" });
    });

    it("keeps two plugins with a skill of the same short name as two folded rows, with a plugin node for each", () => {
      const g = graph(its, [], opts);
      expect(node(g, "fold:lint@acme:skills")).toMatchObject({ label: "lint · 1 skill", plugin: "lint@acme" });
      expect(node(g, "entry:plugins:lint@acme")).toMatchObject({ label: "lint@acme", group: "plugins", plugin: "lint@acme", beaten: 0 });
      expect(edges(g)).toContain("entry:plugins:lint@acme>fold:lint@acme:skills:provides");
    });

    it("does not fold a plugin agent that another source also defines", () => {
      const g = graph(its, [], opts);
      expect(node(g, "entry:agents:reviewer")).toMatchObject({ winner: "project-shared", beaten: 1 });
      expect(into(g, "entry:agents:reviewer")).toEqual(["src:plugin>entry:agents:reviewer:beaten", "src:project-shared:/p>entry:agents:reviewer:applies"]);
    });

    it("draws nothing from the Plugin source to a folded node or a member", () => {
      for (const g of [graph(its, [], opts), graph(its, [], { ...opts, expanded: "fmt@acme" })])
        expect(g.edges.filter((e) => e.from === "src:plugin").map((e) => e.to)).toEqual(["entry:agents:reviewer"]);
    });

    it("unfolds the expanded plugin into one node per member and leaves others folded", () => {
      const g = graph(its, [], { ...opts, expanded: "fmt@acme" });
      expect(g.nodes.some((x) => x.id.startsWith("fold:fmt@acme:"))).toBe(false);
      for (const m of members) {
        expect(node(g, m), m).toMatchObject({ plugin: "fmt@acme" });
        expect(into(g, m)).toEqual([`entry:plugins:fmt@acme>${m}:provides`]);
      }
      expect(node(g, "entry:skills:fmt:deploy")).toMatchObject({ label: "fmt:deploy", group: "skills" });
      expect(node(g, "fold:lint@acme:skills")).toBeDefined();
      expect(node(g, "entry:skills:lint:deploy")).toBeUndefined();
    });

    it("an off plugin's folded nodes are off, and hidden without showOff", () => {
      const list: Plugin[] = [{ id: "lint@acme", source: "marketplace", enabled: false }];
      const g = graph(its, list, opts);
      expect(node(g, "fold:lint@acme:skills")).toMatchObject({ state: "off", reason: "Plugin disabled here" });
      expect(node(g, "entry:plugins:lint@acme")).toMatchObject({ state: "off" });
      expect(node(g, "fold:fmt@acme:skills")?.state).toBeUndefined();
      const h = graph(its, list, { ...opts, showOff: false });
      expect(node(h, "fold:lint@acme:skills")).toBeUndefined();
      expect(node(h, "entry:plugins:lint@acme")).toBeUndefined();
      expect(node(h, "fold:fmt@acme:skills")).toBeDefined();
    });
  });

  it("ignores items with an error", () => {
    expect(graph([item({ kind: "mcp", name: "bad", error: "invalid-json: x" })], [], opts)).toEqual({ nodes: [], edges: [] });
  });

  it("is empty for no items", () => {
    expect(graph([], [], opts)).toEqual({ nodes: [], edges: [] });
    expect(graph([], [], { showOff: false, name })).toEqual({ nodes: [], edges: [] });
  });
});

describe("synced plugins", () => {
  const cloud = { layer: "plugin", fromPlugin: "ops@synced" } as const;
  const market = { layer: "plugin", fromPlugin: "fmt@acme" } as const;

  it("come from claude.ai: the plugin node and its rows carry that origin and load from the claude.ai source", () => {
    const its = [item({ kind: "skill", name: "run", ...cloud }), item({ kind: "skill", name: "lint", ...market })];
    const g = graph(its, [], opts);
    expect(node(g, "entry:plugins:ops@synced")).toMatchObject({ origin: "claude-ai" });
    expect(node(g, "fold:ops@synced:skills")).toMatchObject({ origin: "claude-ai" });
    expect(node(g, "fold:fmt@acme:skills")?.origin).toBeUndefined();
    expect(edges(g)).toContain("src:claude-ai>entry:plugins:ops@synced:loads");
    expect(edges(g).filter((e) => e.startsWith("src:") && e.includes("fmt@acme"))).toEqual([]);
  });

  it("load a hook that only synced plugins provide from claude.ai, and one shared with a marketplace plugin from both", () => {
    const hook = (name: string, o: typeof cloud | typeof market | { layer: "plugin"; fromPlugin: string }) => item({ kind: "hook", name, ...o });
    const its = [hook("Stop", cloud), hook("Stop", { layer: "plugin", fromPlugin: "dev@synced" }), hook("Start", cloud), hook("Start", market)];
    const e = edges(graph(its, [], opts)).filter((x) => x.startsWith("src:"));
    expect(e).toContain("src:claude-ai>entry:hooks:Stop:loads");
    expect(e).not.toContain("src:plugin>entry:hooks:Stop:loads");
    expect(e).toContain("src:claude-ai>entry:hooks:Start:loads");
    expect(e).toContain("src:plugin>entry:hooks:Start:loads");
  });
});

describe("plugins installed for other projects", () => {
  it("leave no node, folded row or edge in a project they are not installed for", () => {
    const only = { id: "ck@m", source: "marketplace" as const, enabled: true, projects: ["/e"], enabledIn: ["/e"] };
    const its = [item({ kind: "skill", name: "go", layer: "plugin", fromPlugin: "ck@m" })];
    const g = graph(its, [only], opts);
    expect(g.nodes.filter((n) => n.group !== "source")).toEqual([]);
    expect(graph(its, [only], { ...opts, project: "/e" }).nodes.map((n) => n.id)).toContain("fold:ck@m:skills");
  });
});

describe("plugins that share a name", () => {
  const official = { layer: "plugin", fromPlugin: "sp@official" } as const;
  const synced = { layer: "plugin", fromPlugin: "sp@synced" } as const;
  const its = [
    item({ kind: "skill", name: "brainstorming", ...official }),
    item({ kind: "skill", name: "brainstorming", ...synced }),
    item({ kind: "skill", name: "debugging", ...official }),
    item({ kind: "skill", name: "debugging", ...synced }),
    item({ kind: "agent", name: "rev", value: { frontmatter: { skills: ["sp:brainstorming"] }, body: "" }, ...shared }),
  ];
  const uses = (g: ReturnType<typeof graph>) => edges(g).filter((e) => e.endsWith(":uses"));

  it("folds each plugin into its own row, labelled with its marketplace", () => {
    const g = graph(its, [], opts);
    expect(node(g, "fold:sp@official:skills")).toMatchObject({ label: "sp (official) · 2 skills", plugin: "sp@official" });
    expect(node(g, "fold:sp@synced:skills")).toMatchObject({ label: "sp (synced) · 2 skills", plugin: "sp@synced" });
    expect(g.nodes.filter((x) => x.label.startsWith("sp:"))).toEqual([]);
    expect(g.edges.filter((e) => e.from === "src:plugin")).toEqual([]);
    expect(edges(g)).toContain("entry:plugins:sp@official>fold:sp@official:skills:provides");
    expect(edges(g)).toContain("entry:plugins:sp@synced>fold:sp@synced:skills:provides");
  });

  it("opens only the selected plugin's own members", () => {
    const g = graph(its, [], { ...opts, expanded: "sp@official" });
    expect(node(g, "entry:skills:sp:brainstorming@official")).toMatchObject({ label: "sp:brainstorming", plugin: "sp@official" });
    expect(node(g, "entry:skills:sp:brainstorming@synced")).toBeUndefined();
    expect(node(g, "fold:sp@official:skills")).toBeUndefined();
    expect(node(g, "fold:sp@synced:skills")).toBeDefined();
  });

  it("an agent naming such a skill uses it from each plugin's row", () => {
    expect(uses(graph(its, [], opts))).toEqual(["fold:sp@official:skills>entry:agents:rev:uses", "fold:sp@synced:skills>entry:agents:rev:uses"]);
  });
});

describe("only", () => {
  const its = [...three, item({ kind: "hook", name: "Stop", ...shared })];
  const g = graph(its, [], opts);

  it("keeps every node without a column", () => {
    expect(only(g)).toBe(g);
  });

  it("keeps one column and only the sources that draw into it", () => {
    const m = only(g, "hooks");
    expect(m.nodes.map((x) => x.id)).toEqual(["entry:hooks:Stop", "src:project-shared:/p"]);
    expect(edges(m)).toEqual(["src:project-shared:/p>entry:hooks:Stop:loads"]);
  });
});

describe("rule", () => {
  const its = [
    ...three,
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
  const g = graph(its, [], { ...opts, expanded: "fmt@acme" });

  it("names the order for an entry with a winner", () => {
    expect(at(g, "entry:mcp:github")).toBe("The first source in this order applies: Managed, Project local, Project, Global, Plugin, claude.ai.");
  });

  it("says every source counts where nothing is beaten, even before a project is picked", () => {
    expect(at(g, "entry:hooks:Stop")).toBe("All of these run; none overrides another.");
    const open = graph([item({ kind: "hook", name: "Stop", ...shared })], [], { showOff: true, name });
    expect(at(open, "entry:hooks:Stop")).toBe("All of these run; none overrides another.");
  });

  it("explains a plugin's namespaced entry", () => {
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

  it("explains a folded node and a plugin known only through what it provides", () => {
    const f = graph(its, [], opts);
    expect(at(f, "fold:fmt@acme:skills")).toBe("Provided by plugin fmt and defined nowhere else, so none of these overrides or loses to another source.");
    expect(at(f, "entry:plugins:fmt@acme")).toBe("No settings file in view enables plugin fmt; it shows for what it provides.");
    const enabled = graph([...its, item({ kind: "plugin", name: "fmt@acme", value: true })], [], opts);
    expect(at(enabled, "entry:plugins:fmt@acme")).toBe("The first source in this order applies: Managed, Project local, Project, Global.");
  });

  it("has no rule for a source", () => {
    expect(rule(g, node(g, "src:global")!)).toBeUndefined();
  });
});

describe("related and highlight", () => {
  const its = [...three, item({ kind: "mcp", name: "solo" }), item({ kind: "hook", name: "Stop", ...shared })];
  const g = graph(its, [], opts);

  it("selecting an entry lights its sources, including beaten ones", () => {
    expect([...related(g, ["entry:mcp:github"])].sort()).toEqual(["entry:mcp:github", "src:global", "src:project-local:/p", "src:project-shared:/p"]);
  });

  it("selecting a source lights the entries it defines", () => {
    expect([...related(g, ["src:project-shared:/p"])].sort()).toEqual(["entry:hooks:Stop", "entry:mcp:github", "src:project-shared:/p"]);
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

describe("agent relations", () => {
  const agent = (frontmatter: Record<string, unknown>, o: Partial<Item> = {}) => item({ kind: "agent", name: "rev", value: { frontmatter, body: "" }, ...o });
  const uses = (g: ReturnType<typeof graph>) => edges(g).filter((e) => e.endsWith(":uses"));

  it("agentUses reads string entries and ignores inline servers, missing fields and plugin servers", () => {
    expect(agentUses(agent({ skills: ["a", "fmt:b"], mcpServers: ["gh", { inline: { command: "x" } }, 3] }))).toEqual({ skills: ["a", "fmt:b"], servers: ["gh"] });
    expect(agentUses(agent({}))).toEqual({ skills: [], servers: [] });
    expect(agentUses(agent({ skills: "a", mcpServers: "gh" }))).toEqual({ skills: [], servers: [] });
    expect(agentUses(item({ kind: "agent", name: "x", value: null }))).toEqual({ skills: [], servers: [] });
    expect(agentUses(agent({ skills: ["a"], mcpServers: ["gh"] }, { layer: "plugin", fromPlugin: "fmt@acme" }))).toEqual({ skills: ["a"], servers: [] });
  });

  const base = [item({ kind: "skill", name: "deploy" }), item({ kind: "mcp", name: "github" }), item({ kind: "skill", name: "other" })];

  it("a project agent naming a global skill and server draws one uses edge from each", () => {
    const g = graph([...base, agent({ skills: ["deploy", "ghost"], mcpServers: ["github", "nope", { gh: {} }] }, shared)], [], opts);
    expect(uses(g)).toEqual(["entry:mcp:github>entry:agents:rev:uses", "entry:skills:deploy>entry:agents:rev:uses"]);
  });

  it("a server name never reaches a claude.ai connector of the same name", () => {
    const its = [item({ kind: "mcp", name: "github" }), item({ kind: "mcp", name: "github", keyPath: ["claudeAiMcpEverConnected"] }), agent({ mcpServers: ["github"] }, shared)];
    expect(uses(graph(its, [], opts))).toEqual(["entry:mcp:github>entry:agents:rev:uses"]);
  });

  it("a name that matches nothing draws none", () => {
    expect(uses(graph([...base, agent({ skills: ["missing"], mcpServers: ["missing"] }, shared)], [], opts))).toEqual([]);
  });

  it("matches a plugin skill and server by their namespaced names, and a bare name only the plain entry", () => {
    const fmt = { layer: "plugin", fromPlugin: "fmt@acme" } as const;
    const its = [item({ kind: "skill", name: "deploy", ...fmt }), item({ kind: "mcp", name: "github", ...fmt }), item({ kind: "mcp", name: "github" }), agent({ skills: ["deploy"], mcpServers: ["github"] }, shared)];
    expect(uses(graph(its, [], { ...opts, expanded: "fmt@acme" }))).toEqual(["entry:mcp:github>entry:agents:rev:uses"]);
    const named = agent({ skills: ["fmt:deploy"], mcpServers: ["plugin:fmt:github"] }, shared);
    expect(uses(graph([...its.slice(0, 3), named], [], { ...opts, expanded: "fmt@acme" }))).toEqual(["entry:mcp:plugin:fmt:github>entry:agents:rev:uses", "entry:skills:fmt:deploy>entry:agents:rev:uses"]);
  });

  it("draws from the folded row when the skill sits in a folded plugin, and to the agent's folded row", () => {
    const fmt = { layer: "plugin", fromPlugin: "fmt@acme" } as const;
    const its = [item({ kind: "skill", name: "deploy", ...fmt }), item({ kind: "agent", name: "bot", value: { frontmatter: { skills: ["fmt:deploy"] }, body: "" }, ...fmt }), agent({ skills: ["fmt:deploy"] }, shared)];
    expect(uses(graph(its, [], opts))).toEqual(["fold:fmt@acme:skills>entry:agents:rev:uses", "fold:fmt@acme:skills>fold:fmt@acme:agents:uses"]);
    const own = [its[0], agent({ skills: ["fmt:deploy"] }, { ...fmt, name: "bot" })];
    expect(uses(graph(own, [], opts))).toEqual(["fold:fmt@acme:skills>fold:fmt@acme:agents:uses"]);
    expect(uses(graph(own, [], { ...opts, expanded: "fmt@acme" }))).toEqual(["entry:skills:fmt:deploy>entry:agents:bot:uses"]);
  });

  it("draws no edge to or from an entry that showOff hides", () => {
    const its = [item({ kind: "mcp", name: "github" }), item({ kind: "mcp", name: "s", layer: "plugin", fromPlugin: "fmt@acme" }), agent({ mcpServers: ["github"] }, shared)];
    const off = [{ id: "fmt@acme", enabled: false } as Plugin];
    expect(uses(graph(its, off, { ...opts, showOff: false, expanded: "fmt@acme" }))).toEqual(["entry:mcp:github>entry:agents:rev:uses"]);
    const gone = agent({ mcpServers: ["plugin:fmt:s"] }, shared);
    expect(uses(graph([its[1], gone], off, { ...opts, showOff: false, expanded: "fmt@acme" }))).toEqual([]);
  });

  it("uses the winning source's frontmatter", () => {
    const its = [...base, agent({ skills: ["other"] }), agent({ skills: ["deploy"] }, shared)];
    expect(uses(graph(its, [], opts))).toEqual(["entry:skills:deploy>entry:agents:rev:uses"]);
  });

  it("selecting the agent lights its skills and servers, and a skill lights its agents", () => {
    const g = graph([...base, agent({ skills: ["deploy"], mcpServers: ["github"] }, shared)], [], opts);
    const lit = related(g, ["entry:agents:rev"]);
    expect(lit.has("entry:skills:deploy") && lit.has("entry:mcp:github")).toBe(true);
    expect(lit.has("entry:skills:other")).toBe(false);
    expect(related(g, ["entry:skills:deploy"]).has("entry:agents:rev")).toBe(true);
  });
});
