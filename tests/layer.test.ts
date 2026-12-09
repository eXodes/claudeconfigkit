import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { itemLayer, layerMark, markFor, mixesLayers, type LayerKey } from "../src/lib/views/layer";
import type { Item } from "../src/lib/scan/model";

describe("layerMark", () => {
  const letters: [LayerKey, string, string, string][] = [
    ["managed", "M", "Managed", "--layer-managed"],
    ["desktop", "D", "Claude Desktop", "--layer-desktop"],
    ["global", "G", "Global", "--layer-global"],
    ["project-shared", "P", "Project", "--layer-project"],
    ["project-local", "L", "Project local", "--layer-local"],
  ];
  for (const [key, letter, label, token] of letters) {
    it(`maps ${key}`, () => {
      expect(layerMark(key)).toEqual({ key, letter, label, token });
    });
  }

  it("maps plugin to an icon", () => {
    expect(layerMark("plugin")).toEqual({ key: "plugin", icon: "plug", label: "Plugin", token: "--layer-plugin" });
  });

  it("maps claude-ai to an icon", () => {
    expect(layerMark("claude-ai")).toEqual({ key: "claude-ai", icon: "cloud", label: "claude.ai", token: "--layer-claude-ai" });
  });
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

describe("LayerMark decorative", () => {
  const src = readFileSync("src/components/LayerMark.svelte", "utf8");
  it("can hide itself from assistive tech", () => {
    expect(src).toContain("decorative");
    expect(src).toContain('aria-hidden="true"');
  });
});
