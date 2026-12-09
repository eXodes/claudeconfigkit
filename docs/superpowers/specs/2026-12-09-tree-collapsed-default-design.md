# Tree collapsed by default

- **Intent:** the sidebar tree opens every section and group on load. It should load collapsed.
- **Goals:** all sections and groups closed on load; the toggle reads "Expand all"; selecting an item still opens the way to it; the toggle reads "Collapse all" and closes everything whenever any top-level section is open, however it was opened, and "Expand all" when none is.
- **Non-goals:** remembering the expand state across launches.
- **Anti-goals:** a refresh closing or reopening what the user arranged.
- **Constraints:** no new component, token or interaction pattern.

## Approaches

- **Flip the initial state in `src/components/Tree.svelte`** (picked): one line, the toggle and sections already follow it.
- **Add a saved preference:** remembers the choice, but nobody asked for it.

## Toggle label

- **Follow what is open at the top level** (picked): matches what the user sees.
- **Count nested groups too:** a group left open inside a closed section would read "Collapse all" with nothing visibly open.
