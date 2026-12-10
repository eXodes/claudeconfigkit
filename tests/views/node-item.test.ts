import { describe, expect, it } from "vitest";
import { buildModel, type Item } from "../../src/lib/scan/model";
import { listTracked } from "../../src/lib/scan/tracked";
import { createMemoryHost } from "../support/memory-host";
import { APP, homeFiles } from "../fixtures/home";
import { graph } from "../../src/lib/views/graph";
import { representative } from "../../src/lib/views/nodeItem";

let n = 0;
const item = (o: Partial<Item> & Pick<Item, "kind" | "name">): Item => ({ id: `i${n++}`, layer: "global", file: "/f", value: null, readonly: false, ...o });

describe("representative", () => {
  it("maps every graph node to an item behind it", async () => {
    const host = createMemoryHost(homeFiles());
    const { items } = await buildModel(host, await listTracked(host, [APP], true));
    const g = graph(items, [], { project: APP, showOff: true, name: (p) => p });
    expect(g.nodes.length).toBeGreaterThan(3);
    for (const x of g.nodes) expect(representative(items, x.id, APP), x.id).toBeDefined();
    expect(representative(items, `src:project-shared:${APP}`, APP)?.project).toBe(APP);
    expect(representative(items, "src:nope")).toBeUndefined();
    expect(representative(items, "entry:mcp:nope", APP)).toBeUndefined();
  });

  it("resolves source ids by layer and project", () => {
    const its = [item({ kind: "mcp", name: "a", layer: "project-local", project: "/q" }), item({ kind: "mcp", name: "a", layer: "project-local", project: "/p" }), item({ kind: "mcp", name: "a" })];
    expect(representative(its, "src:project-local:/p")?.id).toBe(its[1].id);
    expect(representative(its, "src:global")?.id).toBe(its[2].id);
    expect(representative(its, "src:project-local:/p", "/q")).toBeUndefined();
  });

  it("resolves an entry to the item of the source that applies", () => {
    const its = [item({ kind: "mcp", name: "a" }), item({ kind: "mcp", name: "a", layer: "project-local", project: "/p" }), item({ kind: "mcp", name: "a", layer: "desktop" })];
    expect(representative(its, "entry:mcp:a", "/p")?.id).toBe(its[1].id);
    expect(representative(its, "entry:mcp:a", "/q")?.id).toBe(its[0].id);
    expect(representative([its[2]], "entry:mcp:a")).toBeUndefined();
    expect(representative(its, "entry:mcp:desktop:a")?.id).toBe(its[2].id);
  });

  it("resolves a namespaced plugin skill by its prefixed name", () => {
    const its = [item({ kind: "skill", name: "deploy" }), item({ kind: "skill", name: "deploy", layer: "plugin", fromPlugin: "sp@m" })];
    expect(representative(its, "entry:skills:sp:deploy")?.id).toBe(its[1].id);
    expect(representative(its, "entry:skills:deploy")?.id).toBe(its[0].id);
  });

  it("resolves plugin servers and claude.ai connectors to their own entries", () => {
    const its = [item({ kind: "mcp", name: "x" }), item({ kind: "mcp", name: "x", layer: "plugin", fromPlugin: "sp@m" }), item({ kind: "mcp", name: "x", keyPath: ["claudeAiMcpEverConnected"] })];
    expect(representative(its, "entry:mcp:x")?.id).toBe(its[0].id);
    expect(representative(its, "entry:mcp:plugin:sp:x")?.id).toBe(its[1].id);
    expect(representative(its, "entry:mcp:claude-ai:x")?.id).toBe(its[2].id);
  });

  it("resolves a folded node and a plugin node to an item that plugin provides", () => {
    const its = [
      item({ kind: "mcp", name: "x", layer: "plugin", fromPlugin: "sp@m" }),
      item({ kind: "command", name: "go", layer: "plugin", fromPlugin: "sp@m" }),
      item({ kind: "skill", name: "deploy", layer: "plugin", fromPlugin: "sp@m" }),
      item({ kind: "plugin", name: "on@m", value: true }),
    ];
    const g = graph(its, [], { project: "/p", showOff: true, name: (p) => p });
    for (const x of g.nodes) expect(representative(its, x.id, "/p"), x.id).toBeDefined();
    expect(representative(its, "fold:sp@m:skills")?.id).toBe(its[1].id);
    expect(representative(its, "fold:sp@m:mcp")?.id).toBe(its[0].id);
    expect(representative(its, "entry:plugins:sp@m")?.id).toBe(its[0].id);
    expect(representative(its, "entry:plugins:on@m")?.id).toBe(its[3].id);
    expect(representative(its, "fold:sp@m:agents")).toBeUndefined();
    expect(representative([item({ kind: "skill", name: "a", layer: "plugin", fromPlugin: "x:y@m" })], "fold:x:y@m:skills")).toBeDefined();
  });

  it("resolves what a plugin provides when another plugin shares its name", () => {
    const its = [
      item({ kind: "skill", name: "brainstorming", layer: "plugin", fromPlugin: "sp@official" }),
      item({ kind: "skill", name: "brainstorming", layer: "plugin", fromPlugin: "sp@synced" }),
    ];
    const g = graph(its, [], { project: "/p", showOff: true, name: (p) => p, expanded: "sp@synced" });
    for (const x of g.nodes) expect(representative(its, x.id, "/p"), x.id).toBeDefined();
    expect(representative(its, "entry:skills:sp:brainstorming@synced")?.id).toBe(its[1].id);
    expect(representative(its, "fold:sp@official:skills")?.id).toBe(its[0].id);
  });

  it("skips items with an error", () => {
    expect(representative([item({ kind: "mcp", name: "a", error: "x" })], "entry:mcp:a")).toBeUndefined();
  });
});
