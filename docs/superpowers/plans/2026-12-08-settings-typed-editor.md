# Typed Settings Inputs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Edit `settings.json` keys in Home with controls that match their schema type.

**Architecture:** The field model in `src/lib/schema/settings.ts` gains string lists plus pure parse/fit helpers. A new `SettingInput.svelte` renders one control and is shared by Preferences and the Home editor. `Editor.svelte` gets a form mode over the same save path.

**Tech Stack:** Svelte 5 runes, TypeScript, Vitest (happy-dom for components).

**Spec:** `docs/superpowers/specs/2026-12-08-settings-typed-editor-design.md`

## Global Constraints

- No change to `write.ts`, `actions.ts`, `history/`, `host.ts` or the `index.html` manifest. No new dependencies.
- A field the user has not edited keeps its original value exactly.
- Invalid input never removes a key.
- No spec or task references in code, tests or comments.
- Gates: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.

## Review Focus

- Untouched `"allow": []` or padded strings in `permissions` must survive a save of another sub-field (Task 3).
- Non-numeric text in a number field disables Save and never removes the key (Task 3).
- A value that does not match its schema type opens as JSON (Task 3).
- Clearing a field saves as key removal, with no JSON parse of empty text (Task 3).
- A conflict raised from the form must reload into a correctly chosen editor (Task 3).

---

### Task 1: Field model

**Files:**
- Modify: `scripts/gen-settings-meta.mjs`, `src/lib/schema/settings-meta.json` (generated), `src/lib/schema/settings.ts`
- Test: `tests/schema/settings.test.ts`

**Interfaces — Produces** (all exported from `settings.ts`):
- `Meta.items?: { type?: string; enum?: unknown[] }`
- `Field.type` adds `"list"`
- `fieldAt(keyPath: string[]): Field | null`
- `showField(v: unknown): string` — `undefined` → `""`, boolean → `"on"`/`"off"`, array → `join("\n")`, else `String(v)`
- `parseField(f: Field, s: string): { value: unknown } | string` — a string result is the error message
- `type Part = { name: string; field: Field }` — `name` is `""` for a one-control form, else the `permissions` sub-key
- `formParts(keyPath: string[], value: unknown): Part[] | null` — `null` means JSON only
- `formValue(parts: Part[], base: unknown, drafts: Record<string, string>): { value: unknown } | string`

- [ ] **Step 1: Write the failing tests** (append; extend the import)

```ts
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
});
```

- [ ] **Step 2:** `npx vitest run tests/schema/settings.test.ts` — FAIL (`fieldAt` is not a function).

- [ ] **Step 3: Implement**
  - Generator: in `meta()`, take the branch with `type === "array"`, resolve `items` (follow `$ref` into `schema.$defs`), set `out.items = { type, enum? }` when `items.type` exists. Run `npm run gen:schema`.
  - `field()`: move the `deprecated || managed || globalConfig` skip into `formFields()`; add `array` with `items.type === "string"` → `{ key, type: "list", options?: items.enum strings, description }`; `formFields()` drops `"list"`.
  - `parseField`: body of `parse()` in `src/components/ClaudeSettings.svelte:37-46`, plus the list branch (split on `\n`, trim, drop blanks; none left → `undefined`).
  - Fit rule for `formParts`: `undefined` fits; bool → boolean; int/number → number; text/select → string without `\r\n`; list → array of strings without `\r\n`. Only one-segment key paths. `permissions` needs a plain object (or `undefined`); parts are every `SETTINGS.permissions.properties` entry with a field; any present known sub-key that does not fit (or has no field) → `null`.
  - `formValue`: `name === ""` → parsed draft, or `base` when no draft. Otherwise copy `base`, and for each drafted part set or delete the sub-key. First parse error wins.

- [ ] **Step 4:** `npx vitest run tests/schema` — PASS.
- [ ] **Step 5:** Commit `feat(schema): model string lists and form values for settings`.

### Task 2: Shared control

**Files:**
- Create: `src/components/SettingInput.svelte`
- Modify: `src/components/ClaudeSettings.svelte` (replace lines 16, 34-46, 110, 120-129)
- Test: `tests/ui/setting-input.svelte.test.ts`

**Interfaces:**
- Consumes: `Field`, `parseField`, `showField` (Task 1)
- Produces: `<SettingInput {id} {field} value={string} oninput={(s: string) => void} />`

- [ ] **Step 1: Write the failing test**

```ts
// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import SettingInput from "../../src/components/SettingInput.svelte";
import { fieldAt } from "../../src/lib/schema/settings";

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
});

const show = (key: string[], value: string, oninput: (s: string) => void = () => {}) => {
  cmp = mount(SettingInput, { target: document.body, props: { id: "x", field: fieldAt(key)!, value, oninput } });
  flushSync();
  return document.querySelector<HTMLInputElement>("#x")!;
};

it("renders a string as unquoted text with model suggestions", () => {
  const el = show(["model"], "opus");
  expect(el.tagName).toBe("INPUT");
  expect(el.value).toBe("opus");
  expect(document.querySelector("datalist option[value='sonnet']")).not.toBeNull();
});

it("renders an enum as a select that keeps an off-list value", () => {
  const el = show(["effortLevel"], "max");
  expect(el.tagName).toBe("SELECT");
  expect(el.value).toBe("max");
});

it("renders a list as a textarea and reports typing", () => {
  let got = "";
  const el = show(["claudeMdExcludes"], "a\nb", (s) => (got = s));
  expect(el.tagName).toBe("TEXTAREA");
  el.value = "a";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  expect(got).toBe("a");
});
```

- [ ] **Step 2:** `npx vitest run tests/ui/setting-input.svelte.test.ts` — FAIL (module not found).
- [ ] **Step 3: Implement** per the spec's Controls table. The model alias list moves here from `ClaudeSettings`; the datalist id is `` `${id}-opts` ``. Number fields are text inputs with `inputmode` `numeric`/`decimal`. In `ClaudeSettings`, use the component, `showField` and `parseField`; keep the `.inline` sizing working for the child (`:global`) and include `textarea`.
- [ ] **Step 4:** `npx vitest run && npm run check` — PASS, 0 warnings.
- [ ] **Step 5:** Commit `refactor(preferences): extract the setting control`.

### Task 3: Editor form mode

**Files:**
- Modify: `src/components/Editor.svelte`
- Test: `tests/ui/editor.svelte.test.ts`

**Interfaces — Consumes:** `formParts`, `formValue`, `showField`, `isSettingsFile` (Task 1), `SettingInput` (Task 2).

- [ ] **Step 1: Write the failing tests**

```ts
// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Editor from "../../src/components/Editor.svelte";
import { app } from "../../src/lib/state.svelte";
import { createMemoryHost, type MemoryHost } from "../support/memory-host";
import { fakeDesktop } from "../support/fake-desktop";

const H = "/Users/exo";
const FILE = `${H}/.claude/settings.json`;
let cmp: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (cmp) unmount(cmp);
  cmp = undefined;
  app.stop();
  document.body.innerHTML = "";
});

const $ = <T extends Element = HTMLInputElement>(s: string) => document.querySelector<T & HTMLInputElement>(s)!;
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)!;
const type = (el: HTMLInputElement, v: string) => {
  el.value = v;
  el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  flushSync();
};

async function open(settings: Record<string, unknown>, key: string) {
  const host: MemoryHost = createMemoryHost({ [FILE]: JSON.stringify(settings, null, 2) + "\n" });
  await app.boot(fakeDesktop(host).desktop);
  const item = app.items.find((i) => i.file === FILE && i.name === key)!;
  let closed = false;
  cmp = mount(Editor, { target: document.body, props: { item, onclose: () => (closed = true) } });
  await vi.waitFor(() => expect($("#setting, textarea")).not.toBeNull());
  const saved = async () => {
    button("Save").click();
    await vi.waitFor(() => expect(closed).toBe(true));
    return JSON.parse(host.files.get(FILE)!);
  };
  return { host, saved };
}

it("edits a string without quotes and toggles to JSON and back", async () => {
  const { saved } = await open({ model: "opus" }, "model");
  expect($("#setting").value).toBe("opus");
  expect(button("Save").disabled).toBe(true);
  type($("#setting"), "sonnet");
  button("Edit as JSON").click();
  flushSync();
  expect($<HTMLTextAreaElement>("textarea").value).toBe('"sonnet"');
  button("Edit as form").click();
  flushSync();
  expect((await saved()).model).toBe("sonnet");
});

it("keeps untouched and unknown permission sub-keys", async () => {
  const { saved } = await open({ permissions: { allow: [], custom: 1 } }, "permissions");
  type($("#setting-defaultMode"), "plan");
  expect((await saved()).permissions).toEqual({ allow: [], custom: 1, defaultMode: "plan" });
});

it("blocks bad numbers instead of removing the key", async () => {
  await open({ cleanupPeriodDays: 5 }, "cleanupPeriodDays");
  type($("#setting"), "abc");
  expect(button("Save").disabled).toBe(true);
  expect(document.body.textContent).toContain("Use a whole number");
});

it("removes the key when the field is cleared", async () => {
  const { saved } = await open({ model: "opus", fastMode: true }, "model");
  type($("#setting"), "");
  expect(await saved()).toEqual({ fastMode: true });
});

it("opens a mismatched value as JSON", async () => {
  await open({ fastMode: "yes" }, "fastMode");
  expect($<HTMLTextAreaElement>("textarea").value).toBe('"yes"');
  expect(button("Edit as form").disabled).toBe(true);
});

it("picks the editor again when reloading after a conflict", async () => {
  const { host } = await open({ model: "opus" }, "model");
  type($("#setting"), "sonnet");
  host.files.set(FILE, JSON.stringify({ model: "a\nb" }));
  button("Save").click();
  await vi.waitFor(() => expect(button("Reload")).toBeDefined());
  button("Reload").click();
  await vi.waitFor(() => expect($<HTMLTextAreaElement>("textarea").value).toBe('"a\\nb"'));
});
```

- [ ] **Step 2:** `npx vitest run tests/ui/editor.svelte.test.ts` — FAIL.
- [ ] **Step 3: Implement**
  - State: `mode: "form" | "json"`, `formBase: unknown`, `drafts: Record<string, string>`. `load()` sets `formBase = baseValue`, clears drafts, and picks `form` when the item is a settings-file `setting` and `formParts(keyPath, baseValue)` is non-null.
  - One derived `current` text: form mode → `pretty(result.value)` (`original` while there is a parse error); JSON mode → `text`. Everything that read `text` (error, warnings, diff, conflict view, Save/Show changes disabled) reads it.
  - In form mode `error` is only the `formValue` message; an empty `current` is a valid removal.
  - `save()` passes `result.value` in form mode, `JSON.parse(text)` otherwise.
  - Control ids: `setting` for a single part, `setting-<name>` for sub-keys; each labelled with its key name, `title` = description.
  - Toggle button, settings `setting` items only. "Edit as JSON": disabled while there is a parse error or the value is `undefined`; sets `text`. "Edit as form": disabled unless `text` parses and `formParts` accepts it; sets `formBase` to the parsed value and clears drafts.
- [ ] **Step 4:** `npm run check && npx vitest run && npx vite build` — all pass.
- [ ] **Step 5:** Commit `feat(editor): typed inputs for settings.json keys`.

### Task 4: Combobox

**Files:**
- Create: `src/components/Combobox.svelte`
- Modify: `src/components/SettingInput.svelte`, `src/components/ClaudeSettings.svelte`, `src/components/AppPrefs.svelte`, `src/app.css` (reuse the `select` chevron), `DESIGN.md`, `CLAUDE.md`
- Test: `tests/ui/combobox.svelte.test.ts`; update `tests/ui/setting-input.svelte.test.ts`

**Interfaces — Produces:** `<Combobox value={string} options={string[]} oninput?={(v: string) => void} oncommit?={(v: string) => void} {...inputAttributes} />`. `oninput` fires on typing and on pick; `oncommit` on pick and on the input's `change`. Other attributes (`id`, `placeholder`, `aria-*`) go to the `<input>`. Behavior: the spec's amendment.

- [ ] **Step 1: Write the failing tests**

```ts
// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Combobox from "../../src/components/Combobox.svelte";

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
});

function setup(value = "opus", options = ["sonnet", "opus", "haiku"]) {
  const got = { input: [] as string[], commit: [] as string[] };
  cmp = mount(Combobox, {
    target: document.body,
    props: { id: "x", value, options, oninput: (v: string) => got.input.push(v), oncommit: (v: string) => got.commit.push(v) },
  });
  flushSync();
  const el = document.querySelector<HTMLInputElement>("#x")!;
  const shown = () => [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent!.trim());
  const key = (k: string) => (el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })), flushSync());
  const type = (v: string) => ((el.value = v), el.dispatchEvent(new Event("input", { bubbles: true })), flushSync());
  return { el, got, shown, key, type };
}

it("opens with every option even when the field is filled", () => {
  const { el, shown } = setup();
  expect(el.getAttribute("aria-expanded")).toBe("false");
  el.click();
  flushSync();
  expect(shown()).toEqual(["sonnet", "opus", "haiku"]);
  expect(el.getAttribute("aria-expanded")).toBe("true");
});

it("filters while typing and keeps free text", () => {
  const { got, shown, type } = setup("");
  type("OP");
  expect(shown()).toEqual(["opus"]);
  type("claude-x");
  expect(shown()).toEqual([]);
  expect(got.input.at(-1)).toBe("claude-x");
});

it("picks with the keyboard and wraps", () => {
  const { el, got, shown, key } = setup("");
  key("ArrowDown");
  key("ArrowUp");
  expect(el.getAttribute("aria-activedescendant")).toBe(document.querySelectorAll('[role="option"]')[2].id);
  key("Enter");
  expect(el.value).toBe("haiku");
  expect(got.input).toEqual(["haiku"]);
  expect(got.commit).toEqual(["haiku"]);
  expect(shown()).toEqual([]);
});

it("picks with the pointer and closes on Escape without changing text", () => {
  const { el, got, shown, key } = setup();
  el.click();
  flushSync();
  document.querySelector<HTMLElement>('[role="option"]')!.click();
  flushSync();
  expect(el.value).toBe("sonnet");
  el.click();
  flushSync();
  key("Escape");
  expect(shown()).toEqual([]);
  expect(el.value).toBe("sonnet");
  expect(got.commit).toEqual(["sonnet"]);
});

it("is a plain input without options", () => {
  const { el } = setup("", []);
  expect(el.getAttribute("role")).toBeNull();
});
```

In `tests/ui/setting-input.svelte.test.ts`, replace the `datalist` assertion with: click the input, `flushSync()`, then expect a `[role="option"]` whose text is `sonnet`.

- [ ] **Step 2:** `npx vitest run tests/ui/combobox.svelte.test.ts` — FAIL (module not found).
- [ ] **Step 3: Implement** `Combobox.svelte` (absolutely positioned `ul` under the input, existing tokens; `mousedown` on the list is prevented so the input keeps focus). Replace every `<datalist>` / `list=` use. `rg -n "datalist|list=" src` must return nothing.
- [ ] **Step 4:** `npm run check && npx vitest run && npx vite build` — all pass.
- [ ] **Step 5:** Commit `fix(ui): replace datalist inputs with a combobox`.
