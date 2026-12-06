import { describe, expect, it } from "vitest";
import { buildModel } from "../../src/lib/scan/model";
import { listTracked } from "../../src/lib/scan/tracked";
import { createMemoryHost } from "../support/memory-host";
import { APP, homeFiles } from "../fixtures/home";
import { graph } from "../../src/lib/views/graph";
import { representative } from "../../src/lib/views/nodeItem";

describe("representative", () => {
  it("maps every graph node to an item it owns", async () => {
    const host = createMemoryHost(homeFiles());
    const { items } = await buildModel(host, await listTracked(host, [APP], true));
    const g = graph(items, { project: APP });
    expect(g.nodes.length).toBeGreaterThan(3);
    for (const n of g.nodes) {
      const it = representative(items, n.id, APP);
      expect(it, n.id).toBeDefined();
    }
    expect(representative(items, "mcp:filesystem", APP)?.layer).toBe("desktop");
    expect(representative(items, `project:${APP}`, APP)?.project).toBe(APP);
    expect(representative(items, "plugin:fmt@acme", APP)?.kind).toBe("plugin");
    expect(representative(items, "layer:nope")).toBeUndefined();
    expect(representative(items, "mcp:corp", APP)).toBeUndefined();
  });

  it("ignores items from other projects", async () => {
    const host = createMemoryHost(homeFiles());
    const { items } = await buildModel(host, await listTracked(host, [APP], true));
    expect(representative(items, "mcp:local-stdio", "/elsewhere")).toBeUndefined();
  });

  it("resolves a plugin server node to the plugin's item", () => {
    const base = { layer: "global" as const, file: "/f", value: null, readonly: false, kind: "mcp" as const, name: "x" };
    const user = { ...base, id: "u" };
    const plug = { ...base, id: "p", layer: "plugin" as const, fromPlugin: "pl@m" };
    expect(representative([user, plug], "mcp:plugin:pl@m:x")?.id).toBe("p");
    expect(representative([user, plug], "mcp:x")?.id).toBe("u");
  });
});
