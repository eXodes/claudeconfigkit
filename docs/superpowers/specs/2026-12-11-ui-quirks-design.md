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
