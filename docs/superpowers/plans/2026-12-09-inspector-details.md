# Inspector Details Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** The Home inspector explains every selected item, with the raw value one click away.

**Architecture:** The scan keeps three manifest strings on `Plugin`. A pure view, `views/details.ts`, turns the selected item into description, rows and document text. `Inspector.svelte` renders it.

**Tech Stack:** Svelte 5 runes, TypeScript, Vitest (happy-dom for UI).

**Spec:** `docs/superpowers/specs/2026-12-09-inspector-details-design.md`

## Global Constraints

- `write.ts`, `actions.ts`, `history/`, `claude/`, `platform/host.ts` do not change; `redactText` is only imported.
- No new file reads.
- Config text renders through `Markdown.svelte` or text nodes, never `{@html}`.
- Env and header **values** never appear in details. Command and URL text passes through `redactText`.
- Existing design tokens only.
- Gates before each commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.

## Review Focus

- A hand-edited value of the wrong shape (server is a string, `args` not a list, `hooks` not a list, `frontmatter` empty): no throw, no rows for the bad part.
- A token inline in `args` or a URL query: shows as `‹redacted›`.
- Two projects each defining server `db`: a state row describes its own project's definition.
- A plugin that is on by default, with no `enabledPlugins` entry: still shows contents.
- Frontmatter `hooks` / `mcpServers` carrying secrets: never a row.

---

### Task 1: Manifest fields on Plugin

**Files:**
- Modify: `src/lib/scan/plugins.ts` (type), `src/lib/scan/model.ts` (`pluginRootItems`, `buildModel`)
- Test: `tests/scan/model.test.ts`

**Interfaces:**
- Produces: `Plugin` gains `version?: string; description?: string; author?: string`; `buildModel(...).plugins` carries them.

- [ ] **Step 1: Failing test**

```ts
it("keeps the manifest's version, description and author on the plugin", async () => {
  const root = "/p/plug";
  const host = createMemoryHost({
    [`${root}/.claude-plugin/plugin.json`]: JSON.stringify({ name: "plug", version: "1.2.0", description: "Lints.", author: { name: "Jane" } }),
  });
  const { plugins } = await buildModel(host, [], [{ id: "plug@m", source: "marketplace", enabled: true, installPath: root }]);
  expect(plugins[0]).toMatchObject({ version: "1.2.0", description: "Lints.", author: "Jane" });
});

it("accepts a string author and drops fields of the wrong type", async () => {
  const root = "/p/plug";
  const host = createMemoryHost({ [`${root}/.claude-plugin/plugin.json`]: JSON.stringify({ version: 2, author: "Jane" }) });
  const { plugins } = await buildModel(host, [], [{ id: "plug@m", source: "marketplace", enabled: true, installPath: root }]);
  expect(plugins[0].author).toBe("Jane");
  expect(plugins[0].version).toBeUndefined();
});
```

- [ ] **Step 2:** `npx vitest run tests/scan/model.test.ts -t manifest` fails.
- [ ] **Step 3:** `pluginRootItems` returns `{ items: Item[]; about: Pick<Plugin, "version" | "description" | "author"> }` (reuse `str`). `buildModel` returns the list with `about` merged per plugin; the input array is not mutated.
- [ ] **Step 4:** Tests pass; gates.
- [ ] **Step 5:** `feat(scan): keep plugin manifest details`

### Task 2: Details view model

**Files:**
- Create: `src/lib/views/details.ts`
- Test: `tests/views/details.test.ts`

**Interfaces:**
- Consumes: `Plugin` fields from Task 1; `definitionOf(items, state)` from `./tree`; `redactText` from `../claude/redact`.
- Produces:

```ts
export type Row = { label: string; text?: string; links?: { label: string; itemId: string }[] };
export type Details = { description?: string; rows: Row[]; body?: string };
export function details(items: Item[], plugins: Plugin[], item: Item): Details;
```

Row labels, in order: plugin `Version`, `Author`, `Skills`, `Agents`, `Commands`, `Hooks`, `MCP servers` (description from the plugin). Server `Type`, `Command`, `URL`, `Env`, `Headers`; connector `Type` = `claude.ai connector`, plus `Sign-in` = `Needed` when `needsAuth`. Hook `Event` (the name before `:`), `Matcher`, then `Command` / `Prompt` / `URL` per entry, text suffixed ` · timeout Ns` when set. Frontmatter rows use the key as label. Extension `Version`, `Author` from `value.manifest` (description from there too). Rows with nothing to show are left out.

- [ ] **Step 1: Failing tests**

```ts
import { expect, it } from "vitest";
import { details } from "../../src/lib/views/details";
import type { Item } from "../../src/lib/scan/model";

const item = (o: Partial<Item> & Pick<Item, "kind" | "value">): Item =>
  ({ id: o.kind, name: "db", layer: "global", file: "/f", readonly: false, ...o });
const rows = (d: ReturnType<typeof details>) => Object.fromEntries(d.rows.map((r) => [r.label, r.text ?? r.links?.map((l) => l.itemId)]));

it("describes a server, naming env and headers without their values", () => {
  const d = details([], [], item({ kind: "mcp", value: { command: "npx", args: ["srv", "--api-key=abc12345"], env: { DB_URL: "s3cret" }, headers: { Authorization: "hush" } } }));
  expect(rows(d)).toMatchObject({ Type: "stdio", Env: "DB_URL", Headers: "Authorization" });
  expect(rows(d).Command).toContain("‹redacted›");
  expect(JSON.stringify(d)).not.toMatch(/s3cret|hush|abc12345/);
});

it("lists what a plugin ships for a state with no enabledPlugins entry", () => {
  const skill = item({ id: "s", kind: "skill", name: "lint", layer: "plugin", fromPlugin: "a@m", value: { frontmatter: {}, body: "" } });
  const state = item({ kind: "plugin-state", name: "a@m", layer: "project-local", project: "/p", value: { enabled: true } });
  const d = details([skill, state], [{ id: "a@m", source: "synced", enabled: true, version: "1.0.0", description: "Lints." }], state);
  expect(d.description).toBe("Lints.");
  expect(rows(d)).toEqual({ Version: "1.0.0", Skills: ["s"] });
});

it("describes a server state with its own project's definition", () => {
  const def = (project: string, url: string) =>
    item({ id: project, kind: "mcp", layer: "project-shared", project, file: `${project}/.mcp.json`, value: { url } });
  const state = item({ kind: "mcp-state", layer: "project-local", project: "/b", file: "/b/.mcp.json", value: { origin: "project", enabled: true } });
  expect(rows(details([def("/a", "https://a"), def("/b", "https://b"), state], [], state))).toEqual({ Type: "http", URL: "https://b" });
});

it("turns frontmatter into rows and leaves out hooks and servers", () => {
  const d = details([], [], item({ kind: "agent", value: { frontmatter: { name: "x", description: "Does x.", "allowed-tools": ["Read", "Bash"], hooks: "TOKEN=zzz", mcpServers: "k: zzz" }, body: "# Hi" } }));
  expect(d).toEqual({ description: "Does x.", rows: [{ label: "allowed-tools", text: "Read, Bash" }], body: "# Hi" });
});

it("describes a hook", () => {
  const d = details([], [], item({ kind: "hook", name: "PreToolUse:Bash", value: { matcher: "Bash", hooks: [{ type: "command", command: "lint.sh", timeout: 5 }] } }));
  expect(rows(d)).toEqual({ Event: "PreToolUse", Matcher: "Bash", Command: "lint.sh · timeout 5s" });
});

it("survives values of the wrong shape and has nothing for settings", () => {
  for (const kind of ["mcp", "hook", "skill", "extension", "setting"] as const)
    expect(details([], [], item({ kind, value: "oops" })).rows.filter((r) => r.label !== "Event")).toEqual([]);
  expect(details([], [], item({ kind: "mcp", value: { command: "x", args: "no" } })).rows.map((r) => r.label)).toEqual(["Type", "Command"]);
  expect(details([], [], item({ kind: "memory", value: "# M" }))).toEqual({ rows: [], body: "# M" });
});
```

- [ ] **Step 2:** `npx vitest run tests/views/details.test.ts` fails.
- [ ] **Step 3:** Implement `details`. Server and skill states resolve through `definitionOf` (none: `{ rows: [] }`); `plugin-state` uses `item.name` as the plugin id. A non-object value yields no rows.
- [ ] **Step 4:** Tests pass; gates.
- [ ] **Step 5:** `feat(inspector): derive details for each item kind`

### Task 3: Inspector layout

**Files:**
- Modify: `src/components/Inspector.svelte`, `DESIGN.md` (Components)
- Test: `tests/ui/inspector.svelte.test.ts`

**Interfaces:**
- Consumes: `details(app.items, app.plugins, item)`.

- [ ] **Step 1: Failing tests** (and change the skill-state test's `pre` assertion to `expect(document.querySelector(".md")!.textContent).toBe("Reads PDFs.")`)

```ts
const show = (item: Item) => {
  app.items = [item];
  cmp = mount(Inspector, { target: document.body, props: { item, onedit: () => {} } });
  flushSync();
};

it("shows details and keeps the raw value closed", () => {
  show({ ...definition, value: { command: "npx" } });
  expect([...document.querySelectorAll("dt")].map((d) => d.textContent)).toContain("Command");
  const raw = document.querySelector("details")!;
  expect(raw.open).toBe(false);
  expect(raw.querySelector("summary")!.textContent).toBe("Raw value");
});

it("keeps the value open when there are no details", () => {
  show({ ...definition, kind: "setting", name: "model", value: "opus" });
  expect(document.querySelector("details")).toBeNull();
  expect(document.querySelector("pre")!.textContent).toBe("opus");
});
```

- [ ] **Step 2:** `npx vitest run tests/ui/inspector.svelte.test.ts` fails.
- [ ] **Step 3:** Section order from the spec: header (description = `meta?.description ?? d.description`), callouts, one `dl` (existing rows, then `d.rows`; link rows wrap with `var(--s1) var(--s3)` gap, `href("home", itemId)`), actions, `<Markdown text={d.body} />`, then raw (`d.rows.length || d.body` ? `<details>` : `<h3>Value</h3>`), then sources. The raw block shows `show(content)`, frontmatter and body separately as today.
- [ ] **Step 4:** Add to `DESIGN.md` under Components: `- **Inspector:**` section order, the closed "Raw value" rule, env and header names only.
- [ ] **Step 5:** Tests pass; gates.
- [ ] **Step 6:** `feat(inspector): show details and fold the raw value`
