# UI quirks: Find config, dialog dismiss, kind labels, pointer cursor

## Intent
Four small UI fixes. Quick open is renamed and moved so it reads as navigation, the dialog behaves like any dialog, kind labels read as words, and clickable things look clickable.

## Goals
- "Quick open" becomes **Find config**, at the bottom of the sidebar, styled like an idle sidebar link with the shortcut hint right-aligned.
- Clicking the dialog backdrop closes it.
- Kind labels (Inspector badge, Find config result detail) are Title Case: Setting, Hook, MCP Server, MCP State, Plugin, Plugin State, Skill, Skill State, Agent, Command, Memory, Extension.
- Every clickable element shows `cursor: pointer`; text inputs keep the text cursor; disabled controls do not get a pointer.

## Non-goals
- No change to the shortcut, search ranking or result list.
- No change to other casing; sentence case stays everywhere else.

## Constraints
- DESIGN.md owns the look: add the sidebar entry, the kind-badge Title Case exception (the user's call, overriding "sentence case everywhere") and the cursor rule in the same branch.
- Motion: the dialog keeps its existing fade and scale; a backdrop dismiss uses the same close path.

## Approaches
- **Dismiss**: native `closedby="any"` on the dialog (chosen) vs a manual click-target check. Native is less code and handles the light-dismiss edge cases.
- **Kind label**: one `KIND_LABEL` record next to the `Kind` type (chosen; the compiler forces a label per kind) vs a generic title-case function (gets "MCP" wrong).
- **Cursor**: one global rule in `src/app.css` (chosen) vs per-component fixes. The per-component local overrides that fight it are deleted.
- **Find config**: a button after the nav in `Sidebar.svelte`, pushed down with `margin-top: auto`; removed from the Tree head.

## Left to the builder
Exact spacing of the sidebar button (match idle link padding), and the icon (existing `search`).

## Addendum: group labels and landing preview

### Intent
Tree group labels (Plugins, Projects, a user's label groups, Other) read as headings above the sections they hold. The landing preview and the README screenshot show the app as it is now.

### Goals
- Group labels render uppercase.
- The landing preview's Global rows show the globe mark, as the real tree does.
- `docs/screenshot.png` is regenerated from the preview, so it shows Find config.

### Non-goals
- No letter-spacing, no change to section, group or Inspector labels, no change to the label strings.

### Constraints
- DESIGN.md says "No uppercase or tracked labels" (Typography and Don'ts). It gets one exception: tree group labels, at `xs`, weight 600, `text-2`, uppercase only.
- The preview's own rule stays true: marks show only in a section whose rows come from more than one layer. The Global section gets one claude.ai connector row so it mixes.
- The screenshot keeps the transparent background and the 1000x900 at 2x capture, clipped to `.preview` plus 24px.

### Approaches
- **Uppercase:** `text-transform: uppercase` on `.grp` (chosen) vs uppercase strings in `tree.ts`. CSS keeps search, tests and screen reader text unchanged.
- **Marks:** add the marks and a mixing row to the sample data (chosen) vs mark every Global row with no mixing row, which would contradict the preview's comment and the real app.

### Left to the builder
If the extra row overflows the preview's fixed height, drop a row elsewhere rather than resize the preview.

## Addendum: preview kind badge

The landing preview hardcodes the Inspector kind badge as "setting" (`src/pages/Landing.svelte:160`), so the README screenshot shows the raw value the app no longer shows. The badge reads `KIND_LABEL.setting` ("Setting"), the same record the real Inspector uses, so the preview cannot drift from it again. Approach: reuse `KIND_LABEL` (chosen) vs hardcode "Setting" (drifts again). Goal: the screenshot shows "Setting". Non-goal: no other preview copy changes.

## Addendum: "Overridden by" link spacing

In the Inspector, each "Overridden by" entry puts the layer mark and the space after it inside the underlined link (`src/components/Inspector.svelte:177`), so the gap between the mark and the text is underlined. The mark sits outside the link with a plain space, as the Defined-in row already does (`Inspector.svelte:163`). Approaches: mark outside the link, existing pattern (chosen) vs an inline-flex link with a gap (keeps the mark clickable, new pattern for a decorative mark). Goal: the link text starts at its first letter and only the words are underlined. Non-goals: no other link or mark changes; the only other site with a mark inside a link is a Timeline row that is not underlined text.
