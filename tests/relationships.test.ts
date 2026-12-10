import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RULES, SETTING_RULES, rank, relKind, type RelKind } from "../src/lib/relationships";

const HEADINGS: [string, RelKind][] = [
  ["Settings", "settings"], ["Memory", "memory"], ["MCP servers", "mcp"], ["Plugins", "plugins"],
  ["Skills", "skills"], ["Subagents", "agents"], ["Commands", "commands"], ["Hooks", "hooks"],
];

const sections = readFileSync("docs/config-relationships.md", "utf8").split(/^## /m).slice(1);
const line = (body: string, name: string) => body.match(new RegExp(`^${name}: (.+)$`, "m"))?.[1];

describe("RULES agree with docs/config-relationships.md", () => {
  for (const [heading, kind] of HEADINGS) {
    it(kind, () => {
      const body = sections.find((s) => s.startsWith(heading))!;
      const order = (line(body, "Order") ?? line(body, "Load"))!.split(" > ").map((l) => l.replace("claude.ai", "claude-ai"));
      expect(RULES[kind]).toMatchObject({ order, mode: line(body, "Mode") });
    });
  }
});

describe("helpers", () => {
  it("relKind", () => {
    expect(relKind("mcp-state")).toBeUndefined();
    expect(relKind("agent")).toBe("agents");
  });
  it("rank", () => {
    expect(rank("skills", "project-local")).toBe(-1);
    expect(rank("mcp", "managed")).toBe(0);
  });
  it("whole settings", () => {
    expect(SETTING_RULES.whole.has("fallbackModel")).toBe(true);
  });
});
