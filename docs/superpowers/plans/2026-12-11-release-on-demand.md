# Release PR on demand Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open the release PR only on a manual dispatch of a new Release PR workflow, keeping tag and release automatic on merge.

**Architecture:** Two workflows, one purpose each. `release.yml` (push) runs release-please with the PR step skipped and builds and uploads on release. `release-pr.yml` (dispatch) runs it with the release step skipped, then the badge job.

**Tech Stack:** GitHub Actions, `googleapis/release-please-action@v4`, actionlint.

**Spec:** `docs/superpowers/specs/2026-12-11-release-on-demand-design.md`

## Global Constraints

- Gates before the commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Conventional Commits; no spec or plan references in the workflow file.
- Move the `badge` job and its explanatory comment unchanged, apart from where it lives.
- Both workflows keep `permissions: contents: write, issues: write, pull-requests: write`, the same `config-file`/`manifest-file` inputs, and `actions/checkout@v7`, `actions/setup-node@v7` pins.

## Review Focus

- A push to `main` that is not a release PR merge must not open or update a release PR.
- Merging the release PR on push must still create the release and upload `dist/index.html`.
- A dispatch must not tag or release anything.
- `release.yml` has no badge job and no PR-opening path.
- The workflow still lints clean.

---

### Task 1: Split the release workflow

**Files:**
- Modify: `.github/workflows/release.yml`
- Create: `.github/workflows/release-pr.yml`
- Modify: `CLAUDE.md:9`

**Interfaces:**
- Produces: `release-pr.yml` with `workflow_dispatch`; `gh workflow run release-pr.yml` opens or refreshes the release PR.

No unit test fits a workflow file; the check is actionlint plus the gates.

- [ ] **Step 1: Create `.github/workflows/release-pr.yml`**
  - `name: Release PR`, `on: workflow_dispatch:`, same `permissions`.
  - Job `release-please`: only the `googleapis/release-please-action@v4` step, with the existing `config-file` and `manifest-file` plus `skip-github-release: true`.
  - Job `badge`: copied unchanged from `release.yml` (comment, `needs: release-please`, steps).

- [ ] **Step 2: Trim `.github/workflows/release.yml`**
  - Delete the `badge` job and its comment.
  - Add `skip-github-pull-request: true` to the release-please step. Everything else stays.

- [ ] **Step 3: Edit `CLAUDE.md:9`**
  State that the release PR is opened by running the Release PR workflow manually (`gh workflow run release-pr.yml`), and that merging it still triggers `release.yml`, which tags `vX.Y.Z` and attaches `dist/index.html`.

- [ ] **Step 4: Lint both workflows**

Run: `actionlint .github/workflows/release.yml .github/workflows/release-pr.yml`
Expected: no output, exit 0.

- [ ] **Step 5: Run the gates**

Run: `npm ci && npm run check && npx vitest run && npx vite build`
Expected: check 0 errors and 0 warnings, all tests pass, build writes `dist/index.html`.

- [ ] **Step 6: Commit**

```bash
git add .github/workflows/release.yml .github/workflows/release-pr.yml CLAUDE.md
git commit -m "ci(release): open the release PR from a separate dispatch workflow"
```
