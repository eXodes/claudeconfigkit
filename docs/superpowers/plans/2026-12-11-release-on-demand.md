# Release PR on demand Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open the release PR only on a manual dispatch of the Release workflow, keeping tag and release automatic on merge.

**Architecture:** One workflow, two triggers. `release-please-action` skips the PR step on push and skips the release step on dispatch. The badge job runs only on dispatch.

**Tech Stack:** GitHub Actions, `googleapis/release-please-action@v4`, actionlint.

**Spec:** `docs/superpowers/specs/2026-12-11-release-on-demand-design.md`

## Global Constraints

- Gates before the commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Conventional Commits; no spec or plan references in the workflow file.
- Keep the existing explanatory comment on the `badge` job.

## Review Focus

- A push to `main` that is not a release PR merge must not open or update a release PR.
- Merging the release PR on push must still create the release and upload `dist/index.html`.
- A dispatch must not tag or release anything.
- The badge job must not run on push, where no PR was opened.
- The workflow still lints clean.

---

### Task 1: Dispatch-only release PR

**Files:**
- Modify: `.github/workflows/release.yml`
- Modify: `CLAUDE.md:9`

**Interfaces:**
- Produces: `workflow_dispatch` trigger on `release.yml`; `gh workflow run release.yml` opens or refreshes the release PR.

No unit test fits a workflow file; the check is actionlint plus the gates.

- [ ] **Step 1: Edit `.github/workflows/release.yml`**
  - Under `on:`, add `workflow_dispatch:` after the `push` entry.
  - On the `googleapis/release-please-action@v4` step, add to `with:`
    `skip-github-pull-request: ${{ github.event_name == 'push' }}` and
    `skip-github-release: ${{ github.event_name == 'workflow_dispatch' }}`.
  - On the `badge` job, add `if: github.event_name == 'workflow_dispatch'` (after `needs:`).

- [ ] **Step 2: Edit `CLAUDE.md:9`**
  State that the release PR is opened by running the Release workflow manually (`gh workflow run release.yml`), and that merging it still tags `vX.Y.Z` and attaches `dist/index.html`.

- [ ] **Step 3: Lint the workflow**

Run: `actionlint .github/workflows/release.yml`
Expected: no output, exit 0.

- [ ] **Step 4: Run the gates**

Run: `npm ci && npm run check && npx vitest run && npx vite build`
Expected: check 0 errors and 0 warnings, all tests pass, build writes `dist/index.html`.

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/release.yml CLAUDE.md
git commit -m "ci(release): open the release PR only on manual dispatch"
```
