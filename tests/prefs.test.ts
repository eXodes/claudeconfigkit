import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, loadPrefs, savePrefs, type Prefs } from "../src/lib/prefs";
import { createMemoryHost } from "./support/memory-host";

const A = "/Users/exo/Library/Application Support/ClaudeConfigKit";
const F = `${A}/prefs.json`;

describe("prefs", () => {
  it("missing file gives defaults", async () => {
    expect(await loadPrefs(createMemoryHost(), A)).toEqual(DEFAULT_PREFS);
  });

  it("partial file merges over defaults", async () => {
    const h = createMemoryHost({ [F]: JSON.stringify({ projects: ["/a", "/a", 3, "/b"], driftMs: 5000, claude: { modelTier: "quick" } }) });
    expect(await loadPrefs(h, A)).toEqual({ ...DEFAULT_PREFS, projects: ["/a", "/b"], driftMs: 5000, claude: { modelTier: "quick" } });
    const home = createMemoryHost({ [F]: JSON.stringify({ projects: ["/Users/exo", "~", "/Users/exo/", "/a"] }) });
    expect((await loadPrefs(home, A)).projects).toEqual(["/a"]);
  });

  it("wrong-typed fields fall back, unknown dropped", async () => {
    const h = createMemoryHost({
      [F]: JSON.stringify({ driftMs: 100, includeDesktop: "no", disabledChecks: "x", retention: { maxAgeDays: "7", maxEntries: 50 }, claude: { modelTier: "huge", effort: "max", model: 5 }, extra: 1 }),
    });
    expect(await loadPrefs(h, A)).toEqual({ ...DEFAULT_PREFS, retention: { maxEntries: 50 } });
  });

  it("diff lines do not wrap unless the saved value is true", async () => {
    expect(DEFAULT_PREFS.wrapDiff).toBe(false);
    expect((await loadPrefs(createMemoryHost({ [F]: JSON.stringify({ wrapDiff: "yes" }) }), A)).wrapDiff).toBe(false);
    expect((await loadPrefs(createMemoryHost({ [F]: JSON.stringify({ wrapDiff: true }) }), A)).wrapDiff).toBe(true);
  });

  it("corrupt or non-object file gives defaults", async () => {
    expect(await loadPrefs(createMemoryHost({ [F]: "{nope" }), A)).toEqual(DEFAULT_PREFS);
    expect(await loadPrefs(createMemoryHost({ [F]: "[1]" }), A)).toEqual(DEFAULT_PREFS);
  });

  it("save then load round-trips atomically", async () => {
    const h = createMemoryHost();
    const p: Prefs = {
      claude: { modelTier: "complex", model: "m", effort: "high" },
      projects: ["/x"], projectMeta: { "/x": { name: "X", label: "work", hidden: true } }, includeDesktop: false, disabledChecks: ["c"], driftMs: 2000,
      retention: { maxAgeDays: 30, maxEntries: 10 }, redactPatterns: ["sk-.*"], wrapDiff: true,
    };
    await savePrefs(h, A, p);
    expect([...h.files.keys()]).toEqual([F]);
    expect(h.files.get(F)).toBe(JSON.stringify(p, null, 2) + "\n");
    expect(await loadPrefs(h, A)).toEqual(p);
  });

  it("list fields never alias the defaults", async () => {
    const p = await loadPrefs(createMemoryHost({ [F]: JSON.stringify({ driftMs: 5000 }) }), A);
    for (const k of ["projects", "disabledChecks", "redactPatterns"] as const) {
      expect(p[k]).not.toBe(DEFAULT_PREFS[k]);
      p[k].push("x");
      expect(DEFAULT_PREFS[k]).toEqual([]);
    }
  });

  it("keeps only clean project meta for tracked projects", async () => {
    const h = createMemoryHost({
      [F]: JSON.stringify({
        projects: ["/a", "/b", "/c"],
        projectMeta: { "/a": { name: "  A  ", label: "work", hidden: true }, "/b": { name: "", label: 3, hidden: false }, "/c": "x", "/gone": { name: "G" } },
      }),
    });
    expect((await loadPrefs(h, A)).projectMeta).toEqual({ "/a": { name: "A", label: "work", hidden: true } });
  });

  it("loads tree width clamped, ignoring non-numbers", async () => {
    const w = async (treeWidth: unknown) => (await loadPrefs(createMemoryHost({ [F]: JSON.stringify({ treeWidth }) }), A)).treeWidth;
    expect(await w(340)).toBe(340);
    expect(await w(50)).toBe(200);
    expect(await w(-5)).toBe(200);
    expect(await w(9000)).toBe(600);
    expect(await w("wide")).toBeUndefined();
    expect(await w(null)).toBeUndefined();
    expect(await loadPrefs(createMemoryHost(), A)).toEqual(DEFAULT_PREFS);
    expect(await loadPrefs(createMemoryHost({ [F]: "{}" }), A)).toEqual(DEFAULT_PREFS);
  });

  it("drops redact patterns that are not valid regular expressions", async () => {
    const h = createMemoryHost({ [F]: JSON.stringify({ redactPatterns: ["ok_.*", "(", "[a-", "pin"] }) });
    expect((await loadPrefs(h, A)).redactPatterns).toEqual(["ok_.*", "pin"]);
  });
});
