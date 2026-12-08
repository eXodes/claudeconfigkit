# README screenshot, bundle badge and publishing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transparent README screenshot, a bundle badge updated by each release, and publishing without the GitHub CLI.

**Architecture:** The release workflow rewrites the static README badge and amends release-please's release commit. The publish skill reads the public GitHub API with `curl` and falls back to building the highest tag.

**Tech Stack:** GitHub Actions, shields.io static badge, headless Chrome (CDP), vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-readme-badge-screenshot-design.md`

## Global Constraints

- No new dependencies, no app code changes.
- Sizes are decimal kB (bytes / 1000, rounded), as Vite prints them.
- Gates: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Conventional Commits.

## Review Focus

- GitHub API answers 403 (rate limit, cloud proxy): publish stops, it does not fall back to a tag.
- `origin` is an SSH or proxy URL: owner and repo are still the last two path segments.
- Repo has neither a release nor a `v*` tag: publish stops and says so.
- Amending in a shallow checkout drops the parent commit: the release commit must keep its parent.
- Shadow of the screenshot clipped or on an opaque corner: check on a dark background.

---

### Task 1: Bundle badge

**Files:** Create `scripts/bundle-badge.mjs`, `tests/bundle-badge.test.ts`. Modify `README.md:5`, `.github/workflows/release.yml`

**Interfaces:** Produces `withBundleSize(readme: string, html: Buffer): string`. Run directly, the script applies it to `README.md` using `dist/index.html`.

- [ ] **Step 1: Failing test** in `tests/bundle-badge.test.ts`:

```ts
const line = "![Bundle size](https://img.shields.io/badge/bundle-1%20kB%20(1%20kB%20gzip)-blue)";
const html = Buffer.alloc(337_523, "a");
const gzip = Math.round(gzipSync(html).length / 1000);

test("writes the raw and gzip size into the badge", () => {
  expect(withBundleSize(`x\n${line}\ny`, html)).toBe(
    `x\n${line.replace("1%20kB%20(1%20kB", `338%20kB%20(${gzip}%20kB`)}\ny`,
  );
});

test("fails when the README has no bundle badge", () => {
  expect(() => withBundleSize("no badge", html)).toThrow();
});
```

- [ ] **Step 2:** `npx vitest run tests/bundle-badge.test.ts` fails, module missing.
- [ ] **Step 3:** Write the script. Add a `.d.mts` only if `npm run check` asks for one.
- [ ] **Step 4:** Test passes. Set README line 5 to `338%20kB%20(110%20kB%20gzip)`.
- [ ] **Step 5:** (Superseded in review: see `release.yml`, which builds `main` and finds the open release PR by label.) In `release.yml`, give job `release-please` the output `pr: ${{ steps.release.outputs.pr }}` and add:

```yaml
  badge:
    needs: release-please
    if: ${{ needs.release-please.outputs.pr }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          ref: ${{ fromJSON(needs.release-please.outputs.pr).headBranchName }}
          fetch-depth: 2
      - uses: actions/setup-node@v7
        with:
          node-version: 22
          cache: npm
      - name: Amend the release commit with the bundle size
        run: |
          npm ci
          npx vite build
          node scripts/bundle-badge.mjs
          git diff --quiet README.md && exit 0
          git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -q --amend --no-edit README.md
          git push -q --force-with-lease
```

- [ ] **Step 6:** Gates. Commit `ci: write the bundle size into the release commit`.

### Task 2: Publish without the GitHub CLI

**Files:** Modify `.claude/skills/publish-artifact/SKILL.md`, `README.md` (Install)

- [ ] **Step 1: Skill table:** live builds column reads `the latest release of your origin repo, else its highest v* tag`.
- [ ] **Step 2: Replace the live bullet** of step 2 (and the 403 sentence) with:
  - `REPO` is the last two path segments of `git remote get-url origin`, without `.git`.
  - `mkdir -p dist/release && curl -sS -o dist/release/release.json -w '%{http_code}' https://api.github.com/repos/<REPO>/releases/latest`
  - `200`: `TAG` is `tag_name`, date is `published_at`. `404`: no release, `git fetch --tags --quiet origin`, `TAG` from `git tag --list 'v*' --sort=-v:refname | head -n 1` (empty: stop and say so), date from `git log -1 --format=%cI <TAG>`. Any other code: stop and report it.
  - Keep the up-to-date check against that date.
  - Release: `curl -fsSL -o dist/release/index.html https://github.com/<REPO>/releases/download/<TAG>/index.html`. Output: `dist/release/index.html`.
  - No release: `git archive -o dist/release/src.tar <TAG>`, then `(cd dist/release && tar -xf src.tar && npm ci && npx vite build)`. Output: `dist/release/dist/index.html`.
- [ ] **Step 3: README Install:**
  - Requirements: `macOS (Windows is planned), the Claude desktop app and Claude Code. Building (a fork without releases, preview, development) also needs Node 22.`
  - "Live always publishes…" sentence: live publishes the latest release of your `origin` repo, or builds its highest `v*` tag if it has none.
  - "No skill available?" becomes "No clone or fork? Paste this into Claude Code:" with the prompt: ``Download https://github.com/eXodes/claudeconfigkit/releases/latest/download/index.html and publish it as an artifact titled "ClaudeConfigKit" in my account, updating my existing one if there is one. Then declare its `desktop` and `sample` capabilities.``
  - "Keep it updated": drop "Select both repositories…"; a fork gets new versions after you push the upstream tags to it.
- [ ] **Step 4:** Run the skill's shell commands for this repo. Expected: `200`, `v0.2.0`, a 337523 byte file. Publishing itself is not run.
- [ ] **Step 5:** Gates. Commit `fix(publish): publish releases without the GitHub CLI`.

### Task 3: Transparent screenshot

**Files:** Regenerate `docs/screenshot.png`

- [ ] **Step 1:** Run `npx vite` and headless Chrome with `--remote-debugging-port`; drive it from a scratchpad Node script (built-in `WebSocket`): `Emulation.setDeviceMetricsOverride` 1000x900 scale 2, `Emulation.setDefaultBackgroundColorOverride` alpha 0, set `html, body` background transparent, wait 1s, `Page.captureScreenshot` clipped to the `.preview` rect plus 24px.
- [ ] **Step 2:** `file docs/screenshot.png` reports `RGBA`. View it: corners transparent, shadow whole.
- [ ] **Step 3:** Gates. Commit `docs: transparent README screenshot`.
