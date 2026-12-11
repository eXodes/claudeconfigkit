import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { itemLayer, layerMark, markFor, mixesLayers, storedIn, type LayerKey } from "../src/lib/views/layer";
import { SYNCED_SKILL, type Item } from "../src/lib/scan/model";

describe("layerMark", () => {
  const marks: [LayerKey, string, string, string][] = [
    ["managed", "shield", "Managed", "--layer-managed"],
    ["desktop", "monitor", "Claude Desktop", "--layer-desktop"],
    ["global", "globe", "Global", "--layer-global"],
    ["project-shared", "folder", "Project", "--layer-project"],
    ["project-local", "folder-dashed", "Project local", "--layer-local"],
    ["plugin", "plug", "Plugin", "--layer-plugin"],
    ["claude-ai", "cloud", "claude.ai", "--layer-claude-ai"],
  ];
  for (const [key, icon, label, token] of marks) {
    it(`maps ${key} to an icon`, () => {
      const m = layerMark(key);
      expect(m).toEqual({ key, icon, label, token });
      expect(m).not.toHaveProperty("letter");
    });
  }
});

describe("mixesLayers", () => {
  it("is false for none or one source", () => {
    expect(mixesLayers([])).toBe(false);
    expect(mixesLayers([{ layer: "global" }, { layer: "global" }])).toBe(false);
  });

  it("is true for two distinct layers", () => {
    expect(mixesLayers([{ layer: "global" }, { layer: "plugin" }])).toBe(true);
  });

  it("ignores undefined layers", () => {
    expect(mixesLayers([{ layer: "global" }, {}])).toBe(false);
  });
});

describe("markFor", () => {
  const item = (o: Partial<Item>): Item => ({ id: "x", kind: "setting", name: "n", layer: "global", file: "/a", value: 1, readonly: false, ...o });

  it("returns the layer of the first item in the file", () => {
    const items = [item({ file: "/a", layer: "global" }), item({ file: "/b", layer: "project-local" })];
    expect(markFor(items, "/b")).toBe("project-local");
  });

  it("returns claude-ai for a synced skill", () => {
    expect(markFor([item({ file: "/s", kind: "skill", name: "anthropic-skills:pdf", readonly: true })], "/s")).toBe("claude-ai");
  });

  it("is undefined for an unknown file", () => {
    expect(markFor([item({})], "/gone")).toBeUndefined();
  });
});

describe("itemLayer", () => {
  const item = (o: Partial<Item>): Item => ({ id: "x", kind: "mcp", name: "n", layer: "global", file: "/a", value: 1, readonly: false, ...o });

  it("returns claude-ai for a claude.ai connector", () => {
    expect(itemLayer(item({ keyPath: ["claudeAiMcpEverConnected", "0"] }))).toBe("claude-ai");
  });

  it("keeps the stored layer for other MCP servers", () => {
    expect(itemLayer(item({ keyPath: ["mcpServers", "db"] }))).toBe("global");
  });
});

describe("storedIn", () => {
  const item = (o: Partial<Item>): Item => ({ id: "x", kind: "setting", name: "n", layer: "global", file: "/a", value: 1, readonly: false, ...o });

  it("keeps the stored layer of a synced skill", () => {
    expect(storedIn(item({ kind: "skill", name: `${SYNCED_SKILL}pdf` }))).toBe("global");
  });

  it("puts a project's state in the local layer, or the shared one for the whole project", () => {
    const state = item({ kind: "skill-state", layer: "project-local", project: "/a/app" });
    expect(storedIn(state)).toBe("project-local");
    expect(storedIn(state, true)).toBe("project-shared");
  });

  it("ignores the whole-project tick on a state without a project", () => {
    expect(storedIn(item({ kind: "plugin-state" }), true)).toBe("global");
  });

  it("ignores the whole-project tick on a non-state item", () => {
    expect(storedIn(item({ project: "/a/app", layer: "project-local" }), true)).toBe("project-local");
  });
});

describe("LayerMark decorative", () => {
  const src = readFileSync("src/components/LayerMark.svelte", "utf8");
  it("can hide itself from assistive tech", () => {
    expect(src).toContain("decorative");
    expect(src).toContain('aria-hidden="true"');
  });

  it("renders the icon only, 13px by default", () => {
    expect(src).not.toContain("letter");
    expect(src).toMatch(/size = 13/);
  });
});

describe("layer icons", () => {
  it("draws every layer icon", () => {
    const icon = readFileSync("src/components/Icon.svelte", "utf8");
    for (const n of ["shield", "monitor", "globe", "folder", "folder-dashed", "plug", "cloud"])
      expect(icon, n).toMatch(new RegExp(`\\{(#|:else )if name === "${n}"\\}`));
  });
});

describe("letters are gone", () => {
  for (const f of ["src/pages/Map.svelte", "src/pages/Landing.svelte", "src/components/LayerMark.svelte"]) {
    it(f, () => expect(readFileSync(f, "utf8")).not.toMatch(/\.letter|text\.mark/));
  }
});
