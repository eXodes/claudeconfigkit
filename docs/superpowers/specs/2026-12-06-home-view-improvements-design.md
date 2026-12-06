# Home view improvements: design

## Intent
Home is a fixed two-pane grid: the config tree on the left (every group hardcoded open, 240-320px) and Overview, Inspector or Editor on the right. Four gaps:

1. No way to ask for a small change without leaving Home.
2. The tree cannot be collapsed in bulk and the pane divider cannot be moved.
3. Project order in the tree is alphabetical by label, not the user's order.
4. Quick Open exists (Cmd+K) but is not discoverable from Home.

## Goals
- A one-line quick change prompt at the top of Overview. It shows only the proposals that need approval, never Claude's chat text.
- Collapse all / Expand all for the tree, and a draggable, keyboard-operable divider whose width is remembered.
- Tracked projects can be ordered by hand in Preferences, and Home follows that order.
- An input-styled button at the top of the tree that opens the existing Quick Open dialog.

## Non-goals
- Sorting of anything other than tracked projects.
- Remembering which tree groups are collapsed.
- Conversation history in quick change (each request is one-shot).
- Opening files in the OS.

## Constraints
- Nothing new reaches Claude without redaction, and all writes use the existing safe-write path (`applyEntry` to `app.writeKey` / `app.writeFile`).
- No rescan when only UI preferences change (width, order).
- No `{@html}` with config values or Claude output, no remote assets.
- Components are not rendered in tests, so logic lives in pure functions under `src/lib/` and is tested there.

## Approaches (quick change)
- **A. Shared module (chosen).** Move the send logic out of `Ask.svelte` into `src/lib/claude/ask.svelte.ts`. Ask keeps its thread, Home makes one-shot calls. Instructions, tools and redaction stay in one place.
- B. Separate copy inside a Home component. Rejected: duplicated instructions and tool wiring drift apart, and redaction would be handled in two places.
- C. Jump to the Ask page with the request pre-sent. Rejected: proposals would not show on Home.

## Design

### Quick change
- `ask.svelte.ts` exports what Ask used to hold inline: the `Turn` type, `INSTRUCTIONS`, a pure `buildMessages`, `newTurn`, `runTurn` (sample call, tool wrapping with events and rejected list, error mapping) and the `writer`. A shared `askState.blocked` replaces Ask's module-level flag.
- `QuickChange.svelte` is a one-line input with Send/Stop at the top of `Overview.svelte`. Each send replaces the previous result. It appends one instruction line: the user sees only the proposals, so every change must go through propose_change.
- It renders: proposals (`ProposalGroup` for more than one, `ProposalCard` for one), one line per refused proposal, the error callout, "No changes proposed" when a finished request has no proposals, and a running state. Answer text and tool chips are hidden. It renders nothing when Claude is unavailable or blocked, as on the Ask page.

### Collapse and divider
- `Tree.svelte` gets a header with a Collapse all / Expand all toggle. A local `expanded` state drives `open` on every section and group `<details>`. Not saved.
- `Home.svelte` grid becomes `var(--tree-w) auto 1fr` with a `role="separator"` divider (focusable, `aria-valuenow/min/max`). Pointer drag resizes live and saves on release. Left/Right arrows step 16px. Double-click resets to 280px. Width is clamped to 200-600px.
- `Prefs.treeWidth?: number` is validated in `loadPrefs` (finite number, clamped, otherwise dropped). `App.setTreeWidth(n)` follows the `setProjectMeta` pattern: exclusive, save, assign, no rescan.

### Project order
- The order of `prefs.projects` is the order. No new field.
- `AppPrefs.svelte` rows get up/down buttons and native drag and drop. A pure `reorder(list, from, to)` in `src/lib/views/prefs.ts` computes the new list.
- `App.setProjectOrder(projects)` rejects any list that is not a permutation of the current one, then saves without a rescan.
- `treeSections` keeps project input order. Label groups are ordered by the position of their first project, unlabelled ("Other") last, projects with the same label stay adjacent. This replaces the A-Z label sort.

### Quick Open button
- `QuickOpen.svelte` exports `openQuickOpen()` from a module script, which opens the mounted dialog the same way Cmd+K does.
- The tree header shows a full-width button styled like an input: "Search config..." and a `Cmd+K` hint.

## Left to the builder
Exact CSS, copy for empty and error states, and the handle's hit area, within the repo's existing tokens.
