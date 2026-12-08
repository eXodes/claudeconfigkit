# Project Tree Inheritance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A project node in the Home tree lists what Claude Code loads in that folder, with inherited rows tagged by source.

**Architecture:** The tree view model returns display rows instead of raw items, so every label and state is computed (and tested) in `src/lib/views/tree.ts`. Project sections build their groups from own, global, managed and plugin items; `Tree.svelte` only renders rows.

**Tech Stack:** Svelte 5, TypeScript, vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-project-tree-inheritance-design.md`

## Global Constraints

- Tasks 1 to 3 are views only. Tasks 5 and 6 change `scan/` and `actions.ts`. Never `write.ts`, `history/`, `platform/`.
- Plugin and MCP state come from `pluginOn`, `decidedBy` and the `mcp-state` items.
- Source words: `global`, `managed`, `plugin <name>`, `claude.ai`, `this project`, `default`, `built-in`.
- No spec or task references in code or tests. No new CSS tokens.
- Gates: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.

## Review Focus

- A plugin off at user level but on in a project: its components are listed there with no `disabled` tag (Task 2).
- Hooks in `~/.claude/settings.local.json` apply only to the home folder: never inherited (Task 2).
- A project `enabledPlugins` entry for a plugin that is not installed: still listed, so it can be edited (Task 2).
- A `.mcp.json` server shadowed by a local one of the same name: still listed, `overridden` (Task 2).
- Opening a project's own server definition from Quick open: its tree row still highlights (Task 2).

---

### Task 1: Tree rows (no behavior change)

**Files:**
- Modify: `src/lib/views/tree.ts`, `src/components/Tree.svelte`
- Test: `tests/views/tree.test.ts`

**Interfaces:**
- Produces: `type Row = { key: string; name: string; item?: Item; def?: Item; detail: string; off: boolean }`; `type Group = { label: string; items: Row[] }`; internal `row(i: Item, dup: Set<string>): Row`.

- [ ] **Step 1: Failing test**

```ts
it("describes each row with its file on a name clash, its scope and its state", () => {
  const a: Item = { ...item("/a/app"), id: "1", layer: "project-local", file: "/a/app/.claude/settings.local.json" };
  const b: Item = { ...item("/a/app"), id: "2", disabled: true, error: "x" };
  const [g] = treeSections([a, b], ["/a/app"], [])[0].groups;
  expect(g.items.map((r) => [r.key, r.name, r.detail, r.off])).toEqual([
    ["1", "model", "settings.local.json · local", false],
    ["2", "model", "settings.json · disabled · error", true],
  ]);
});
```

Update the two existing assertions that read `g.items`: use `g.items.map((r) => r.key)`, and `[expect.objectContaining({ item: bad })]` for the orphan case.

- [ ] **Step 2:** `npx vitest run tests/views/tree.test.ts` fails.
- [ ] **Step 3:** In `byKind`, map items through `row`. Move the `detail()` and `dupes()` logic from `Tree.svelte` into `tree.ts` unchanged. `Tree.svelte` renders `row.name`, `row.detail`, `row.off`, keys by `row.key`; a row with no `item` renders a `<span class="row">` with the same layout as the link (move the `a` layout rules to `a, .row`).
- [ ] **Step 4:** `npx vitest run tests/views/tree.test.ts tests/ui/tree.svelte.test.ts && npm run check` pass.
- [ ] **Step 5:** Commit `refactor(tree): build display rows in the view model`.

### Task 2: Project groups show what the project loads

**Files:**
- Modify: `src/lib/views/tree.ts`, `src/components/Tree.svelte`
- Test: `tests/views/tree.test.ts`, `tests/ui/tree.svelte.test.ts`

**Interfaces:**
- Consumes: `Row`, `Group`, `row` from Task 1; `pluginOn`, `decidedBy` from `scan/plugins`.
- Produces: `definitionOf(items: Item[], state: Item): Item | undefined`; internal `projectGroups(items: Item[], project: string, plugins: Plugin[]): Group[]`, used for every project that is not missing (missing ones keep `byKind` of own items).

Rules `projectGroups` implements, in `KINDS` order, own rows first then inherited rows sorted by name:

| Group | Own | Inherited | Clash |
|---|---|---|---|
| Settings, Extensions | project items | none | none |
| Hooks | project items | managed; global except `~/.claude/settings.local.json` (`remote-settings.json` reads `managed`); plugins on here | none |
| Skills, Commands | project items | managed, global, plugins on here | by name: managed > global > project |
| Agents | project items | same | by name: managed > project > global |
| CLAUDE.md | project items | managed, global | none |
| MCP servers | `mcp-state` items (no states: own `mcp` items) | (included in states) | own `.mcp.json` server also defined locally: extra `overridden` row |
| Plugins | see below | | |

- Inherited detail: `global`, `managed`, `plugin <name>` or `plugin <name> · claude.ai` (synced). `<name>` is the id before the last `@`. A clash loser appends ` · overridden` and has `off: true`. Plugin rows take no part in clashes and ignore `item.disabled`.
- MCP detail: the origin, `connector` written `claude.ai`, plus ` · disabled`. `def` is `definitionOf(...)`. Group label is `MCP servers`; the `MCP access` entry leaves `KINDS`.
- Plugins: skip ids whose `projects` excludes this one. List those on here, plus those whose project entry (local, else shared) is `false`. Decider: `managed` entry, else `this project` (project entry or `plugin.projects`), else `decidedBy` (`builtin` written `built-in`). Synced adds `claude.ai` and drops `default`. Off rows prefix `off · `. `item` is the managed (last), local, shared or global `settings.json` entry; none means no `item`. `key` is `plugin:<id>`. A project entry naming no listed plugin is a row `name: <id>`, detail `not installed`, off.
- `definitionOf` matches by origin: `local`/`project` by project and `state.file`; `user` global non-connector in `state.file`; `connector` the global item with `keyPath[0] === "claudeAiMcpEverConnected"`; `plugin` by `plugin:<id before @>:<server>`; `managed` by layer.

- [ ] **Step 1: Failing tests** in `tests/views/tree.test.ts`. Add a factory `mk(layer, kind, name, more?)` and a helper `project(items, plugins?)` returning `{ [group label]: [name, detail, off][] }` for `/a/app`.

```ts
it("adds global items to a project and marks the clash loser", () => {
  const g = project([
    mk("project-shared", "skill", "deploy"), mk("global", "skill", "deploy"), mk("global", "skill", "lean"),
    mk("project-shared", "agent", "review"), mk("global", "agent", "review"), mk("global", "memory", "CLAUDE.md"),
  ]);
  expect(g.Skills).toEqual([["deploy", "overridden", true], ["deploy", "global", false], ["lean", "global", false]]);
  expect(g.Agents).toEqual([["review", "", false], ["review", "global · overridden", true]]);
  expect(g["CLAUDE.md"]).toEqual([["CLAUDE.md", "global", false]]);
});

it("lists components of the plugins on in the project only", () => {
  const items = [
    mk("plugin", "skill", "a", { fromPlugin: "on@synced", disabled: true }),
    mk("plugin", "skill", "b", { fromPlugin: "off@m" }),
    mk("project-shared", "plugin", "on@synced", { value: true }),
    mk("project-shared", "plugin", "off@m", { value: false }),
    mk("project-shared", "plugin", "ghost@m", { value: true }),
  ];
  const g = project(items, [plugin("on@synced", false, { source: "synced" }), plugin("off@m"), plugin("d@m"), plugin("idle@m", false)]);
  expect(g.Skills).toEqual([["a", "plugin on · claude.ai", false]]);
  expect(g.Plugins).toEqual([
    ["d", "default", false], ["ghost@m", "not installed", true],
    ["off", "off · this project", true], ["on", "this project · claude.ai", false],
  ]);
});

it("inherits hooks from global settings but not from the home folder's local file", () => {
  const g = project([
    mk("global", "hook", "Stop", { file: "/h/.claude/settings.json" }),
    mk("global", "hook", "PreToolUse", { file: "/h/.claude/settings.local.json" }),
    mk("global", "hook", "SessionStart", { file: "/h/.claude/remote-settings.json" }),
  ]);
  expect(g.Hooks).toEqual([["SessionStart", "managed", false], ["Stop", "global", false]]);
});

it("shows one MCP list from the project's server states", () => {
  const state = (name: string, origin: string, more = {}) => mk("project-local", "mcp-state", name, { detail: origin, value: { origin, enabled: true }, ...more });
  const g = project([
    mk("project-local", "mcp", "db", { file: "/h/.claude.json" }),
    mk("project-shared", "mcp", "db", { file: "/a/app/.mcp.json" }),
    state("db", "local", { file: "/h/.claude.json" }),
    state("ctx", "connector", { disabled: true }),
  ]);
  expect(Object.keys(g)).toEqual(["MCP servers"]);
  expect(g["MCP servers"]).toEqual([["db", "local", false], ["db", "overridden", true], ["ctx", "claude.ai · disabled", true]]);
});

it("gives a missing project no inherited rows", () => {
  const s = treeSections([mk("global", "skill", "lean")], [], ["/d/gone"]);
  expect(s.find((x) => x.key === "project:/d/gone")!.groups).toEqual([]);
});
```

Note: own rows keep scan order, so order the expected arrays by fixture order for own rows (`db`, `db`, `ctx` are all this project's rows).

In `tests/ui/tree.svelte.test.ts`, following its existing render style: with `selected` set to an own `mcp` definition's id, the project's server-state link has class `sel`; a finding on that definition puts its dot on that row.

- [ ] **Step 2:** `npx vitest run tests/views/tree.test.ts tests/ui/tree.svelte.test.ts` fails.
- [ ] **Step 3:** Implement. In `Tree.svelte`: `sel` when `selected === row.item?.id || (row.def?.project && selected === row.def.id)`; the dot is the worse severity of `row.item.id` and `row.def.id`.
- [ ] **Step 4:** Same command and `npm run check` pass.
- [ ] **Step 5:** Commit `feat(tree): show what each project actually loads`.

### Task 3: Link a server state to its definition, and document

**Files:**
- Modify: `src/components/Inspector.svelte` (the `dl`), `DESIGN.md`, `README.md:79`
- Test: `tests/ui/` (the existing Inspector test file)

**Interfaces:**
- Consumes: `definitionOf` from Task 2.

- [ ] **Step 1: Failing test:** rendering an `mcp-state` item with a matching definition in `app.items` shows a `Defined in` term whose link points at `href("home", definition.id)`; with no definition there is no such term.
- [ ] **Step 2:** Run it, expect failure.
- [ ] **Step 3:** Add the `dt`/`dd`. Link text is the definition's `file`. In `DESIGN.md` describe the row pattern: source in the detail text, struck through when off or overridden, plain text when there is nothing to open. Replace the stale README line about plugin MCP servers with nothing if it is no longer true per `scan/mcp-state.ts`.
- [ ] **Step 4:** All three gates pass.
- [ ] **Step 5:** Commit `feat(inspector): link a project server to its definition`.

---

### Task 4: Sort project rows by source

**Files:** Modify `src/lib/views/tree.ts`, `DESIGN.md`. Test `tests/views/tree.test.ts`.

**Interfaces:** Produces internal `SOURCE = { managed: 0, global: 1, claudeAi: 2, plugin: 3, own: 4 }` and one comparator used by every project group: source rank, then source label, then name.

Ranks: managed items and the `managed` origin are `managed`; global items and `user`, `default`, `built-in` are `global`; claude.ai connectors, synced-plugin components and synced plugins with no setting are `claudeAi`; other plugin components and servers are `plugin`; the project's own rows, `local`, `project`, `this project`, `not installed` are `own`. A shadowed `.mcp.json` row stays directly after its winner.

- [ ] **Step 1:** Failing test: a project with a project, global, managed, synced-plugin and marketplace-plugin skill, named so that name order is the reverse of source order, yields managed, global, claude.ai, plugin, own. Same shape for MCP states (`managed`, `user`, `connector`, `plugin`, `project`). Update existing expected orders.
- [ ] **Step 2:** `npx vitest run tests/views/tree.test.ts` fails.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run && npm run check` pass.
- [ ] **Step 5:** Commit `feat(tree): sort project rows by source, then name`.

### Task 5: Per-project plugin state with enable and disable

**Files:** Create `src/lib/scan/plugin-state.ts`. Modify `src/lib/scan/model.ts`, `src/lib/actions.ts`, `src/lib/views/tree.ts`, `src/components/Inspector.svelte`, `DESIGN.md`, `README.md`. Test `tests/scan/model.test.ts`, `tests/actions.test.ts`, `tests/views/tree.test.ts`, `tests/ui/inspector.svelte.test.ts`.

**Interfaces:**
- Produces: `Kind` gains `"plugin-state"`. `type PluginState = { enabled: boolean; locked?: string }`. `pluginStateItems(items: Item[], projects: string[], plugins: Plugin[]): Item[]`, called in `buildModel` beside `mcpStateItems` with the same live projects.
- Item: `id` `project-local:<p>:<file>#enabledPlugins.<id>:plugin-state:<id>`, `name` the plugin id, `layer` `project-local`, `file` `<p>/.claude/settings.local.json`, `readonly` false, `disabled` when off.
- `enabled` is `pluginOn(plugin, items, p)`. `locked` is `Set by your organization` when a managed entry names the id. Skip plugins whose `projects` excludes `p`.
- `availableActions`: `[]` if locked, else `["disable"]` or `["enable"]`. `runAction`: `cli(ctx, "plugin <verb> --scope local -- <quoted id>", project, tracked, touched(ctx, "plugin", "local", project))`.
- Tree Plugins rows use the state item as `item`; the deciding entry moves to `def`. Every state is listed. Inspector shows `Defined in` linking to `def`, and the locked callout, for both state kinds.
- Check `effective`, checks, graph, lens, quick open and `claude/tools.ts` ignore or handle the new kind as they do `mcp-state`.

- [ ] **Step 1:** Failing tests: state on/off and locked in the model; a plugin scoped to another project has no state; `disable` runs exactly `plugin disable --scope local -- 'a@synced'` with cwd the project; locked offers no action; the tree lists an off-everywhere plugin as `off · claude.ai`; the inspector shows the button and `Defined in`.
- [ ] **Step 2:** Run them, expect failure.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** All gates pass.
- [ ] **Step 5:** Commit `feat: turn plugins on or off per project`.

### Task 6: Install a plugin the project names but lacks

**Files:** Modify `src/lib/scan/model.ts`, `src/lib/actions.ts`. Test `tests/scan/model.test.ts`, `tests/actions.test.ts`, `tests/ui/inspector.svelte.test.ts`.

**Interfaces:**
- Produces: `Item.missing?: boolean`, set in `buildModel` on project-layer `plugin` items whose id is in no listed plugin. `Action` gains `"install"`.
- `availableActions` for a missing item: `["install"]`, or `[]` when the id ends `@synced` or `@builtin`, or does not match `PLUGIN_ID`.
- `runAction`: `plugin install --scope <project|local> -- <quoted id>` with cwd the project, scope from the item's layer.
- No `missing` flag when the plugin list is empty, so a failed listing never offers installs.

- [ ] **Step 1:** Failing tests: shared entry installs with `--scope project`, local entry with `--scope local`; `x@synced` offers nothing; a global entry is never `missing`; a CLI failure returns its message.
- [ ] **Step 2:** Run them, expect failure.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** All gates pass.
- [ ] **Step 5:** Commit `feat: install a project's missing plugin`.

---

### Task 7: Sort on rows before off rows

**Files:** Modify `src/lib/views/tree.ts`, `DESIGN.md`. Test `tests/views/tree.test.ts`.

**Interfaces:** The project comparator becomes `off`, then source rank, then source label, then name. `Sourced.after` goes away: a shadowed row is an ordinary off row.

- [ ] **Step 1:** Failing test: an off managed skill sorts below an on project skill; a shadowed `.mcp.json` row sits with the off rows. Update expected orders.
- [ ] **Step 2:** `npx vitest run tests/views/tree.test.ts` fails.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run && npm run check` pass.
- [ ] **Step 5:** Commit `feat(tree): list enabled rows first`.

### Task 8: Read denied and project-disabled servers

**Files:** Modify `src/lib/scan/mcp-state.ts`, `README.md`. Test `tests/scan/model.test.ts`.

**Interfaces:** Produces `McpState = { origin; enabled; locked?: string; localLocked?: string }`. `locked`: no toggle at any level (managed; denied by user or local settings: `Blocked by deniedMcpServers in <file>`). `localLocked`: only the project level can change it (`Disabled in shared settings`, `Blocked by this project's settings`, `NOT_OPENED`). `NOT_OPENED` and `SHARED_OFF` move from `locked` to `localLocked`. A denied server has `enabled: false`. Only `serverName` entries count.

- [ ] **Step 1:** Check the name format against the real CLI in a fresh scratch folder: write `.claude/settings.json` there denying one plugin server as `plugin:<plugin>:<server>` and one connector by display name, run `claude mcp list` there, and confirm both are reported blocked. If either is not, stop and report.
- [ ] **Step 2:** Failing tests for each lock case and for `enabled: false` on denial. Run, expect failure.
- [ ] **Step 3:** Implement. Pluginstate is unchanged.
- [ ] **Step 4:** `npx vitest run && npm run check` pass.
- [ ] **Step 5:** Commit `feat: show servers a settings file denies as off`.

### Task 9: "Apply to the whole project" checkbox

**Files:** Modify `src/lib/actions.ts`, `src/lib/state.svelte.ts` (`act`), `src/components/Inspector.svelte`, `DESIGN.md`, `README.md`. Test `tests/actions.test.ts`, `tests/ui/inspector.svelte.test.ts`.

**Interfaces:**
- `availableActions(item: Item, wholeProject = false): Action[]`. State items: `[]` if `locked`; whole project: `["enable", "disable"]`; else `[]` if `localLocked`, else the opposite verb.
- `runAction(ctx, item, action, input?, tracked?, wholeProject?)`, passed through `app.act`.
- Writes per the spec's table, to `<project>/.claude/settings.json`, only through `write.ts`, one history entry per toggle.
- `message` when a personal setting contradicts the result: `Your own setting still overrides this.` (local `enabledPlugins` entry; `disabledMcpServers`; local `.mcp.json` lists). A write that changes nothing returns `entry: null` with a message saying so.
- Inspector: a native `<input type="checkbox">` with label `Apply to the whole project`, shown for unlocked state items, reset when the item changes; `localLocked` text shows as the callout.

- [ ] **Step 1:** Failing tests: each table row, both directions; invalid JSON in `settings.json` writes nothing; the override message; locked offers nothing even when ticked; the checkbox changes the offered buttons; unticked behaviour is unchanged.
- [ ] **Step 2:** Run them, expect failure.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm run check`, `npx vitest run`, `npx vite build` pass.
- [ ] **Step 5:** Commit `feat: apply a plugin or server toggle to the whole project`.

---

### Task 10: Turn a skill on or off per project

**Files:** Create `src/lib/scan/skill-state.ts`. Modify `src/lib/scan/model.ts`, `src/lib/actions.ts`, `src/lib/views/tree.ts`, `src/lib/views/quickopen.ts`, `src/lib/claude/tools.ts`, `src/components/Inspector.svelte`, `DESIGN.md`, `README.md`. Test `tests/scan/model.test.ts`, `tests/actions.test.ts`, `tests/views/tree.test.ts`, `tests/ui/inspector.svelte.test.ts`.

**Interfaces:**
- `skillMode(items: Item[], name: string, project?: string): "on" | "name-only" | "user-invocable-only" | "off"` in `skill-state.ts`; the tree's override logic moves there and uses it.
- `Kind` gains `"skill-state"`. `skillStateItems(items, projects, home): Item[]`, one per live project per non-plugin skill name from project, global and managed layers (clash winner). `id` `project-local:<p>:<file>#skillOverrides.<name>:skill-state:<name>`, `file` `<p>/.claude/settings.local.json`, value `{ mode, locked? }`, `disabled` when off.
- `definitionOf` handles `skill-state` by name with the clash winner.
- `availableActions`: `[]` if locked; whole project `["enable","disable"]`; else `on` → `["disable"]`, `off` → `["enable"]`, other modes both. A read-only global item whose name starts `anthropic-skills:` offers `["enable","disable"]`.
- Writes only through `write.ts`; a non-object `skillOverrides` fails `invalid` and writes nothing.

- [ ] **Step 1:** Failing tests: one state per skill, none for plugin skills; locked by managed and home; both write targets with other keys kept; override message; the claude.ai global item offers no Remove; the project row opens the state; quick open and `list_items` omit states; inspector shows text, `Defined in`, buttons and checkbox.
- [ ] **Step 2:** Run them, expect failure.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm run check`, `npx vitest run`, `npx vite build` pass.
- [ ] **Step 5:** Commit `feat: turn a skill on or off per project`.
