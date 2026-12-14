# End-to-end test suite

## Intent

Unit and component tests (Vitest + happy-dom) cover the libraries and single components. Nothing drives the whole app in a real browser the way a person uses it: boot, the six pages, the dialogs, the keyboard and the writes they cause. An E2E suite catches what the parts miss: wiring between pages, routing, view transitions, focus, real layout, and the files a flow actually changes.

## Goals

- Every existing user flow (inventory below) has at least one E2E test that drives it through the UI and checks its outcome.
- Outcomes are checked twice where a flow changes something: on screen, and in the in-memory home folder (file contents, Trash, `claude` commands run, history entries).
- Runs in CI on every PR as a fourth gate, and locally with one command.
- Each test starts from a fresh, known home folder, so tests are independent and can run in parallel.

## Non-goals

- No product behaviour changes. `src/` changes only if a control has no accessible name to select it by (then add the missing `aria-label` or label, and note it in `DESIGN.md` only if a pattern changes).
- No pixel or screenshot comparison.
- No test of the real desktop runtime, the real `claude` CLI or a real model. The installed app on macOS stays a manual check in the PR template.
- No browsers besides Chromium (Claude Desktop is Chromium).
- No replacement of existing `tests/ui` tests.

## Anti-goals

- Flaky tests: no fixed sleeps, no reliance on animation timing. Wait on roles, text and state.
- Selectors tied to CSS classes or DOM shape. Select by role, label and text, as a person would.
- A second copy of the mock world. The E2E suite and the manual `/tests/mock/` page share one setup.
- Slowing the existing gates: `npx vitest run` must not pick up E2E files.

## Constraints

- `CLAUDE.md` gates and hard rules. No remote assets in the build (`tests/build.test.ts` still guards it; Playwright is a dev dependency only).
- All I/O goes through `Host`; the suite uses `tests/support/memory-host.ts` and `fake-desktop.ts`, never the desktop API.
- `tsconfig.json` type-checks `tests/**/*.ts`, so E2E files must pass `npm run check`.
- `.gitignore` is an allowlist: `playwright.config.ts` is kept by `!/*.config.ts`; `test-results/` and `playwright-report/` are ignored by default.
- Node 22, CI on `ubuntu-latest`.

## Approaches

- **Playwright against the mock page (picked by Exo):** `@playwright/test` drives real Chromium against `tests/mock/` served by Vite. Real layout, dialogs, view transitions, keyboard, color schemes and widths. Cost: one dev dependency, a Chromium download, a fourth gate.
- Vitest browser mode: real Chromium inside Vitest, but `npx vitest run` would then need Chromium on every machine and a split config for happy-dom and browser projects.
- Whole app in happy-dom: no new dependency, but no real layout, dialogs or motion, so Map zoom, transitions and focus could not really be tested.

## Design

### Tooling

- Dev dependency `@playwright/test` (1.66 at time of writing). Script `"e2e": "playwright test"`.
- `playwright.config.ts` at the root: `testDir: "tests/e2e"`, `testMatch: "**/*.e2e.ts"`, one Chromium project, `fullyParallel: true`, `forbidOnly` and `retries: 0` locally / `1` in CI, `trace: "retain-on-failure"`. `webServer` runs `npx vite --port 5179 --strictPort` with `reuseExistingServer: !process.env.CI`; `baseURL` points at it.
- Add `playwright.config.ts` to `tsconfig.json` `include`.
- E2E files end in `.e2e.ts`, so Vitest's `tests/**/*.test.ts` never sees them.

### Mock scenarios

`tests/mock/main.ts` stays the single setup. It reads URL query parameters so one page serves every starting state. With no parameters it behaves exactly as today (manual use is unchanged).

| Parameter | Values | Effect |
|---|---|---|
| `install` | `available`, `installed`, `unavailable` | `claude.use("desktop")` returns a desktop with no `fs` and that install state, so Landing shows. `installed` also offers `install.open`. |
| `access` | `granted` (default), `prompt`, `denied`, `unavailable` | `permissions.state` result. `grantAccess` flips it to `granted` so the retry flow can finish. |
| `home` | `fresh` | No `prefs.json`, so boot goes to Onboarding. |
| `fail` | `boot`, `window` | `boot`: boot throws a non-permission error, so the error page shows. `window`: setting the window style fails once, so the app shows that feature as unavailable. |
| `sample` | `none` | `claude.use("sample")` returns null, so Ask shows unavailable. |
| `delay` | ms, default `2000` | Delay for `claude plugin` and `claude mcp` commands. Tests pass `0`, or a small value when they check the running state. |

The page also exposes `window.mockHost` beside `window.mockApp`, and `window.mockDesktop` calls (install requests, permission requests), for assertions. `fakeDesktop` gains `install.request`, `install.open` and records them and `permissions.request`.

The history seeding and exec override at the end of `main.ts` run only in the default scenario (no parameters other than `delay` and `sample`); other scenarios start clean. When setup is done the page sets `window.mockReady = true`, and tests wait on it, not on the sidebar, since seeding writes files and pins `Date.now` after the sidebar shows. (Builder-check finding; my call.)

The fixture data gains a project-scoped `enabledPlugins` id that is not in `installed_plugins.json`, so Install is offered somewhere. This also shows on the manual mock page. (My call.)

The fake `sample` honours its abort signal so Stop can be tested.

### Fake `claude` CLI (Exo's call)

The mock's `claude plugin` and `claude mcp` commands change the in-memory files the way the real CLI does, so flows round-trip (disable then enable, add then see it, remove then gone). It lives in `tests/support/fake-cli.ts`, is unit-tested in `tests/support/fake-cli.test.ts`, and the mock wires it into `host.exec` (after the probe and the `delay`). It parses the command strings `actions.ts` builds and nothing else:

| Command | Effect |
|---|---|
| `plugin enable\|disable --scope S -- ID` | `enabledPlugins[ID] = true\|false` in the scope's settings file |
| `plugin install --scope S -- ID` | adds `ID` to `installed_plugins.json` and sets `enabledPlugins[ID] = true` |
| `plugin uninstall --scope S -y -- ID` | removes `ID` from `installed_plugins.json` and from `enabledPlugins` |
| `mcp add-json --scope S -- NAME JSON` | adds the server to the scope's MCP file |
| `mcp remove --scope S -- NAME` | removes it; exit 1 with a message if it is not there |

Scope files: `user` is `~/.claude/settings.json` for plugins and `~/.claude.json` `mcpServers` for MCP; `project` is `<cwd>/.claude/settings.json` and `<cwd>/.mcp.json`; `local` is `<cwd>/.claude/settings.local.json` and `~/.claude.json` `projects[<cwd>].mcpServers`. Any other command keeps today's behaviour (exit 0, no change). Writes keep 2-space JSON with a trailing newline. The fake can drift from the real CLI; that risk is accepted, and the CLI's real behaviour stays a manual check.

### Bugs the suite finds

A test that exposes a real defect is kept, marked `test.fixme` with a one-line reason, and listed in the PR's Notes. The fix comes in its own follow-up PR through the normal pipeline, so this PR stays test-only. (Default I proposed; Exo did not object.)

### Test helpers

`tests/e2e/fixtures.ts` extends Playwright's `test` with:

- `open(params?, hash?)`: go to `/tests/mock/?…#…` and wait for the scenario's settled state (the sidebar for ready, else the page heading).
- `file(path)`, `trashed()`, `execs()`, `history()`: read the in-memory host and history store through `page.evaluate`.
- A per-test listener that fails the test on any `console.error` or uncaught page error, except where a test opts in to one.

Paths in tests come from constants exported by `tests/fixtures/home.ts` (`H`, `APP`, and `EMPTY`, `PLUGIN`, `KIT`, `SYNCED` moved there from `tests/mock/main.ts`) so they match the mock.

### Flow inventory and spec files

Each line is a flow with its checked outcome. One spec file per area.

**`boot.e2e.ts`**
- Not installed: Landing shows the install button; clicking it calls `install.request`. `installed` with `open` shows Open app.
- Loading reaches ready: sidebar and Home show.
- No access (`prompt`): "Allow full access" requests it; the app then boots to ready. `denied` shows Open permissions; `unavailable` shows the waiting text. Try again reboots.
- Boot error: error page with the message; Try again with the fault cleared reaches ready.
- Onboarding (`home=fresh`): choose suggested projects and continue writes `prefs.json` with them; Skip reaches ready with no projects saved.

**`shell.e2e.ts`**
- Sidebar links go to each of the six pages; the hash and page heading follow. A deep link (`#/effective`) opens that page; browser Back returns.
- Quick Open: Cmd or Ctrl+K opens it, typing filters, arrow keys move, Enter opens the item on Home with it selected; Escape closes and focus returns.
- An unavailable feature (`fail=window`) shows its callout.
- Without Claude (`sample=none`), Ask shows "Claude is not available here" and no compose box.

**`home.e2e.ts`**
- Tree: expand a section, select a row; the Inspector shows its name, layers and value; every copy is highlighted. The URL carries the item.
- Findings overview: a finding row opens its item.
- Edit a setting in the form, view the diff, save: the file has the new value, the rest of the file is unchanged, and a history entry exists. Switch to JSON and back.
- Edit a Markdown file (`CLAUDE.md`) and save.
- Conflict: change the file in the host after opening the editor, save, see the conflict; Reload shows the outside text; Keep editing keeps the draft.
- Invalid JSON is refused with a message and nothing is written.
- Actions on a project MCP server, plugin and skill: disable then enable (running state shows the progressive verb, then the result notice); the expected `claude` command ran or the settings file changed. "Apply to the whole project" writes `.claude/settings.json`.
- Add an MCP server through the form; remove a CLI server (`claude mcp remove`); remove a skill or agent file (goes to the Trash); install a missing plugin.
- QuickChange from the overview: ask, get proposals, apply one; the file changes with source `claude`.

**`map.e2e.ts`**
- Opens with nodes for the chosen project; project select changes nodes and resets zoom to 100%.
- Kind filter keeps one column; search dims non-matches and shows "No match"; Conflicts only; Show disabled hides off entries.
- Zoom: `−`, `+`, percentage reset, Fit; keys `+`, `-`, `0`; Ctrl+wheel. Limits disable the buttons.
- Hover highlights linked nodes; click pins and the detail line names it; Escape clears.
- Selecting a plugin opens it into its members; another selection closes it. "Open on Home" goes to the item.

**`effective.e2e.ts`**
- Rows per key for the chosen project; project select changes them.
- Expand a row: the panel shows lines owned by layers, beaten values struck. Collapse.
- A cell value link opens the item on Home.

**`timeline.e2e.ts`**
- Seeded entries show newest first, with their source labels ("Claude", "Edited in app", "Changed outside the app", "First snapshot"). The entry for a file no longer tracked says so in its Restore dialog.
- Expand an entry to its diff.
- Restore a file to an entry: the dialog lists the change; Restore writes it and a new entry appears. Undo an entry. A plan with nothing to change offers Close.
- Show more pages in older entries (the test appends entries through `mockApp.store`).

**`ask.e2e.ts`**
- Send a prompt: streamed text, tool lines (one failed), proposal cards, and the refused-file callout.
- Apply one proposal: file changed with source `claude`. Discard one. Select all, Apply selected, Discard rest.
- A later turn answers in text. New conversation clears. Stop aborts a running turn.

**`preferences.e2e.ts`**
- Tabs by click and by arrow, Home and End keys; the hash follows.
- Projects: track and untrack a suggestion, add a folder by path, rename, clear Show to hide, reorder, toggle Claude Desktop; `prefs.json` and the tree follow.
- App: change a pref, the unsaved dot shows, Save writes `prefs.json`, Revert restores.
- Claude settings: edit and save a setting (file written); save an agent's model.

**`look.e2e.ts`**
- Every page in light and dark, at 900px and 1280px wide: renders its heading, no console errors, no page-level horizontal scroll, and `prefers-reduced-motion` navigation is instant.

### Red first

These tests cover behaviour that already exists, so most pass on first run. For each test, the builder confirms it can fail: break the asserted outcome (wrong expected value, or a local mutation of the flow) and watch it fail for the right reason before keeping it. The mock-scenario code is new behaviour and goes test-first in the usual way, through the E2E tests that need it.

### CI and docs

- `ci.yml`: after the existing gates, `npx playwright install --with-deps chromium` and `npx playwright test`. Upload `playwright-report/` as an artifact on failure.
- `CLAUDE.md`: add `npx playwright test` to Commands and Gates, and a line that UI work extends `tests/e2e` for the flow it changes.
- `.github/pull_request_template.md`: add `npx playwright test` to Testing.
- `README.md`: one line under development commands if it lists them.

## Left to the builder

- Exact selectors and how specs group tests, within the rules above.
- How `fail=boot` injects the fault, and how the fault clears for Try again.
- Whether helpers live in one `fixtures.ts` or a few small files.
- The port number.
