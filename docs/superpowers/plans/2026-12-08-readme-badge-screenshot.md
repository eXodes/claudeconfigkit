# README screenshot, bundle badge and publishing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transparent README screenshot, a bundle badge updated by each release, and publishing without the GitHub CLI.

**Architecture:** The release workflow writes a shields endpoint file to a single-commit `badges` branch. The publish skill reads the public GitHub API with `curl` and falls back to building the highest tag.

**Tech Stack:** GitHub Actions, shields.io endpoint badge, headless Chrome (CDP), vitest.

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
- First release run, `badges` branch absent (any fork): the workflow creates it.
- Shadow of the screenshot clipped or on an opaque corner: check on a dark background.

---

### Task 1: Bundle badge

**Files:** Modify `README.md:5`, `.github/workflows/release.yml`, `tests/design.test.ts`

- [ ] **Step 1: Failing test** after the screenshot test in `tests/design.test.ts`:

```ts
test("the README bundle badge reads the size the release publishes", () => {
  expect(readFileSync("README.md", "utf8")).toContain(
    "https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FeXodes%2Fclaudeconfigkit%2Fbadges%2Fbadge.json",
  );
});
```

- [ ] **Step 2:** `npx vitest run tests/design.test.ts` fails on that test.
- [ ] **Step 3:** README line 5 becomes `![Bundle size](<the URL above>)`.
- [ ] **Step 4:** Append to `release.yml`:

```yaml
      - name: Publish bundle size badge
        if: ${{ steps.release.outputs.release_created }}
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          mkdir badge
          node -e 'const b=require("fs").readFileSync("dist/index.html"),k=n=>Math.round(n/1000)+" kB";console.log(JSON.stringify({schemaVersion:1,label:"bundle",message:`${k(b.length)} (${k(require("zlib").gzipSync(b).length)} gzip)`,color:"blue"}))' > badge/badge.json
          cd badge
          git init -q
          git add badge.json
          git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -qm 'chore: bundle size'
          git push -qf "https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}" HEAD:badges
```

- [ ] **Step 5:** Run the `node -e` line against the downloaded v0.2.0 asset (path argument swapped). Expected message: `338 kB (110 kB gzip)`.
- [ ] **Step 6:** Test passes. Gates. Commit `docs: update the bundle badge on each release`.
- [ ] **Step 7:** After the user confirms the push, seed `badges` from a scratchpad repo with that `badge.json`. `curl` the badge URL: title is `bundle: 338 kB (110 kB gzip)`.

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
