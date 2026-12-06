# Ask Claude rendering, grouped approvals and full connector coverage

Date: 2026-12-06. Size: project (touches `src/lib/claude/tools.ts`).

## Intent

Ask Claude is the part of the app that talks to the `sample` model. It has three gaps:

- **Rendering.** Replies go through a partial hand-written Markdown parser. The user's own prompt shows as plain text. Tool calls Claude makes are invisible.
- **Approvals.** Each proposed change is its own card, approved one at a time. A card's status lives only in the component, so after leaving the Ask page an applied card shows "Apply" again. Claude is never told what the user applied or discarded.
- **Connectors.** The scan lists a claude.ai connector only after it has been toggled once. It does not read plugins synced from claude.ai, MCP servers declared inline in a plugin's manifest, or whether a plugin is enabled.

Outcome: rich, streaming-safe messages on both sides; one approval group per turn with include switches; every connector and plugin MCP server on the machine listed, with its enabled state.

## Goals

- Both user and assistant messages render nested lists, tables, blockquotes, horizontal rules, fenced-code language labels and real heading levels.
- Half-finished Markdown during streaming never swallows the rest of the reply.
- Tool calls appear inline as short, redacted chips between text segments.
- A turn with several proposals shows one group with a per-proposal include switch and an "Apply selected" action.
- Proposal status survives navigating away and back.
- Claude sees on later turns which proposals were applied, discarded or conflicted.
- The scan lists claude.ai connectors, synced plugins, inline plugin MCP servers, and marks servers of disabled plugins as disabled.

## Non-goals

- Syntax highlighting in code blocks.
- Fetching connector URLs or auth state from claude.ai (no such data exists locally).
- Desktop remote connectors.
- Editing plugin or connector definitions (they stay read-only; only the existing per-project on/off toggle applies).

## Anti-goals

- Anything that renders model or config text through `{@html}`.
- Anything new reaching Claude without redaction.
- Writing user files outside the safe-write path.

## Constraints

- Project rules: no new runtime dependency, no remote assets, writes only through `src/lib/write.ts`, Conventional Commits.
- The single-file build must still pass `tests/build.test.ts`.
- Existing `Item` ids and the current MCP on/off toggle (`mcpToggle` in `src/lib/actions.ts`) must keep working.

## Approaches

**Parser**
1. Extend `src/lib/views/markdown.ts`. No dependency, keeps the no-`{@html}` property. More code to maintain.
2. Use a Markdown library's lexer rendered through Svelte. Full CommonMark, but adds a dependency, a token-to-AST layer and roughly 40 KB.

Chosen: 1.

**Approval toggle**
1. Per-proposal include switch plus "Apply selected (n)". Chosen.
2. Collapse/expand group with Apply all / Discard all. Less control.
3. Both. More UI than the need justifies.

**Conflict during group apply**
1. Stop at the first conflict. Applied proposals stay applied, the conflicting one shows its diff, the rest stay selected. Chosen.
2. Skip it and continue. Harder to reason about after the fact.

**Feedback to Claude**: send applied/discarded/conflict notes for earlier turns (chosen) or keep history as prompt and reply text only.

## Design

### A. Parser and message rendering

`markdown.ts` keeps its AST (`Block`, `Inline`) and grows:

- List items hold child blocks, so lists nest by indentation depth.
- A table block: header cells, per-column alignment, rows; cells are inline content. A header line with no separator row yet is a paragraph.
- A blockquote block parsed recursively.
- A horizontal-rule block.
- `pre` keeps the fence info string as `lang`, shown as a label.
- Headings keep their level and render as real heading elements.
- A lone `**`, `*` or backtick with no closer stays literal. Open fences and tables render as complete-so-far.
- Links stay http(s) only. A soft line break renders as a line break, for both sides.

`Markdown.svelte` renders the new blocks, recursing for nested content. The user's prompt goes through the same component. The instruction text sent to Claude lists the newly supported syntax.

**Tool activity.** Every tool Claude calls is wrapped in `Ask.svelte`, not only the proposal tool. Each call records name, a short label (item name, query or kind), success, and the length of the reply text at the time of the call. The label never contains raw tool output. A pure helper in `src/lib/views/segments.ts` splits reply text at those offsets into text segments and tool chips.

### B. Grouped approvals

- Each turn's proposals become entries holding the proposal, its status (open, applying, applied, discarded, conflict), its include flag, and failure or current-content details. They live in the module-level turn state, so they survive page changes.
- The apply logic moves out of `ProposalCard.svelte` into one function used by both the single card and the group. It performs the same write calls as today (`writeKey` or `writeFile`) and returns the new status.
- `ProposalCard.svelte` becomes presentational. With exactly one proposal the turn keeps today's Apply/Discard. With two or more, a new `ProposalGroup.svelte` shows "n changes proposed", select all/none, include switches, "Apply selected (k)" and "Discard rest". Apply runs in order and stops at the first conflict.
- **Feedback.** When building the next request, each earlier assistant turn gets an appended line listing applied, discarded and conflicted changes by file (home shown as `~`) and key path, passed through the existing redaction. Instructions tell Claude not to re-propose discarded changes unless asked.

### C. Connectors and plugins

- **claude.ai connectors.** Read the connector name list the CLI keeps in `~/.claude.json` (`claudeAiMcpEverConnected`). Each name becomes a read-only `mcp` item on the global layer, flagged as needing auth when also present in `mcpNeedsAuthNoticed`.
- **Synced plugins.** Scan `~/.claude/plugins/synced/<id>/<uuid>/`. Each has a `.claude-plugin/plugin.json`; the plugin id is `<name>@synced`. Directories containing a `marketplace.json` are marketplace checkouts and are skipped. The existing per-plugin-root reading in `src/lib/scan/model.ts` is factored into one function used for installed and synced roots.
- **Inline plugin servers.** The shared per-root function also reads `mcpServers` from `.claude-plugin/plugin.json` (object, or a path string resolved against the root) in addition to `.mcp.json`.
- **Enabled state.** Read `enabledPlugins` from user settings; items of a plugin set to `false` are marked disabled.
- **MCP access rows** (`src/lib/scan/mcp-state.ts`): claude.ai connectors appear under the existing connector origin for every project. Enabled plugin servers (named `plugin:<plugin>:<server>`) get a new `plugin` origin, and managed servers a `managed` origin, locked with "Set by your organization". The `Origin` union and its label maps are extended.

## Left to the builder

- Exact CSS for tables, quotes and the group header (reuse existing tokens).
- Chip wording per tool.
- Whether the apply function sits in `tools.ts` or a new `src/lib/claude/apply.ts`.
- Handling a `plugin.json` that is unparseable: surface it as a bad-JSON item like the other manifests.

## Verification

Unit tests for the parser, the segment splitter, group-apply conflict handling (using `tests/support/memory-host.ts`), redaction of the feedback line, and the scan and MCP access additions. Gates: `npm run check`, `npx vitest run`, `npx vite build`. Manual: publish a preview, apply part of a multi-proposal group, navigate away and back, and confirm the MCP page lists the connectors and synced plugin servers.
