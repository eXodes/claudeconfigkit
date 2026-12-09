import { describe, expect, it } from "vitest";
import { layerMark, mixesLayers, type LayerKey } from "../src/lib/views/layer";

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
