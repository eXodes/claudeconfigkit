import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ENV_NAMES, formFields, rangeError, isSettingsFile, metaAt, PINNED, SETTINGS, settingWarnings, fieldAt, formParts, formValue, parseField, showField } from "../../src/lib/schema/settings";
import { KNOWN_KEYS } from "../../src/lib/checks/known-keys";

const schema = JSON.parse(readFileSync("schema/claude-code-settings.schema.json", "utf8"));

describe("settings meta", () => {
  it("covers every top-level schema property and every env variable", () => {
    expect(Object.keys(SETTINGS).sort()).toEqual(Object.keys(schema.properties).sort());
    expect([...ENV_NAMES].sort()).toEqual(Object.keys(schema.properties.env.properties).sort());
    for (const k of Object.keys(SETTINGS)) expect(KNOWN_KEYS.has(k)).toBe(true);
  });

  it("keeps types, enums, defaults, short descriptions and nested permissions", () => {
    expect(SETTINGS.effortLevel).toMatchObject({ type: "string", enum: ["low", "medium", "high", "xhigh"] });
    expect(SETTINGS.autoMemoryEnabled).toMatchObject({ type: "boolean", default: true });
    expect(SETTINGS.teammateDefaultModel.type).toEqual(["string", "null"]);
    expect(SETTINGS.theme.enum).toBeUndefined();
    expect(SETTINGS.theme.options).toContain("dark");
    expect(metaAt(["permissions", "defaultMode"])?.enum).toContain("plan");
    expect(SETTINGS.includeCoAuthoredBy).toMatchObject({ deprecated: true, description: "Use 'attribution' instead." });
    expect(SETTINGS.fastMode.deprecated).toBeUndefined();
    expect(SETTINGS.allowManagedHooksOnly.managed).toBe(true);
    expect(SETTINGS.cleanupPeriodDays.minimum).toBe(1);
    expect(SETTINGS.feedbackSurveyRate).toMatchObject({ minimum: 0, maximum: 1 });
    expect(SETTINGS.skillListingBudgetFraction).toMatchObject({ exclusiveMinimum: 0, maximum: 1 });
    expect(Object.entries(SETTINGS).filter(([, m]) => m.globalConfig).map(([k]) => k).sort()).toEqual(["autoConnectIde", "autoInstallIdeExtension", "diffTool", "externalEditorContext"]);
    expect(rangeError(SETTINGS.cleanupPeriodDays, 1)).toBeNull();
    for (const m of Object.values(SETTINGS)) expect((m.description ?? "").length).toBeLessThanOrEqual(160);
    expect(SETTINGS.language.description).toBe('Configure Claude\'s preferred response language (e.g., "japanese", "spanish", "french").');
  });
});

describe("settingWarnings", () => {
  it("flags type and enum mismatches for a key, nested permissions and env values", () => {
    expect(settingWarnings(["model"], "opus")).toEqual([]);
    expect(settingWarnings(["fastMode"], "yes")).toEqual(['"fastMode" should be boolean, not string']);
    expect(settingWarnings(["effortLevel"], "max")[0]).toMatch(/^"effortLevel" should be one of "low"/);
    expect(settingWarnings(["cleanupPeriodDays"], 1.5)).toEqual(['"cleanupPeriodDays" should be integer, not number']);
    expect(settingWarnings(["skillListingBudgetFraction"], 1)).toEqual([]);
    expect(settingWarnings(["teammateDefaultModel"], null)).toEqual([]);
    expect(settingWarnings(["permissions"], { defaultMode: "yolo", allow: [] })[0]).toMatch(/^"permissions.defaultMode" should be one of/);
    expect(settingWarnings(["permissions", "allow"], "Bash")).toEqual(['"permissions.allow" should be array, not string']);
    expect(settingWarnings(["env"], { A: "1", B: 2 })).toEqual(['"env.B" should be string, not integer']);
    expect(settingWarnings(["bogusKey"], 1)).toEqual([]);
    expect(settingWarnings(["cleanupPeriodDays"], 0)).toEqual(['"cleanupPeriodDays" should be at least 1']);
    expect(settingWarnings(["feedbackSurveyRate"], 1.5)).toEqual(['"feedbackSurveyRate" should be at most 1']);
    expect(settingWarnings(["skillListingBudgetFraction"], 0)).toEqual(['"skillListingBudgetFraction" should be more than 0']);
    expect(settingWarnings(["maxEffortLevel"], "ultra")[0]).toMatch(/^"maxEffortLevel" should be one of/);
    expect(settingWarnings(["hooks", "Stop", "0"], 1)).toEqual([]);
  });

  it("checks every key of a whole file", () => {
    expect(settingWarnings([], { fastMode: 1, model: "x", verbose: "no" })).toEqual(['"fastMode" should be boolean, not integer', '"verbose" should be boolean, not string']);
    expect(settingWarnings([], [1])).toEqual([]);
  });

  it("knows settings files", () => {
    expect(isSettingsFile("/Users/exo/.claude/settings.json")).toBe(true);
    expect(isSettingsFile("/w/app/.claude/settings.local.json")).toBe(true);
    expect(isSettingsFile("/Users/exo/.claude.json")).toBe(false);
    expect(isSettingsFile("/w/app/.mcp.json")).toBe(false);
  });
});

describe("formFields", () => {
  const fields = formFields();
  const ids = fields.map((f) => f.key.join("."));

  it("lists scalar keys only, pinned first", () => {
    expect(ids.slice(0, PINNED.length)).toEqual(PINNED);
    for (const k of ["permissions", "env", "hooks", "permissions.allow", "availableModels", "includeCoAuthoredBy", "allowManagedHooksOnly", "$schema", "forceLoginOrgUUID", "autoConnectIde", "diffTool", "externalEditorContext", "autoInstallIdeExtension"])
      expect(ids).not.toContain(k);
    expect(fields.find((f) => f.key.join(".") === "effortLevel")).toMatchObject({ type: "select", options: ["low", "medium", "high", "xhigh"] });
    expect(fields.find((f) => f.key[0] === "theme")).toMatchObject({ type: "text", suggest: expect.arrayContaining(["dark"]) });
    expect(fields.find((f) => f.key[0] === "cleanupPeriodDays")?.type).toBe("int");
    expect(fields.find((f) => f.key[0] === "maxEffortLevel")).toMatchObject({ type: "select", options: ["low", "medium", "high", "xhigh", "max"] });
    expect(fields.find((f) => f.key[0] === "teammateDefaultModel")?.type).toBe("text");
    expect(fields.find((f) => f.key.join(".") === "permissions.blockWritesOutsideWorkingDirectories")?.type).toBe("bool");
  });
});

describe("typed fields", () => {
  const f = (...k: string[]) => fieldAt(k)!;

  it("records array item types and types lists and hidden keys", () => {
    expect(SETTINGS.claudeMdExcludes.items?.type).toBe("string");
    expect(metaAt(["permissions", "allow"])?.items?.type).toBe("string");
    expect(f("model").type).toBe("text");
    expect(f("claudeMdExcludes").type).toBe("list");
    expect(f("fastMode").type).toBe("bool");
    expect(f("includeCoAuthoredBy").type).toBe("bool");
    expect(fieldAt(["env"])).toBeNull();
    expect(fieldAt(["sshConfigs"])).toBeNull();
    expect(formFields().some((x) => x.type === "list" || x.key[0] === "includeCoAuthoredBy")).toBe(false);
  });

  it("parses control text into values", () => {
    expect(parseField(f("model"), " opus ")).toEqual({ value: "opus" });
    expect(parseField(f("model"), "  ")).toEqual({ value: undefined });
    expect(parseField(f("fastMode"), "off")).toEqual({ value: false });
    expect(parseField(f("claudeMdExcludes"), "a\n\n b \n")).toEqual({ value: ["a", "b"] });
    expect(parseField(f("cleanupPeriodDays"), "1.5")).toBe("Use a whole number");
    expect(parseField(f("cleanupPeriodDays"), "0")).toBe("cleanupPeriodDays must be at least 1");
    expect(showField(["a", "b"])).toBe("a\nb");
    expect(showField(true)).toBe("on");
  });

  it("keeps a cleared list as an empty list", () => {
    expect(parseField(f("allowedHttpHookUrls"), "")).toEqual({ value: [] });
    expect(parseField(f("claudeMdExcludes"), " \n \n")).toEqual({ value: [] });
    const base = { deny: ["Read(.env)"] };
    expect(formValue(formParts(["permissions"], base)!, base, { deny: "" })).toEqual({ value: { deny: [] } });
  });

  it("does not add an absent list that was cleared", () => {
    const base = { defaultMode: "plan" };
    expect(formValue(formParts(["permissions"], base)!, base, { allow: "" })).toStrictEqual({ value: base });
    expect(formValue(formParts(["permissions"], undefined)!, undefined, { allow: "" })).toEqual({ value: undefined });
    expect(formValue(formParts(["allowedHttpHookUrls"], undefined)!, undefined, { "": "" })).toEqual({ value: undefined });
  });

  it("rejects numbers too large to be finite", () => {
    expect(parseField(f("cleanupPeriodDays"), "9".repeat(400))).toBe("Use a number");
  });

  it("offers a form only for values that fit", () => {
    expect(formParts(["model"], "opus")).toHaveLength(1);
    expect(formParts(["model"], "a\nb")).toBeNull();
    expect(formParts(["fastMode"], "yes")).toBeNull();
    expect(formParts(["claudeMdExcludes"], [1])).toBeNull();
    expect(formParts(["env"], {})).toBeNull();
    expect(formParts(["permissions"], { allow: [] })!.map((p) => p.name)).toContain("defaultMode");
    expect(formParts(["permissions"], { allow: "Bash" })).toBeNull();
    expect(formParts(["permissions"], "x")).toBeNull();
  });

  it("changes only edited parts", () => {
    const base = { allow: [], custom: 1, defaultMode: "plan" };
    const parts = formParts(["permissions"], base)!;
    expect(formValue(parts, base, {})).toEqual({ value: base });
    expect(formValue(parts, base, { deny: "Read(.env)", defaultMode: "" })).toEqual({ value: { allow: [], custom: 1, deny: ["Read(.env)"] } });
    expect(formValue(formParts(["model"], "opus")!, "opus", { "": "" })).toEqual({ value: undefined });
    expect(typeof formValue(formParts(["cleanupPeriodDays"], 5)!, 5, { "": "abc" })).toBe("string");
  });

  it("does not create an empty permissions object", () => {
    const parts = formParts(["permissions"], undefined)!;
    expect(formValue(parts, undefined, { deny: "", defaultMode: "" })).toEqual({ value: undefined });
    expect(formValue(parts, {}, { deny: "" })).toEqual({ value: {} });
  });
});
