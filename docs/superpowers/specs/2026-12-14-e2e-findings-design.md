# Fix the app findings recorded by the E2E suite

**Intent:** PR #43 recorded one app bug as `test.fixme` and three findings with no failing test. Fix all four in one PR, each covered by a test that fails first.

**Goals:**
1. Ask Claude: a batch of proposals cannot be applied or discarded while the turn is still running, so no proposal is applied unread.
2. Ticking a proposal in a group logs no `ownership_invalid_mutation` warning.
3. A failed Ask tool line says it failed in words, not only by colour.
4. Every tree copy of the selected item exposes its selected state to assistive tech.

**Non-goals:** the Ask "Stop" e2e timing margin, flaky dev-server loads, other Ask or Tree behaviour, Map or QuickOpen selection.

**Anti-goals:** a disabled button with no visible reason; a second source of truth for "selected" in the tree.

**Constraints:** CLAUDE.md gates (check 0/0, vitest, build, playwright). DESIGN.md motion and `sel` surface rule (`tests/design.test.ts` checks every rule that paints `var(--sel)` rebinds `--text-2`/`--text-3`). No `{@html}`. Chromium cannot be downloaded in the cloud workspace, so Playwright runs only in CI on the PR (Exo chose the cloud build).

## Findings on main

1. `ProposalGroup.svelte` disables "Apply selected" only on `!k || busy`. It is never told the turn is running (`Ask.svelte` has `running` but does not pass it). Proposals arrive with `include: true` (`ask.svelte.ts`), so one landing just before the click is applied unread. "Discard rest" has the same race.
2. `ProposalCard.svelte` binds `bind:checked={entry.include}` on a prop it does not own. Reproduced in happy-dom: one warning per tick. A plain `onchange` that writes `entry.include` still warns; a callback that lets `ProposalGroup` write it does not.
3. `ToolLine.svelte` marks a failed call only with class `bad` (warn colours, `app.css` `.tool-line.bad`).
4. `Tree.svelte` marks selected rows with class `sel` only. `reveal()` finds them with `a.sel`; unit and e2e tests assert the class.

## Approaches

**1. Batch actions while streaming**
- **Pass `live` to `ProposalGroup`, disable "Apply selected" and "Discard rest" while live (picked):** smallest change, matches the fixme test. Select all/none and per-card Discard stay usable: they write nothing or affect only a card you can see.
- Arrive unticked: changes the default that the existing "apply all" flow relies on, and still allows an unread apply by "Select all".
- Hide the group's action row until done: the row jumps in at the end, against the motion rule.

**2. Ownership warning**
- **`oninclude` callback on `ProposalCard`, the group writes `e.include` (picked):** verified warning-free; the group already writes `include` in Select all/none.
- `$bindable` on `entry`: needs `bind:entry` through an `#each` over a prop, which moves the warning up a level.

**3. Failed tool line**
- **Visible word "failed" after the label, inside `.bad` (picked by Claude, Exo did not object):** readable by everyone, no new asset.
- New `alert` icon: needs a path, a DESIGN.md icon entry and a text label anyway.

**4. Tree selection**
- **`aria-current="page"` on each selected row link, drop the `sel` class, select and style by `a[aria-current="page"]` (picked):** one source of truth. Each copy links to the current location, which is what `page` means. Sidebar already uses `aria-current="page"`.
- Keep `sel` and add the attribute (Sidebar's pattern): two markers of one state.

## Design

- `Ask.svelte`: `<ProposalGroup ... live={t.status === "running"} />`.
- `ProposalGroup.svelte`: prop `live = false`; "Apply selected" `disabled={!k || busy || live}`, "Discard rest" `disabled={busy || live}`. While `live`, a muted line under the row: "More changes may still arrive." (no motion: it replaces nothing and the row keeps its place; it leaves when the turn ends, through `slide` with `dur("base")` so the row does not jump).
- `ProposalCard.svelte`: prop `oninclude?: (v: boolean) => void`; checkbox `checked={entry.include} onchange={(e) => oninclude?.(e.currentTarget.checked)}`. `ProposalGroup` passes `oninclude={(v) => (e.include = v)}`.
- `ToolLine.svelte`: when `!e.ok`, append `<span class="state">failed</span>` after the label/target. Text stays `warn`.
- `Tree.svelte`: `aria-current={sel ? "page" : undefined}` instead of `class={{ sel, ... }}`; `reveal()` queries `a[aria-current="page"]`; CSS `a.sel` becomes `a[aria-current="page"]` with the same body.
- Docs: DESIGN.md Tree and Tool line bullets; `docs/ui-behaviour.md` gains a short "Ask Claude" section with the streaming rule, and the Tree "Highlighting" part names `aria-current`.

## Tests (fail first)

- `tests/ui/proposals.svelte.test.ts` (new): group with `live` has both batch buttons disabled and enables them when `live` turns false; ticking a box changes `include` and logs no `ownership_invalid_mutation`.
- `tests/ui/ask.svelte.test.ts`: a failed tool line contains "failed"; a good one does not.
- `tests/ui/tree.svelte.test.ts`: `a.sel` assertions become `aria-current="page"`.
- `tests/e2e/ask.e2e.ts`: drop the `test.fixme`; the failed-line test asserts the word.
- `tests/e2e/home.e2e.ts`: assert `aria-current="page"` instead of the class.

**Left to the builder:** exact wording placement inside `.tool-line`, and whether the hint line needs its own class.
