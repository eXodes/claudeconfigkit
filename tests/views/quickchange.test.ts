import { describe, expect, it } from "vitest";
import { newTurn, type Turn } from "../../src/lib/claude/ask.svelte";
import { quickView } from "../../src/lib/views/quickchange";

const turn = (o: Partial<Turn> = {}): Turn => ({ ...newTurn(1, "p"), ...o });

describe("quickView", () => {
  it("null gives nothing", () => {
    expect(quickView(null)).toEqual({ proposals: [], rejected: [], error: undefined, running: false, empty: false, stopped: false, truncated: false });
  });
  it("running turn", () => {
    const v = quickView(turn());
    expect(v.running).toBe(true);
    expect(v.empty).toBe(false);
  });
  it("done with nothing is empty", () => {
    expect(quickView(turn({ status: "done" })).empty).toBe(true);
  });
  it("done with only refusals is not empty", () => {
    const v = quickView(turn({ status: "done", rejected: ["nope"] }));
    expect(v.rejected).toEqual(["nope"]);
    expect(v.empty).toBe(false);
  });
  it("error turn", () => {
    const v = quickView(turn({ status: "error", error: "boom" }));
    expect(v.error).toBe("boom");
    expect(v.empty).toBe(false);
  });
  it("never exposes answer text", () => {
    expect(JSON.stringify(quickView(turn({ status: "done", text: "SECRET ANSWER" })))).not.toContain("SECRET ANSWER");
  });
  it("stopped turn", () => {
    const v = quickView(turn({ status: "stopped" }));
    expect(v.stopped).toBe(true);
    expect(v.empty).toBe(false);
  });
  it("truncated answer", () => {
    expect(quickView(turn({ status: "done", truncated: true })).truncated).toBe(true);
  });
});
