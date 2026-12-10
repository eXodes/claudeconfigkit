import { describe, expect, it } from "vitest";
import { effective } from "../../src/lib/views/effective";
import { layerFile, overriddenBy, PREF_TABS, prefProblems, prefTab, reorder, setFrontmatterKey, targets } from "../../src/lib/views/prefs";
import { parseFrontmatter } from "../../src/lib/scan/frontmatter";
import type { Item } from "../../src/lib/scan/model";

const H = "/Users/exo";
const P = `${H}/work/app`;

describe("layerFile", () => {
  it("maps each layer to its settings file", () => {
    expect(layerFile(H, { layer: "global" })).toBe(`${H}/.claude/settings.json`);
    expect(layerFile(H, { layer: "project-shared", project: P })).toBe(`${P}/.claude/settings.json`);
    expect(layerFile(H, { layer: "project-local", project: P })).toBe(`${P}/.claude/settings.local.json`);
  });
  it("lists global first, then shared and local per project", () => {
    const t = targets([P]);
    expect(t.map((x) => x.label)).toEqual(["Global", "app (shared)", "app (local)"]);
    expect(new Set(t.map((x) => x.id)).size).toBe(3);
  });
});

const it_ = (o: Partial<Item> & Pick<Item, "layer" | "name" | "value">): Item => ({
  id: `${o.layer}:${o.project ?? ""}:${o.name}`, kind: "setting", file: "f", readonly: false, keyPath: [o.name], ...o,
});

describe("overriddenBy", () => {
  const items = [
    it_({ layer: "global", name: "model", value: "sonnet" }),
    it_({ layer: "project-local", project: P, name: "model", value: "opus" }),
    it_({ layer: "project-shared", project: P, name: "permissions", value: { defaultMode: "plan" } }),
    it_({ layer: "managed", name: "effortLevel", value: "low" }),
  ];
  const L = (label: string, layer: string) => ({ layer, label });
  it("names higher layers that set the key", () => {
    expect(overriddenBy(items, { layer: "global" }, ["model"], [P])).toEqual([L("app (local)", "project-local")]);
    expect(overriddenBy(items, { layer: "project-shared", project: P }, ["model"], [P])).toEqual([L("app (local)", "project-local")]);
    expect(overriddenBy(items, { layer: "project-local", project: P }, ["model"], [P])).toEqual([]);
  });
  it("reports the layer key with each label", () => {
    expect(overriddenBy(items, { layer: "global" }, ["model"], [P])).toEqual([{ layer: "project-local", label: "app (local)" }]);
  });
  it("checks nested keys and managed policy", () => {
    expect(overriddenBy(items, { layer: "global" }, ["permissions", "defaultMode"], [P])).toEqual([L("app (shared)", "project-shared")]);
    expect(overriddenBy(items, { layer: "global" }, ["permissions", "allow"], [P])).toEqual([]);
    expect(overriddenBy(items, { layer: "global" }, ["effortLevel"], [P])).toEqual([L("managed policy", "managed")]);
  });
  it("a managed value comes first as managed policy", () => {
    const both = [...items, it_({ layer: "managed", name: "model", value: "haiku" })];
    expect(overriddenBy(both, { layer: "global" }, ["model"], [P])[0]).toEqual({ layer: "managed", label: "managed policy" });
  });
  it("lists project-local before project-shared above a global target", () => {
    const both = [...items, it_({ layer: "project-shared", project: P, name: "model", value: "haiku" })];
    expect(overriddenBy(both, { layer: "global" }, ["model"], [P]).map((o) => o.layer)).toEqual(["project-local", "project-shared"]);
  });
  it("uses precomputed effective rows when given", () => {
    const rows = new Map([[P, effective(items, P)]]);
    expect(overriddenBy(items, { layer: "global" }, ["model"], [P], rows)).toEqual([L("app (local)", "project-local")]);
    expect(overriddenBy(items, { layer: "global" }, ["model"], [P], new Map([[P, []]]))).toEqual([]);
  });
});

describe("setFrontmatterKey", () => {
  const T = "---\nname: a\nmodel: sonnet\ndescription: d\n---\nbody\n";
  it("replaces, inserts and removes a key", () => {
    expect(setFrontmatterKey(T, "model", "opus")).toBe(T.replace("sonnet", "opus"));
    const ins = setFrontmatterKey("---\nname: a\n---\nbody\n", "model", "haiku");
    expect(ins).toBe("---\nname: a\nmodel: haiku\n---\nbody\n");
    expect(setFrontmatterKey(T, "model", undefined)).toBe("---\nname: a\ndescription: d\n---\nbody\n");
    expect(setFrontmatterKey("body\n", "model", "opus")).toBe("---\nmodel: opus\n---\nbody\n");
  });
  it("quotes values that need it and round-trips", () => {
    const out = setFrontmatterKey(T, "model", "my model: x");
    const fm = parseFrontmatter(out);
    expect(fm.ok && fm.data.model).toBe("my model: x");
    expect(setFrontmatterKey(T, "model", "sonnet[1m]")).toContain("model: sonnet[1m]\n");
  });
});

describe("prefTab", () => {
  it("lists the tab ids in display order", () => {
    expect(PREF_TABS.map((t) => t.id)).toEqual(["claude", "projects", "app"]);
  });
  it("returns the tab named by the param", () => {
    expect(prefTab("projects")).toBe("projects");
    expect(prefTab("app")).toBe("app");
  });
  it("falls back to the first tab for a missing or unknown param", () => {
    expect(prefTab(undefined)).toBe("claude");
    expect(prefTab("")).toBe("claude");
    expect(prefTab("nope")).toBe("claude");
  });
});

describe("reorder", () => {
  it("moves an entry down or up", () => {
    expect(reorder(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(reorder(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });
  it("returns an equal list for a no-op or out-of-range move", () => {
    const l = ["a", "b", "c"];
    for (const [f, t] of [[1, 1], [-1, 1], [1, -1], [3, 0], [0, 3]]) expect(reorder(l, f, t)).toEqual(l);
  });
  it("does not mutate the input", () => {
    const l = ["a", "b", "c"];
    reorder(l, 0, 2);
    expect(l).toEqual(["a", "b", "c"]);
  });
});

describe("prefProblems", () => {
  const ok = { drift: "5", age: "", entries: "", model: "", patterns: "" };
  const DRIFT = "Check for changes every 2 seconds or more";
  const AGE = "Use a whole number of days";
  const ENTRIES = "Use a whole number of entries";
  it("is empty for valid input, including blank retention", () => {
    expect(prefProblems(ok)).toEqual({});
    expect(prefProblems({ ...ok, age: "30", entries: "100", patterns: "foo\n\nbar.*" })).toEqual({});
  });
  it("flags drift under 2 or non-numeric", () => {
    expect(prefProblems({ ...ok, drift: "1" })).toEqual({ drift: DRIFT });
    expect(prefProblems({ ...ok, drift: "abc" })).toEqual({ drift: DRIFT });
  });
  it("flags non-integer retention", () => {
    expect(prefProblems({ ...ok, age: "1.5" })).toEqual({ age: AGE });
    expect(prefProblems({ ...ok, entries: "x" })).toEqual({ entries: ENTRIES });
    expect(prefProblems({ ...ok, age: "0", entries: "2.5" })).toEqual({ age: AGE, entries: ENTRIES });
  });
  it("flags quotes in model names", () => {
    expect(prefProblems({ ...ok, model: 'a"b' })).toEqual({ model: "Model names cannot contain quotes" });
  });
  it("flags the first invalid pattern", () => {
    expect(prefProblems({ ...ok, patterns: "ok\n(\n[" })).toEqual({ patterns: "Not a valid pattern: (" });
  });
});
