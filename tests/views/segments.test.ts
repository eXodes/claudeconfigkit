import { describe, expect, it } from "vitest";
import { segments, toolLabel, type ToolEvent } from "../../src/lib/views/segments";

const ev = (name: string, at: number, ok = true): ToolEvent => ({ name, label: name, ok, at });

describe("segments", () => {
  it("splits text at event offsets", () => {
    const [a, b] = [ev("a", 2), ev("b", 5)];
    expect(segments("ab cd", [a, b])).toEqual([
      { t: "text", v: "ab" },
      { t: "tool", e: a },
      { t: "text", v: " cd" },
      { t: "tool", e: b },
    ]);
  });

  it("keeps events with the same offset in call order", () => {
    const [a, b] = [ev("a", 1), ev("b", 1)];
    expect(segments("xy", [a, b])).toEqual([
      { t: "text", v: "x" },
      { t: "tool", e: a },
      { t: "tool", e: b },
      { t: "text", v: "y" },
    ]);
  });

  it("clamps an offset past the end", () => {
    const a = ev("a", 99);
    expect(segments("xy", [a])).toEqual([{ t: "text", v: "xy" }, { t: "tool", e: a }]);
  });

  it("drops empty text segments", () => {
    const a = ev("a", 0);
    expect(segments("", [a])).toEqual([{ t: "tool", e: a }]);
    expect(segments("", [])).toEqual([]);
  });
});

describe("toolLabel", () => {
  it("labels tools from input only", () => {
    expect(toolLabel("list_items", { kind: "mcp" })).toBe("List items · mcp");
    expect(toolLabel("list_items", { query: "x".repeat(200) })).toHaveLength(60);
    expect(toolLabel("list_items", {})).toBe("List items");
    expect(toolLabel("read_item", { item_id: "x" })).toBe("Read item");
    expect(toolLabel("read_item", { item_id: "x" }, "foo")).toBe("Read item · foo");
    expect(toolLabel("read_item", { item_id: "x" }, "y".repeat(200))).toHaveLength(60);
    expect(toolLabel("list_findings", null)).toBe("List findings");
    expect(toolLabel("propose_change", {})).toBe("Propose change");
    expect(toolLabel("other", {})).toBe("other");
  });
});
