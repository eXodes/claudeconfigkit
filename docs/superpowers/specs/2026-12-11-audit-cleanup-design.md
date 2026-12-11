# Audit cleanup: shared helpers and Svelte 5 idioms

## Intent
A behaviour-preserving cleanup from a Refactoring Guru smell audit and the Svelte autofixer. Less duplicated code, fewer effects that write state, and one way to do each small thing.

## Goals
- One copy of each tiny helper (`isObj`, error text, file name, parent dir) in `src/lib/util.ts`; the unused copy in `history/restore.ts` goes.
- `actions.ts` reads and writes whole JSON settings files one way (`readJson` plus one whole-file writer) instead of three.
- Dynamic `{#each}` lists are keyed where a unique key exists.
- State that only resets when an input changes is a writable `$derived`, not an `$effect` (Timeline `limit`, Home `editing`). Map `pin` stays an `$effect`: as a derived it would read `graph()` and form a cycle.
- Landing listens to window and document through `<svelte:window>` and `<svelte:document>`.
- FileDiff loads its blobs when the file is opened, not from an effect.
- `class:` directives become `class` arrays or objects.
- `App` loses pass-through wrappers. The casts that fill `ctx` before the host exists stay: removing them ripples through `Ctx` typing for no runtime gain.
- Constants used only in their own file are no longer exported; stale `svelte-ignore` comments are removed.

## Non-goals
- No behaviour, copy, layout or motion change. `DESIGN.md` is unchanged because no component, pattern or token changes.
- `actions.ts` `route()` stays a table-like switch; `Map.svelte` is not split; `model.ts` is not restructured.
- `json/keypath.ts` keeps its own `isObj`, which accepts arrays on purpose.

## Constraints
- `actions.ts` is on the never-small list: every existing test in `tests/actions.test.ts` passes unchanged.
- Duplicate keys throw in Svelte, so a list is keyed only when its key is unique by construction. Static constant lists stay unkeyed.
- Gates after every task: `npm run check` (0/0), `npx vitest run`, `npx vite build`.

## Approaches
- **Helpers**: one `util.ts` module (chosen) vs leaving local copies (each file stays standalone, but nine copies drift). Names avoid the existing `baseName` in `scan/projects.ts`, which has a different fallback.
- **Reset-on-change state**: writable `$derived.by(() => (void dep, initial))` (chosen; Inspector already uses it) vs `$effect` (an extra render and a state write in an effect).
- **FileDiff**: load in the toggle handler and once at init when `open` (chosen) vs `{#await}` on a derived promise (refetches on every reopen).

## Left to the builder
Exact helper names, and which each blocks qualify as dynamic.
