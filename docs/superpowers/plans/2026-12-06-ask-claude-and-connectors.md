# Ask Claude rendering, grouped approvals and connector coverage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Richer Ask Claude messages (both sides), one grouped approval flow per turn with include switches, and complete claude.ai connector and plugin MCP coverage in the scan.

**Architecture:** Extend the hand-written Markdown AST and its Svelte renderer. Move proposal status into module-level turn state and share one apply function between the single card and a new group component. Factor the per-plugin-root reading in `scan/model.ts` so installed and synced plugins share it, then feed new MCP origins into `mcp-state.ts`.

**Tech Stack:** Svelte 5 (runes), TypeScript, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-06-ask-claude-and-connectors-design.md`

## Global Constraints

- No new runtime dependency; no remote scripts or assets; the build stays one inlined `dist/index.html`.
- Never `{@html}` with config values or Claude output. Links stay http(s) only.
- User files are written only through `app.writeKey` / `app.writeFile` (the safe-write path); removal only via Trash.
- Nothing new reaches Claude without redaction (`src/lib/claude/redact.ts`).
- Plan task numbers and spec section refs never appear in code, tests or comments.
- Conventional Commits; commit bodies end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Gates before every task-ending commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Tests live in `tests/**/*.test.ts`, written first (red, then green).

## Review Focus

- A reply that ends mid-syntax (`**bol`, an unclosed backtick, `| a | b |` with no separator row) renders as readable text and never wraps later content.
- Table cells and blockquotes containing `javascript:` links or `<script>` text render as plain text.
- Applying a group where two selected proposals target the same file: the second must see the first one's write (conflict path, not silent overwrite).
- A discarded proposal's secrets or values never appear in the feedback line sent to Claude.
- A synced plugin directory with an unparseable `plugin.json` or an `mcpServers` path that escapes the plugin root must not crash the scan or read outside the root.

---

### Task 1: Parser, extended blocks

**Files:**
- Modify: `src/lib/views/markdown.ts`
- Modify (compile only; behavior in Task 2): `src/components/Markdown.svelte`
- Test: `tests/views/markdown.test.ts`

**Interfaces:**
- Produces (replaces the `Block` union; `Inline` and `inline()` unchanged):
  ```ts
  export type Block =
    | { t: "p"; c: Inline[] }
    | { t: "h"; level: number; c: Inline[] }
    | { t: "ul"; items: Block[][] }
    | { t: "ol"; start: number; items: Block[][] }
    | { t: "pre"; v: string; lang?: string }
    | { t: "quote"; c: Block[] }
    | { t: "hr" }
    | { t: "table"; align: ("left" | "center" | "right" | null)[]; head: Inline[][]; rows: Inline[][][] };
  export function markdown(src: string): Block[]
  ```
  List `items` become `Block[][]` (each item: a leading `p` plus optional nested lists).

- [ ] **Step 1: Write failing tests** in `tests/views/markdown.test.ts`. Update the existing list assertions to the new shape (`items: [[{ t: "p", c: [...] }], ...]`), then add:
  - `"nests lists by indentation"`: `"- a\n  - b\n  - c\n- d"` gives one `ul` with 2 items; item 0 is `[p("a"), ul(2 items)]`.
  - `"parses a table with alignment"`: `"| a | b |\n|:--|--:|\n| 1 | **2** |"` gives `{ t: "table", align: ["left", "right"], head: [[text a],[text b]], rows: [[[text 1],[strong 2]]] }`.
  - `"treats a header line without a separator row as a paragraph"`: `"| a | b |"` gives `["p"]`.
  - `"parses blockquotes recursively and rules"`: `"> quote\n> - item\n\n---"` gives `["quote", "hr"]`, with `quote.c` types `["p","ul"]`.
  - `"keeps the fence language"`: `` "```json\n{}\n```" `` gives `{ t: "pre", v: "{}", lang: "json" }`; a bare fence has no `lang` key.
  - `"leaves unclosed markers literal"`: `inline("**bol")` and `inline("a `code")` each equal one text node of the input.
  - `"keeps non-http links in table cells as text"`: a cell `[x](javascript:alert(1))` stays a text node.

- [ ] **Step 2: Run to verify failure**

  Run: `npx vitest run tests/views/markdown.test.ts`
  Expected: FAIL (new block types and list shape missing).

- [ ] **Step 3: Implement in `markdown.ts`.**
  - Replace the flat list handling with an indentation-aware list parser: a list line's indent (spaces; tab = 4) deeper than its parent's marker starts a nested list inside the previous item's block array. `ol` keeps `start` from the first number (existing behavior across code blocks must still hold: an `ol` split by a `pre` yields `ol`, `pre`, `ol` with the second `start: 2`).
  - Table: a line starting with `|` followed by a separator line matching `^\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?$` with the same cell count; rows continue until a blank line or a line without `|`. Split cells on unescaped `|`, trim, run through `inline`.
  - `quote`: consecutive lines starting with `>`; strip one `> ?` and recurse with `markdown()`.
  - `hr`: a line matching `^\s*([-*_])(\s*\1){2,}\s*$` that is not a list line.
  - `pre`: capture the text after the opening backticks, trimmed, as `lang` only when non-empty.
  - Streaming: leave the existing unclosed-fence behavior. Delete the `lazy:` comment about nesting and tables.
  - Keep the INLINE regex; an unclosed `**` or backtick already fails to match, so it stays text.

- [ ] **Step 4: Update `Markdown.svelte` just enough to compile** against the new `Block` shape (render list items via the existing spans snippet over each item's first `p`); full rendering follows in Task 2. Run `npm run check`.

- [ ] **Step 5: Run tests and gates**

  Run: `npx vitest run tests/views/markdown.test.ts && npm run check`
  Expected: PASS, 0 errors, 0 warnings.

- [ ] **Step 6: Commit**

  ```bash
  git add src/lib/views/markdown.ts src/components/Markdown.svelte tests/views/markdown.test.ts
  git commit -m "feat: parse nested lists, tables, quotes and rules in chat Markdown"
  ```

---

### Task 2: Markdown renderer and user prompt

**Files:**
- Modify: `src/components/Markdown.svelte`, `src/pages/Ask.svelte`
- Test: `tests/views/markdown.test.ts` (parse side already covered); verified by `npm run check` and build.

**Interfaces:**
- Consumes: `Block`, `markdown()` from Task 1.
- Produces: `<Markdown text={string} />` renders every block type with real elements; no new props.

- [ ] **Step 1: Render all blocks.** In `Markdown.svelte` add a recursive `blocks(nodes: Block[])` snippet (snippets may call themselves) and use it for the top level, list items, and quote children.
  - `h` renders `h3`/`h4`/`h5` (levels 1-3 map to `h3`, 4 to `h4`, 5-6 to `h5`), styled as section labels (keep today's weight 600 look; reset margins).
  - `pre` renders a small `lang` label above the block when present.
  - `table` renders `<table>` inside a horizontally scrollable wrapper, honoring `align`.
  - `quote` renders `<blockquote>` with a left border; `hr` renders `<hr>`.
  - Paragraph soft breaks stay as `white-space: pre-line`.
  - Use only design tokens already used in this file (`--s*`, `--r-*`, `--panel`, `--text-2`).

- [ ] **Step 2: Render the user prompt with Markdown.** In `Ask.svelte` replace `<div class="you">{t.prompt}</div>` content with `<Markdown text={t.prompt} />` and drop `white-space: pre-wrap` from `.you`.

- [ ] **Step 3: Extend `INSTRUCTIONS`** (the sentence listing supported Markdown) to also name tables, blockquotes and nested lists.

- [ ] **Step 4: Run gates**

  Run: `npm run check && npx vitest run && npx vite build`
  Expected: 0/0, all tests pass, build succeeds.

- [ ] **Step 5: Commit**

  ```bash
  git add src/components/Markdown.svelte src/pages/Ask.svelte
  git commit -m "feat: render tables, quotes and nested lists; Markdown for user prompts"
  ```

---

### Task 3: Tool activity chips

**Files:**
- Create: `src/lib/views/segments.ts`
- Modify: `src/pages/Ask.svelte`
- Test: `tests/views/segments.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type ToolEvent = { name: string; label: string; ok: boolean; at: number };
  export type Segment = { t: "text"; v: string } | { t: "tool"; e: ToolEvent };
  export function segments(text: string, events: ToolEvent[]): Segment[]
  export function toolLabel(name: string, input: unknown): string
  ```
  `at` is `text.length` when the call started. `segments` clamps offsets into `[0, text.length]`, orders events by `at` (stable), omits empty text segments, and emits trailing text after the last event.
  `toolLabel` returns a short label from the input only (never output): `list_items` → `List items` plus ` · <kind>` or ` · "<query>"`; `read_item` → `Read item`; `list_findings` → `List findings`; `propose_change` → `Propose change`; unknown name → the name. Labels are clipped to 60 characters.

- [ ] **Step 1: Write failing tests** in `tests/views/segments.test.ts`:
  - `"splits text at event offsets"`: text `"ab cd"`, events at 2 and 5 give `text "ab"`, tool, `text " cd"`, tool.
  - `"keeps events with the same offset in call order"`.
  - `"clamps an offset past the end"` and `"drops empty text segments"`.
  - `"labels tools from input only"`: `toolLabel("list_items", { kind: "mcp" })` is `"List items · mcp"`; a 200-character query is clipped to 60 characters; `toolLabel("read_item", { item_id: "x" })` is `"Read item"`.

- [ ] **Step 2: Run to verify failure**

  Run: `npx vitest run tests/views/segments.test.ts`
  Expected: FAIL (module missing).

- [ ] **Step 3: Implement `segments.ts`.**

- [ ] **Step 4: Record events in `Ask.svelte`.** Add `events: ToolEvent[]` to `Turn`, initialized `[]` in `send()`. Wrap every tool returned by `makeTools(...)`: before calling the original `execute`, capture `at = t.text.length`; push `{ name, label: toolLabel(name, input), ok, at }` after it settles (`ok` false on a throw, which is rethrown, or on `{ ok: false }` results). Keep the existing `propose_change` refusal handling inside the same wrapper (do not double-wrap).

- [ ] **Step 5: Render segments.** Replace `<Markdown text={t.text} />` with a loop over `segments(t.text, t.events)`: text segments use `<Markdown>`, tool segments render a muted inline chip (`.chip`, small, `--text-2`, with the label; a warning style when `!ok`). Keep the "Thinking…" placeholder logic when there is no text and no events.

- [ ] **Step 6: Run tests and gates**

  Run: `npx vitest run tests/views/segments.test.ts && npm run check && npx vite build`
  Expected: PASS, 0/0, build ok.

- [ ] **Step 7: Commit**

  ```bash
  git add src/lib/views/segments.ts src/pages/Ask.svelte tests/views/segments.test.ts
  git commit -m "feat: show Claude tool calls inline in Ask Claude"
  ```

---

### Task 4: Shared apply function and persistent proposal state

**Files:**
- Create: `src/lib/claude/apply.ts`
- Modify: `src/pages/Ask.svelte`, `src/components/ProposalCard.svelte`
- Test: `tests/claude/apply.test.ts`

**Interfaces:**
- Consumes: `Proposal` from `src/lib/claude/tools.ts`; `WriteResult` from `src/lib/write.ts` (read it for the exact shape: `ok`, `reason`, `message`, `current`).
- Produces:
  ```ts
  export type ProposalStatus = "open" | "applying" | "applied" | "discarded" | "conflict";
  export type ProposalEntry = { p: Proposal; status: ProposalStatus; include: boolean; failure?: string; current?: string };
  export type Writer = {
    writeKey(file: string, keyPath: string[], value: unknown, base: unknown, source: "claude", prompt?: string): Promise<WriteResult>;
    writeFile(path: string, text: string, baseHash: string | null, source: "claude", prompt?: string): Promise<WriteResult>;
  };
  export function applyEntry(w: Writer, e: ProposalEntry, prompt: string): Promise<void>
  export function applySelected(w: Writer, entries: ProposalEntry[], prompt: string): Promise<void>
  ```
  `applyEntry` mutates the entry: sets `status` to `applied`, `conflict` (with `current` set to the current key value pretty-printed, or whole file text for text proposals, as `ProposalCard.apply` does today), or back to `open` with `failure` set on a non-conflict failure or throw. `applySelected` runs entries with `include && status === "open"` in order and stops after the first entry that ends `conflict` or with a `failure`.

- [ ] **Step 1: Write failing tests** in `tests/claude/apply.test.ts` using fake `Writer` objects (no host needed):
  - `"marks an entry applied on success"`.
  - `"sets conflict with the current value"`: writer returns `{ ok: false, reason: "conflict", current: '{"a":2}' }` for a keyed proposal at `["a"]`; entry ends `conflict` and `current` is `"2"`.
  - `"keeps open with a failure message on a non-conflict failure"` and `"on a thrown error"`.
  - `"applySelected stops at the first conflict and leaves later entries open"`: three included entries, the second conflicts; first `applied`, second `conflict`, third `open`.
  - `"applySelected skips entries with include false and entries not open"`.
  - `"two entries on the same file apply in order"`: the writer records call order.

- [ ] **Step 2: Run to verify failure**

  Run: `npx vitest run tests/claude/apply.test.ts`
  Expected: FAIL (module missing).

- [ ] **Step 3: Implement `apply.ts`** by moving the logic out of `ProposalCard.apply` (same calls: `writeKey(p.file, p.keyPath, snapshot(p.value), snapshot(p.base), "claude", prompt)` or `writeFile(p.file, p.after, await sha256(p.before), "claude", prompt)`; conflict value extraction via `getAt`/`parseJson`). Use `$state.snapshot` only at the call site in Svelte code; `apply.ts` takes plain values (structuredClone is not needed).

- [ ] **Step 4: Move state into turns.** In `Ask.svelte`, `Turn.proposals` becomes `ProposalEntry[]`; the propose callback pushes `{ p, status: "open", include: true }`. `ProposalCard.svelte` takes `entry: ProposalEntry`, `prompt`, `onapply`, `ondiscard` (and `selectable?: boolean` used in Task 5), reads status from `entry`, and no longer holds local status. Single-proposal Apply calls `applyEntry({ writeKey: app.writeKey.bind(app), writeFile: app.writeFile.bind(app) }, entry, prompt)`; Discard sets `entry.status = "discarded"`. Ask renders `ProposalCard` for turns with one proposal (group in Task 5).

- [ ] **Step 5: Run tests and gates**

  Run: `npx vitest run && npm run check && npx vite build`
  Expected: all pass, 0/0.

- [ ] **Step 6: Commit**

  ```bash
  git add src/lib/claude/apply.ts src/pages/Ask.svelte src/components/ProposalCard.svelte tests/claude/apply.test.ts
  git commit -m "refactor: keep proposal status in turn state and share one apply path"
  ```

---

### Task 5: Proposal group UI

**Files:**
- Create: `src/components/ProposalGroup.svelte`
- Modify: `src/components/ProposalCard.svelte`, `src/pages/Ask.svelte`
- Test: logic is covered by Task 4; this task is verified by `npm run check`, build and the manual flow in Final Verification.

**Interfaces:**
- Consumes: `ProposalEntry`, `applySelected`, `applyEntry` from Task 4.
- Produces: `<ProposalGroup entries={ProposalEntry[]} prompt={string} />`.

- [ ] **Step 1: `ProposalGroup.svelte`** for turns with 2+ proposals:
  - Header "n changes proposed" with Select all / Select none (affect only `open` entries).
  - One `ProposalCard` per entry with `selectable` true, showing an include checkbox bound to `entry.include` (disabled unless `open`).
  - Buttons: **Apply selected (k)** where k counts `include && open` entries, disabled when k is 0 or any entry is `applying`; **Discard rest** sets every `open` entry's `status` to `discarded`.
  - Apply selected calls `applySelected` with the same `Writer` as Task 4. A conflicting entry shows its existing conflict view with only Discard.
  - Once no entry is `open`, show a one-line summary ("2 applied, 1 discarded").

- [ ] **Step 2: `ProposalCard.svelte`:** when `selectable`, render the include checkbox in the header and hide the per-card Apply (keep Discard).

- [ ] **Step 3: `Ask.svelte`:** render `ProposalGroup` when `t.proposals.length > 1`, otherwise the single `ProposalCard`.

- [ ] **Step 4: Run gates**

  Run: `npm run check && npx vitest run && npx vite build`
  Expected: 0/0, all pass, build ok.

- [ ] **Step 5: Commit**

  ```bash
  git add src/components/ProposalGroup.svelte src/components/ProposalCard.svelte src/pages/Ask.svelte
  git commit -m "feat: group a turn's proposals with include switches and apply selected"
  ```

---

### Task 6: Tell Claude what happened to proposals

**Files:**
- Modify: `src/lib/claude/tools.ts` (new exported helper), `src/pages/Ask.svelte`
- Test: `tests/claude/tools.test.ts`

**Interfaces:**
- Consumes: `ProposalEntry` from Task 4.
- Produces:
  ```ts
  export function proposalNote(entries: { p: Proposal; status: string }[], home: string | undefined, extra: string[]): string
  ```
  Returns `""` when no entry is `applied`, `discarded` or `conflict`; otherwise one line `[Proposals: applied <where>; discarded <where>; conflict <where>]` listing only groups that have entries, entries joined by `, `. `<where>` is the file with `home` replaced by `~`, plus ` · <keyPath joined by .>` when keyed, passed through `redactValue`-based line redaction (`redLines`) so secret-looking file or key text becomes the placeholder. Entries still `open`/`applying` are omitted.

- [ ] **Step 1: Write failing tests** in `tests/claude/tools.test.ts`:
  - `"returns an empty note when nothing was decided"`.
  - `"lists applied, discarded and conflicted proposals by file and key"`: expect exactly `[Proposals: applied ~/.claude/settings.json · model; discarded ~/.claude/settings.json · permissions.allow; conflict ~/CLAUDE.md]` for three entries (one text-file entry without keyPath).
  - `"never includes values"`: a proposal whose `after` and `value` contain `sk-secret-123` yields a note without that string.
  - `"redacts secret-like key paths"`: a key path containing a configured extra redact pattern becomes `PH`.

- [ ] **Step 2: Run to verify failure**

  Run: `npx vitest run tests/claude/tools.test.ts -t "Proposals"`
  Expected: FAIL (`proposalNote` undefined).

- [ ] **Step 3: Implement `proposalNote`** in `tools.ts` (reuse `redLines`/`red`).

- [ ] **Step 4: Use it in `messages()`** in `Ask.svelte`: for each earlier turn with text, append `\n\n${note}` to the assistant content when `proposalNote(t.proposals, app.host?.home, app.prefs.redactPatterns)` is non-empty. Add to `INSTRUCTIONS`: "A line starting [Proposals: ...] on an earlier answer records what the user did with your proposals. Do not propose a discarded change again unless the user asks."

- [ ] **Step 5: Run tests and gates**

  Run: `npx vitest run && npm run check && npx vite build`
  Expected: all pass, 0/0.

- [ ] **Step 6: Commit**

  ```bash
  git add src/lib/claude/tools.ts src/pages/Ask.svelte tests/claude/tools.test.ts
  git commit -m "feat: tell Claude which proposals were applied or discarded"
  ```

---

### Task 7: Connectors and plugin MCP coverage

**Files:**
- Modify: `src/lib/scan/model.ts`, `src/lib/scan/tracked.ts`, `src/lib/scan/mcp-state.ts`, `src/lib/platform/paths.ts`
- Modify: `src/components/Tree.svelte` only if the new origins need a label (check `i.detail` use at line 28 first; `detail` already renders)
- Test: `tests/scan/model.test.ts`, `tests/scan/tracked.test.ts`, `tests/actions.test.ts`

**Interfaces:**
- Produces:
  - `paths(home)` gains `syncedPlugins: \`${home}/.claude/plugins/synced\``.
  - `Origin` in `mcp-state.ts` becomes `"local" | "project" | "user" | "connector" | "plugin" | "managed"`.
  - `Tracked` gains no new fields. Synced plugin roots and the connector list are discovered inside `model.ts` (`pluginItems` reads `installed_plugins.json`; add `syncedPluginItems(host)`).
  - In `model.ts`: `pluginRootItems(host: Host, id: string, root: string): Promise<Item[]>` holds the body of the current per-root loop (extension files, `hooks/hooks.json`, `.mcp.json`) plus inline `.claude-plugin/plugin.json` `mcpServers`.

- [ ] **Step 1: Write failing tests** in `tests/scan/model.test.ts` (reuse its `homeFiles`/`scan` helpers and the `H` home constant):
  - `"lists claude.ai connectors from the connected list"`: `~/.claude.json` has `claudeAiMcpEverConnected: ["claude.ai Gmail", "claude.ai Exa"]` and `mcpNeedsAuthNoticed: ["claude.ai Exa"]`. Expect two `mcp` items, `layer: "global"`, `readonly: true`, `detail: "claude.ai connector"`; `claude.ai Exa` has `detail: "claude.ai connector · needs sign-in"`. Add `["claudeAiMcpEverConnected"]` to `claudeJsonKeyPaths` in `tracked.ts` and make `jsonItems` expand an array at that key into per-name `mcp` items (handled in `keyItems` via a dedicated branch for the key).
  - `"every connector gets an MCP access row in each project"`: with a project that has no toggles, `st` includes both connector names with `{ origin: "connector", enabled: true }`.
  - `"reads inline mcpServers from plugin.json"`: an installed plugin whose `.claude-plugin/plugin.json` has `mcpServers: { inline: { command: "x" } }` yields an `mcp` item `inline` with `fromPlugin` set and `readonly: true`; a string `mcpServers: "./servers.json"` is read relative to the root; `"../outside.json"` is ignored (no read outside the root).
  - `"an unparseable plugin.json yields a bad-json item and the scan continues"`.
  - `"scans synced plugins"`: files under `${H}/.claude/plugins/synced/<id>/<uuid>/.claude-plugin/plugin.json` (`{ "name": "stripe" }`) plus `.mcp.json` give `mcp` items with `fromPlugin: "stripe@synced"`; a directory containing `.claude-plugin/marketplace.json` is skipped.
  - `"marks servers of disabled plugins as disabled"`: `~/.claude/settings.json` `enabledPlugins: { "stripe@synced": false }` makes the plugin's `mcp` items `disabled: true`; an enabled or unlisted plugin's items are not disabled.
  - `"adds plugin and managed servers to MCP access"`: an enabled plugin server appears as `plugin:<plugin>:<server>` with `origin: "plugin"`; a `managed-mcp.json` server appears with `origin: "managed"` and `locked: "Set by your organization"`; a disabled plugin's servers do not get rows.
  - In `tests/actions.test.ts`: `"managed MCP access rows offer no actions"` (locked) and `"plugin MCP access rows toggle through the connector route"` (`availableActions` returns disable/enable; the action routes to `mcpToggle`).
  - In `tests/scan/tracked.test.ts`: `claudeJsonKeyPaths([])` includes `["claudeAiMcpEverConnected"]` and `["mcpNeedsAuthNoticed"]`.

- [ ] **Step 2: Run to verify failure**

  Run: `npx vitest run tests/scan tests/actions.test.ts`
  Expected: FAIL on the new tests only.

- [ ] **Step 3: Implement connectors.** Track the two new `~/.claude.json` keys (read-only; `jsonItems` already marks non-`mcpServers` keys read-only). Build connector `mcp` items from the array, with ids stable per name; compute `needsAuth` from the second array in the same pass (both keys come from the same parsed file).

- [ ] **Step 4: Implement `pluginRootItems` and synced scanning.** Move the body of the per-root loop out of `pluginItems` unchanged, add the inline `plugin.json` read (object or string path; reject paths that resolve outside `root` by checking the normalized relative path does not start with `..`; bad JSON becomes `badJson`). `syncedPluginItems(host)` lists `paths(home).syncedPlugins/*/*` directories, skips ones with `.claude-plugin/marketplace.json`, reads `.claude-plugin/plugin.json` `name` (skip the directory when missing or invalid), and calls `pluginRootItems(host, \`${name}@synced\`, dir)`. Call it from `buildModel` after the tracked loop (it needs no `Tracked` entry; add the synced directory to `trackedScope` roots only if drift watching requires it, otherwise leave it).

- [ ] **Step 5: Disabled plugins.** After items are built, read `enabledPlugins` values from global `plugin` items (already produced by `keyItems`); for each plugin id set to `false`, set `disabled: true` on items whose `fromPlugin` equals that id.

- [ ] **Step 6: MCP access rows.** In `mcpStateItems`, add rows (after the existing `add(...)` calls) for: connector items (global `mcp` items with `detail` starting `claude.ai connector`) as origin `connector`; enabled plugin `mcp` items (not `disabled`) named `plugin:${plugin}:${name}` as origin `plugin` (plugin = `fromPlugin` before `@`); managed-layer `mcp` items as origin `managed`, `locked: "Set by your organization"`. Existing precedence stays (a name already present keeps its first origin). `plugin` rows toggle through `mcpToggle`; `availableActions` and the router in `actions.ts` need no change beyond tests, because the existing `mcp-state` branch already routes non-`project` origins to `mcpToggle` and locked rows to no actions.

- [ ] **Step 7: Run tests and gates**

  Run: `npx vitest run && npm run check && npx vite build`
  Expected: all pass, 0/0, build ok. The existing test `"lists the MCP servers that apply to each project"` still passes; extend its fixtures only if its expected row list changes because of the new rows.

- [ ] **Step 8: Commit**

  ```bash
  git add src/lib/scan src/lib/platform/paths.ts tests/scan tests/actions.test.ts
  git commit -m "feat: scan claude.ai connectors, synced plugins and inline plugin MCP servers"
  ```

---

## Final Verification

- [ ] `npm run check` shows 0 errors and 0 warnings; `npx vitest run` passes; `npx vite build` passes (`tests/build.test.ts` included).
- [ ] Dispatch review per `superpowers:requesting-code-review`, then `superpowers:receiving-code-review` on the feedback.
- [ ] `/publish-artifact preview`, then in the installed app: ask for a change touching two keys; confirm one group, switch one off, "Apply selected (1)", then open the Timeline and confirm one Claude change; leave Ask and return, statuses persist; ask a follow-up and confirm Claude does not re-propose the discarded change; the MCP page lists the claude.ai connectors and synced plugin servers, with disabled plugins marked.
- [ ] Finish with `superpowers:finishing-a-development-branch` (push, PR into `main`, per `.github/pull_request_template.md`). Never merge.
