import { describe, expect, it, vi } from "vitest";
import { buildMessages, newTurn, runTurn } from "../../src/lib/claude/ask.svelte";
import type { Item } from "../../src/lib/scan/model";

const done = (id: number, prompt: string, text: string) => ({ ...newTurn(id, prompt), text, status: "done" as const });
const scope: Item = { id: "i1", kind: "setting", name: "model", layer: "global", file: "/h/.claude/settings.json", keyPath: ["model"], value: "x", readonly: false };
const o = { redact: [] as string[] };

describe("runTurn", () => {
  it("ends the turn in error when building messages throws", async () => {
    const bad = done(0, "a", "A");
    bad.proposals.push({ status: "applied", include: true } as never);
    const t = newTurn(1, "q");
    const sample = vi.fn();
    await runTurn(t, sample as never, [bad], {}, new AbortController().signal);
    expect(t.status).toBe("error");
    expect(t.error).toBeTruthy();
    expect(sample).not.toHaveBeenCalled();
  });

  it("a read_item event records the item id", async () => {
    const t = newTurn(0, "q");
    const sample = async (_m: unknown, opts: { tools: { name: string; execute: (i: unknown) => Promise<unknown> }[] }) => {
      for (const [name, input] of [["read_item", { item_id: "x" }], ["list_items", {}], ["propose_change", { item_id: "x", new_value: 1 }]] as const) await opts.tools.find((x) => x.name === name)!.execute(input).catch(() => {});
      return { text: "", truncated: false, modelApplied: "m" };
    };
    await runTurn(t, sample as never, [], {}, new AbortController().signal);
    expect(t.events[0].itemId).toBe("x");
    expect(t.events[1].itemId).toBeUndefined();
    expect(t.events[2].name).toBe("propose_change");
    expect(t.events[2].itemId).toBeUndefined();
  });
});

describe("buildMessages", () => {
  it("pairs prior turns that have text, then the instructions and request", () => {
    const m = buildMessages("now", [done(0, "a", "A"), done(1, "b", ""), done(2, "c", "C")], o);
    expect(m.map((x) => x.role)).toEqual(["user", "assistant", "user", "assistant", "user"]);
    expect(m[0].content).toBe("a");
    expect(m[3].content).toBe("C");
    const last = m[4].content as string;
    expect(last.startsWith("You are the assistant inside ClaudeConfigKit")).toBe(true);
    expect(last.endsWith("User request:\nnow")).toBe(true);
  });

  it("names the scoped item", () => {
    const last = buildMessages("q", [], { ...o, scope })[0].content as string;
    expect(last).toContain(`The user opened this from the item "model" (setting, id i1, file /h/.claude/settings.json). Start there.`);
    expect(buildMessages("q", [], o)[0].content).not.toContain("opened this from");
  });

  it("adds the proposals-only line only when quick", () => {
    const line = "Make every change with propose_change.";
    expect(buildMessages("q", [], { ...o, quick: true })[0].content).toContain(line);
    expect(buildMessages("q", [], { ...o, quick: false })[0].content).not.toContain(line);
    expect(buildMessages("q", [], o)[0].content).not.toContain(line);
  });

  it("appends the proposals note to a prior answer", () => {
    const t = done(0, "a", "A");
    t.proposals.push({ p: { file: "/h/.claude/settings.json", keyPath: ["model"], value: "y", summary: "s" } as never, status: "discarded", include: true });
    const m = buildMessages("q", [t], { ...o, home: "/h" });
    expect(m[1].content).toMatch(/^A\n\n\[Proposals: discarded /);
  });
});
