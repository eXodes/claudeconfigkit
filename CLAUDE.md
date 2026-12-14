# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

ClaudeConfigKit: a Svelte 5 + TypeScript app that ships as a single self-contained `dist/index.html`, published as a Claude artifact and installed as a macOS desktop app ("Install as app", `desktop` + `sample` capabilities). It reads, edits, checks and versions real Claude Code / Claude Desktop config files on the user's machine. README.md has the full read/write path table.

CI (`.github/workflows/ci.yml`) runs the gates. Releases are versioned by release-please (Conventional Commits; the repo must allow Actions to create pull requests). The "release" PR opens only when asked: run `gh workflow run release-pr.yml` (`.github/workflows/release-pr.yml`, re-run to refresh it after more merges). Merging it runs `.github/workflows/release.yml`, which tags `vX.Y.Z` and attaches `dist/index.html` to the GitHub Release.

Publishing goes through the `publish-artifact` skill (`/publish-artifact [preview] [id or link]`, live by default), so no artifact ids live in the repo. The maintainer's scheduled tasks publish a preview for PRs into `main` (titled "Preview ClaudeConfigKit", built with `VITE_APP_NAME="Preview ClaudeConfigKit"`) and publish live on a published release. A new artifact needs the `desktop` and `sample` capabilities declared; the skill does it.

## Commands

```sh
npm ci
npm run check                         # svelte-check; must be 0 errors and 0 warnings
npx vitest run                        # all unit tests (tests/**/*.test.ts)
npx vitest run tests/write.test.ts    # one file
npx vitest run -t "conflict"          # tests matching a name
npx vite build                        # dist/index.html (single file via vite-plugin-singlefile)
npx playwright test                   # end-to-end tests (tests/e2e/**/*.e2e.ts) in Chromium against the mock page
npx playwright test tests/e2e/home.e2e.ts  # one file
npx playwright test --ui              # watch and step through tests in the Playwright UI
npm run gen:schema                    # regen src/lib/schema/settings-meta.json from schema/claude-code-settings.schema.json
```

`tests/build.test.ts` runs a real `vite build` and asserts the output is one inlined HTML file with the `full-access` manifest from `index.html` and no remote scripts, styles or images.

## Architecture

- **Runtime bridge.** The global `claude.use("desktop" | "sample")` (`src/lib/platform/claude.ts`, types in `desktop.d.ts`) gives fs/shell/childProcess and LLM sampling. It resolves only inside the installed app; elsewhere the app shows Landing/no-access.
- **Host abstraction.** All I/O goes through the `Host` interface (`src/lib/platform/host.ts`). `desktop-host.ts` wraps the desktop API; tests use `tests/support/memory-host.ts` (in-memory fs, symlinks, canned exec results) and `fake-desktop.ts`. Never call the desktop API directly from lib code.
- **Data flow.** `scan/tracked.ts` lists tracked files per layer (`desktop | global | project-shared | project-local | managed | plugin`) → `scan/model.ts` turns them into flat `Item[]` (ids encode layer, project, file, keyPath, kind) → `checks/` produce `Finding[]` → `views/` are pure view models over items for each page.
- **App state.** `src/lib/state.svelte.ts` (`App` class, Svelte 5 runes) owns phase, host, history store, items, findings and prefs, and drives scan/check/drift. Routing is hash-based (`router.svelte.ts`, pages in `src/pages`).
- **Writes.** Every write to user files goes through `src/lib/write.ts` (`writeJsonKey`, `writeText`): re-read, conflict-check the target value, patch only that key with format-preserving stringify (`json/keypath.ts`), temp file + rename, record a history entry. Removal goes to the Trash (`host.trash`). `~/.claude.json` and `.mcp.json` MCP changes go through the `claude mcp` CLI in `actions.ts` (binary found by `platform/claude-bin.ts`). Keyed files (`Tracked.keyPaths`) are read-only as whole text.
- **History.** `history/store.ts` keeps an append-only `log.jsonl`, content-addressed blobs and a `state.json` under `~/Library/Application Support/ClaudeConfigKit`. `drift.ts` records outside edits; `restore.ts` plans undo/restore.
- **Ask Claude.** `claude/tools.ts` exposes tools to the `sample` model and returns proposals applied as diffs the user approves. `claude/redact.ts` replaces secrets with a placeholder before anything reaches Claude and stops a proposal from setting or revealing one.
- **Checks.** Each check is a `Check` in `src/lib/checks/`, registered in the `CHECKS` array in `checks/index.ts`. A throwing check contributes nothing.

## Development workflow (superpowers)

Mandatory for every change. Invoke each skill with the `Skill` tool before any other action, including clarifying questions or reading code. Announce "Using <skill> to <purpose>". User instructions beat skills; skip a step only when the user says so.

### Pipeline

| Step | Skill | Output |
|---|---|---|
| 1. Design | `superpowers:brainstorming` | design approved by the user |
| 2. Spec | brainstorming's written design: short for a small change, full for a project | `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`, committed |
| 3. Plan | `superpowers:writing-plans` | `docs/superpowers/plans/YYYY-MM-DD-<feature>.md` |
| 4. Isolate | `superpowers:using-git-worktrees` | worktree on a `feat/` or `fix/` branch; native `EnterWorktree` first, else `.worktrees/` |
| 5. Execute | Ask with `AskUserQuestion` after every plan, no default: `superpowers:subagent-driven-development` or `superpowers:executing-plans` (inline) | commits per task, ledger in `.superpowers/sdd/` |
| 6. Every task | `superpowers:test-driven-development` | failing test first, in `tests/**/*.test.ts` |
| 7. Review | `superpowers:requesting-code-review`, then `superpowers:receiving-code-review` on feedback | findings fixed, or pushed back with evidence |
| 8. Prove | `superpowers:verification-before-completion` | fresh gate output shown |
| 9. Finish | `superpowers:finishing-a-development-branch` | push and PR into `main` |

Bugs, failing tests, unexpected behavior: `superpowers:systematic-debugging` first (root cause before any fix), then TDD with a regression test. Two or more independent problems: `superpowers:dispatching-parallel-agents`.

### Sizing

- **Small change**: one concern, at most 2 files, no new behavior. Brainstorming still runs and writes a short spec (a line or two per point, with its Approaches part, no builder check). The plan is still written, links that spec in its `Spec:` header, and may be a single task. Both files are committed.
- **Project**: anything else. Full spec (builder check first), full plan.
- **Never small**: anything touching `src/lib/write.ts`, `src/lib/actions.ts`, `src/lib/history/`, `src/lib/claude/redact.ts`, `src/lib/claude/tools.ts`, `src/lib/platform/host.ts` or the `index.html` manifest. These always get a spec.
- If the work grows mid-task, stop, say so, and step up a size.

### Gates

Run before claiming done, before every commit that ends a task, and before the PR. All must pass; show the output.

```sh
npm run check      # 0 errors, 0 warnings
npx vitest run
npx vite build
npx playwright test
```

### Hard rules

- Never implement on `main` without explicit consent.
- Write user files only through the safe-write path; delete only via Trash.
- Nothing new reaches Claude without redaction.
- No remote scripts or assets, and no `{@html}` with config values or Claude output.
- UI work: read `DESIGN.md` first (how it looks) and `docs/ui-behaviour.md` (what it does). Adding or changing a component, interaction pattern or token updates `DESIGN.md` in the same branch (tokens change together with `src/app.css`), and a change to what a view orders, links or does updates `docs/ui-behaviour.md`; name both in the plan's files.
- Every user interaction that changes the view (open, close, expand, filter, navigate) animates with the `DESIGN.md` motion steps, never a literal duration, and instant under reduced motion. The acted-on element keeps its place in the view. A change that jumps is not done.
- UI work is not done until it is looked at with mock data in both light and dark: `npx vite`, open `/tests/mock/` (the app over an in-memory home folder; extend `tests/mock/main.ts` with the cases you changed), emulate both color schemes, check at the 900px minimum window width too, and extend `tests/e2e` for the flow it changes.
- Conventional Commits (release-please reads them). PR body follows `.github/pull_request_template.md`.
- Plan task numbers and spec section refs stay in `docs/superpowers/`; never in code, tests or comments.
- Never pick the executor yourself; the user chooses per plan.
- Name the model explicitly on every subagent dispatch (see "Model Selection" in `superpowers:subagent-driven-development`).
- Never merge the PR; the user merges.
