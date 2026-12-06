# Tree Toggle Reset Fix Design

Small change: one component, one concern, no new behavior.

## Intent

Collapse all / Expand all on the Home tree sets every section and group. Afterwards the user opens or closes some by hand. Later the tree snaps every one of them back to the button's state without any click. It should only change when the button is clicked.

## Cause

`Tree.svelte` bound `open={expanded}` on each `<details>`. Svelte compiles that into the same effect as the section and group labels, so any change to `items` (rescan, drift tick, write) re-ran it and reset every `<details>`.

## Approaches

- **Attach, tracking only the button state (chosen).** A `{@attach}` on each `<details>` reads `expanded` in its own effect. It runs when the element mounts and when the button flips, never on a data refresh. New sections and groups still start in the current state.
- **Drop the binding, loop over the `<details>` in the click handler.** Manual toggles survive, but a section added by a later refresh mounts open regardless of the button, so the state drifts.
- **Remember each section's open state in a map.** Fixes both, but adds state and keys to track for no gain over the attach.

## Goals and non-goals

- Goal: manual toggles survive refreshes; the button still drives all sections.
- Non-goal: remembering open state across reloads (already out of scope for Home).

## Constraints

- One devDependency, `happy-dom`, so a regression test can mount the component.

## Left to the builder

Test layout and the exact attachment name.
