# Tree collapsed by default

- **Intent:** the sidebar tree opens every section and group on load. It should load collapsed.
- **Goals:** all sections and groups closed on load; the toggle reads "Expand all"; selecting an item still opens the way to it.
- **Non-goals:** remembering the expand state across launches.
- **Anti-goals:** a refresh closing or reopening what the user arranged.
- **Constraints:** no new component, token or interaction pattern.

## Approaches

- **Flip the initial state in `src/components/Tree.svelte`** (picked): one line, the toggle and sections already follow it.
- **Add a saved preference:** remembers the choice, but nobody asked for it.
