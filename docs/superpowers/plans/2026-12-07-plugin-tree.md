# Plugin Tree Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Home shows every plugin once, with on/off, who decided, and its components; Map and MCP access use the same state.

**Architecture:** A new `scan/plugins.ts` produces one `Plugin[]` (CLI first, files as fallback, cached). `buildModel` reads components from that list and returns it; the tree, lens, graph and MCP access take it as input instead of deriving state.

**Tech Stack:** Svelte 5, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-plugin-tree-design.md`

## Global Constraints

- Read only. Do not change `src/lib/write.ts`, `src/lib/actions.ts`, `src/lib/history/`, `src/lib/platform/host.ts`.
- All I/O goes through `Host`.
- A component path must resolve inside its plugin root (`insideRoot` plus the realpath check already in `model.ts`).
- Labels are `managed`, `global`, `builtin`, `default`, or `<project name> only`. Never a file path.
- No spec or task references in code, tests or comments. Conventional Commits ending `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Gates before each task's commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.

## Review Focus

- CLI prints a warning line or non-array JSON: fall back to files, never show an empty list.
- `claude` hangs: the scan finishes through the timeout, writes are not blocked forever.
- A plugin's `projectPath` was deleted: no exec in it, the plugin shows off.
- `plugin.json` component path escapes the root or is a symlink out: not read.
- A drift tick with nothing changed: no new CLI process.

---

### Task 1: Plugin list

**Files:**
- Create: `src/lib/scan/plugins.ts`
- Modify: `tests/support/memory-host.ts` (exec handler lookup)
- Test: `tests/scan/plugins.test.ts`

**Interfaces:**
- Consumes: `claudeBin(host)`, `readText`, `paths(home)`, `parseJson`.
- Produces:

```ts
export type Plugin = {
  id: string; source: "marketplace" | "synced" | "builtin"; enabled: boolean;
  installPath?: string;
  projects?: string[];   // set only when every install record is project or local scope
  enabledIn?: string[];  // with `projects`: those where it is on; `enabled` is then enabledIn.length > 0
};
export const PLUGIN_LIST_ARGS = "plugin list --json";
export function listPlugins(host: Host, timeoutMs?: number): Promise<Plugin[]>;       // default 15_000
export function pluginsFromFiles(host: Host): Promise<Plugin[]>;
export function loadPlugins(host: Host, projects: string[], force: boolean): Promise<Plugin[]>;
export function pluginOn(plugin: Plugin, items: Item[], project: string): boolean;
export function decidedBy(plugin: Plugin, items: Item[], name: (p: string) => string): string;
```

- [ ] **Step 1: Make memory-host exec cwd-aware.** `exec(cmd, cwd)` returns `handlers[`${cwd}$ ${cmd}`] ?? handlers[cmd] ?? default`.

- [ ] **Step 2: Write failing tests.** Fake CLI: handler for `CLAUDE_PROBE` prints `/bin/claude`; the list command is `'/bin/claude' plugin list --json` (quote with `shellQuote` if `actions.ts` exports it, else single quotes). Cases and assertions:

| test | setup | expect |
|---|---|---|
| parses CLI output | ids `a@m` (user), `s@synced`, `b@builtin` | sources `marketplace`, `synced`, `builtin`; `enabled` as given |
| project install takes that folder's state | home run: `ck@m` scope `local`, `projectPath` `/p`, `enabled:false`; run in `/p`: `enabled:true` | `{ enabled: true, projects: ["/p"], enabledIn: ["/p"] }` |
| deleted project folder | same, `/p` absent | `enabled:false`, `enabledIn: []`, one list exec |
| user record wins | `a@m` user `enabled:false` plus `a@m` local in `/p` `enabled:true` | one entry, `enabled:false`, no `projects` |
| two project records | local in `/p` off, local in `/q` on | `projects: ["/p","/q"]`, `enabledIn: ["/q"]`, `installPath` of `/q`'s record |
| warning before JSON, or `{}` | stdout `"warn\n[]"` / `"{}"` / exit 1 | equals `pluginsFromFiles(host)` |
| hang | `host.exec` for the list never resolves, `timeoutMs: 20` | resolves to file result |
| files: marketplace and synced | `installed_plugins.json` has `a@m`, `b@m`; global settings `enabledPlugins {"a@m": true}`; synced folder with both `plugin.json` and `marketplace.json`; synced folder with `defaultEnabled:false` | `a@m` on, `b@m` off, checkout listed as `<name>@synced` on, other off; no builtins |
| files: managed wins | managed `{"a@m": false}`, global `true` | off |
| files: project record | local record for `/p`, `/p/.claude/settings.local.json` true | `enabledIn: ["/p"]` |
| cache | `loadPlugins` twice, `force:false` | one list exec |
| cache invalidates | change global `enabledPlugins`, or `installed_plugins.json`, or synced `manifest.json`, or a project's `settings.local.json` `enabledPlugins` | new exec |
| force | `force:true` | new exec |
| unrelated settings edit | change `model` in settings.json | no new exec |
| `pluginOn` | managed > project-local > project-shared > `plugin.enabled`; for a project-only plugin the last step is `enabledIn` | `false` for a project outside `projects` |
| `decidedBy` | managed item; global item; neither (builtin / synced); project-only `["/p","/q"]` | `managed`, `global`, `builtin`, `default`, `p, q only` |

`pluginOn` and `decidedBy` read `items` with `kind === "plugin"` (layer `managed`, `global`, `project-local`, `project-shared`).

- [ ] **Step 3:** Run `npx vitest run tests/scan/plugins.test.ts`. Expect FAIL (module missing).

- [ ] **Step 4: Implement.**
  - `listPlugins`: run from `host.home`; then once per distinct `projectPath` that `host.stat`s as a dir, with that cwd, taking the record matching id and `projectPath`. Race `host.exec` against a timer as `execCli` in `actions.ts` does.
  - `pluginsFromFiles`: records from `installed_plugins.json` (`plugins` map, each value an object or array) plus every `synced/<account>/<dir>` with a `plugin.json` `name`. State: managed `managed-settings.json`, else global `settings.json`, else marketplace off / synced `defaultEnabled !== false`. `// lazy: managed-settings.d is not merged here; the CLI path covers it`.
  - `loadPlugins`: `WeakMap<Host, {key, plugins, failedAt?}>`; a file fallback is listed again after 60s. Key = text of `installed_plugins.json`, each `synced/<account>/manifest.json`, and the `enabledPlugins` value of global, managed and each of `projects` plus cached record projects (`settings.json`, `settings.local.json`).

- [ ] **Step 5:** Run the file's tests (PASS), then the gates.

- [ ] **Step 6:** Commit `feat(plugins): list plugins from the claude CLI with a file fallback`.

### Task 2: Components and MCP access from the list

**Files:**
- Modify: `src/lib/scan/model.ts`, `src/lib/scan/mcp-state.ts`, `src/lib/checks/hook-missing-script.ts`
- Test: `tests/scan/model.test.ts`

**Interfaces:**
- Consumes: `Plugin`, `pluginsFromFiles`, `pluginOn`.
- Produces:

```ts
buildModel(host, tracked, plugins?: Plugin[]): Promise<{ items: Item[]; missingProjects: string[]; plugins: Plugin[] }>  // plugins defaults to pluginsFromFiles(host)
mcpStateItems(items, projects, claudeJson, known, plugins: Plugin[]): Item[]
```

- [ ] **Step 1: Write failing tests.**
  - `reads components at custom paths`: root with `.claude-plugin/plugin.json` `{"name":"ui","skills":["./ui"],"agents":"./helpers/rev.md","commands":["./cmds"],"hooks":{"Stop":[{"hooks":[]}]}}`, `ui/SKILL.md`, `helpers/rev.md`, `cmds/go.md` → kinds `skill`, `agent`, `command`, `hook`, all `fromPlugin: "ui@synced"`.
  - `a skills path may be a folder of skill folders`: `"skills":"./extra"` with `extra/one/SKILL.md` → skill `one`, default `skills/` items still present.
  - `hooks may be a file path`: `"hooks":"./h.json"`; `"./hooks/hooks.json"` yields no duplicate.
  - `a file reached twice counts once`: `"skills":["./skills"]` → one item per skill.
  - `declared commands and agents replace the default folders`; declared `agents` are `.md` files only.
  - `hooks and mcpServers take a list of paths or inline objects`.
  - `a hook from plugin.json or a custom file resolves its plugin root` (`Item.pluginRoot`); hooks of off plugins are not checked.
  - `a broken or empty synced plugin.json is reported`; a dangling synced folder is skipped.
  - `component paths stay inside the root`: `"skills":["../other","/etc"]` and a symlink pointing out → none read.
  - `a project-only plugin serves only its project`: plugins list `[{id:"ck@m",source:"marketplace",enabled:true,installPath,projects:[APP],enabledIn:[APP]}]` → `mcp-state` row for APP, none for a second project.
  - `a project's enabledPlugins overrides the user state in MCP access`: user-off plugin, `APP/.claude/settings.local.json` true → row in APP only.
  - Update existing tests: `scans synced plugins` now expects the marketplace-checkout fixture to be listed; marketplace fixtures need `enabledPlugins: { "<id>": true }` to stay enabled; the empty-scan `toEqual` gains `plugins: []`.

- [ ] **Step 2:** Run `npx vitest run tests/scan/model.test.ts`. Expect FAIL.

- [ ] **Step 3: Implement.**
  - Delete `pluginItems`, `syncedPluginItems` and the user-level `off` set. For each plugin with an `installPath`, call `pluginRootItems(host, plugin.id, expandHome(...))`; set `disabled` on its items when `!plugin.enabled`. Keep the per-plugin `try`/`failed` guard.
  - A tracked `installed_plugins.json` yields only a bad-json item when it does not parse.
  - `textItem` takes an explicit kind for plugin component files (a declared agent need not sit in `agents/`).
  - `mcpStateItems`: per project, plugin servers are those whose plugin `pluginOn(plugin, items, p)`; drop the global `!i.disabled` filter.

- [ ] **Step 4:** Tests PASS, gates.

- [ ] **Step 5:** Commit `fix(scan): show every plugin's components, including custom paths`.

### Task 3: One tree section per plugin

> Row order, group names, titles and notes here are replaced by Task 5.

**Files:**
- Modify: `src/lib/views/tree.ts`, `src/components/Tree.svelte`, `src/lib/state.svelte.ts`, `src/pages/Home.svelte`
- Test: `tests/views/tree.test.ts`, `tests/ui/state.test.ts`

**Interfaces:**
- Consumes: `Plugin`, `loadPlugins`, `decidedBy`, `buildModel` returning `plugins`.
- Produces: `treeSections(items, projects, missing, meta?, plugins?: Plugin[]): Section[]`; `App.plugins: Plugin[]` (`$state.raw`).

- [ ] **Step 1: Write failing tests.**
  - `one section per plugin, on first then by id`: plugins `z@m` on, `a@m` off, `b@m` on → keys `plugin:b@m`, `plugin:z@m`, `plugin:a@m`; each `group: "Plugins"`; placed after Managed and before projects; no `layer:plugin`.
  - `note says state and who decided`: `on · global`, `off · managed`, `on · default`, `on · builtin`, `on · edda only`.
  - `groups hold only that plugin's components`; a plugin with none has `groups: []`.
  - `plugin files without an owner stay visible`: a bad-json item with layer `plugin` and no `fromPlugin` → section `{ key: "layer:plugin", label: "Plugin files" }`.
  - `unlabelled projects are headed Projects when plugins precede them`; the plugin note is muted and ids are not upper-cased.
  - state: a save that leaves plugin state alone adds no `plugin list` exec.
  - state: after a scan `app.plugins` is set; a `tick()` with no change adds no `plugin list` exec.

- [ ] **Step 2:** Run both files. Expect FAIL.

- [ ] **Step 3: Implement.**
  - `treeSections`: note = `` `${p.enabled ? "on" : "off"} · ${decidedBy(p, items, (x) => projectName(meta, x))}` ``.
  - `Tree.svelte`: `plugins` prop (default `[]`); empty section text is `No components` for `plugin:` keys; remove `i.fromPlugin` from `detail`.
  - `App.load(rescan, relist = false)`: `loadPlugins(host, projects, relist)`, `relist` set only by `refresh()`, under `guard("Plugin list", …, this.plugins)`, pass to `buildModel`. `Home.svelte` passes `plugins={app.plugins}`.

- [ ] **Step 4:** Tests PASS, gates.

- [ ] **Step 5:** Commit `feat(home): one tree node per plugin`.

### Task 4: Map uses the same state

**Files:**
- Modify: `src/lib/views/lens.ts`, `src/lib/views/graph.ts`, `src/pages/Map.svelte`
- Test: `tests/views/lens.test.ts`, `tests/views/graph.test.ts`

**Interfaces:**
- Consumes: `Plugin`, `pluginOn`, `App.plugins`.
- Produces: `lensGraph(items, project, name?, plugins?: Plugin[])`; `graph(items, filter, name?, plugins?: Plugin[])`.

- [ ] **Step 1: Write failing tests.**
  - lens: `a marketplace plugin the list says is off is not inherited`; `a project-only plugin appears only in its project, provided by the project`; `an enabledPlugins entry for a plugin not in the list draws no node`.
  - lens: update existing tests to pass a `plugins` list matching their user-level values; their expected edges stay.
  - graph: `a disabled plugin node is off` (`state: "off"`, edge kind `disabled`); `a project-only plugin hangs from its project, not Global`.

- [ ] **Step 2:** Run both files. Expect FAIL.

- [ ] **Step 3: Implement.**
  - lens: candidates are listed plugins that have components or an `enabledPlugins` entry. `on = pluginOn(p, items, project)`; `byProject = p.projects !== undefined || !p.enabled`; skip when `!on && byProject`, or when `p.projects` excludes the project.
  - graph: owner edge comes from each shown `p.projects` project node when set (state per `pluginOn`), else Global (state per `p.enabled`). An off owner gets `disabled` edges to itself and its servers and adds no conflict; off nodes carry `expected` so "Conflicts only" skips them.
  - `Map.svelte` passes `app.plugins` to both.

- [ ] **Step 4:** Tests PASS, gates.

- [ ] **Step 5:** Commit `fix(map): take plugin state from the shared list`.

### Task 5: Easier-to-scan plugin order

**Spec:** `docs/superpowers/specs/2026-12-07-plugin-tree-design.md`, "What the user sees".

**Files:**
- Modify: `src/lib/views/tree.ts`, `src/components/Tree.svelte`
- Test: `tests/views/tree.test.ts`, `tests/ui/tree.svelte.test.ts`

**Interfaces:** `treeSections` signature and section keys (`plugin:<id>`) are unchanged; order, `group`, `label` and `note` change, and `Section` gains `off` and `sections`.

- [ ] **Step 1: Write failing tests.**
  - order: on rows `managed`, `global`, `<project> only`, `default`, each A-Z by name; then off rows the same way (dimmed, `Section.off`); built-ins on before off. One `Plugins` group holding collapsible `Installed` and `Built-in` sections (`Section.sections`), on above off inside each; ownerless plugin files come first.
  - labels: `caveman@caveman` shows `caveman`; `cc-plugin-easel@builtin` shows `easel`.
  - notes: `caveman · global`, `cavekit · edda only` (from `ck@cavekit-marketplace`), `synced · default`; built-in `on`, `off`, and `off · global` when a setting names it. Off rows under `Installed` are prefixed `off ·`.
- [ ] **Step 2:** `npx vitest run tests/views/tree.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement** in `treeSections`; update the assertions that expect `Plugins` and full ids.
- [ ] **Step 4:** Gates.
- [ ] **Step 5:** Commit `feat(home): group plugins by state and order them by who decided`, push to the PR branch.

## After the tasks

Run the app and compare Home › Plugins with `claude plugin list --json`. `artifact-apps`, `refactoring-ui`, `refactoring-guru` show skills; `ck` sits under `Installed` and reads `cavekit · edda only`.
