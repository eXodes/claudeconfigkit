# Release Tag Format Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Release tags become `vX.Y.Z` and the 0.1.0 notes include the v1 commit.

**Architecture:** One config key in `release-please-config.json` drops the component from tags. The v1 squash commit has a non-conventional title, so its merged PR body gets a release-please commit override block. PR metadata only; commit `176e21c` is untouched.

**Tech Stack:** release-please-action v4, GitHub CLI.

**Spec:** Small change, no spec file. Short design approved in conversation 2026-12-06 (intent: tags match the `vX.Y.Z` wording in `CLAUDE.md`; v1 listed in 0.1.0 notes; skipped: tests, since config only; not touched: `.release-please-manifest.json` and `.github/workflows/release.yml`).

## Global Constraints

- Conventional Commits; commit message `fix: drop component from release tags`.
- Never push to `main`; PR into `main`; the user decides when to merge.
- Editing PR #1's body is approved by the user and must not touch any commit.

## Review Focus

- Config stays valid JSON, with the key inside the `"."` package object, not top level.
- Override block text uses `feat:` and the exact `BEGIN_COMMIT_OVERRIDE` / `END_COMMIT_OVERRIDE` markers, or release-please ignores it.
- Existing PR #1 body text is preserved; the block is appended.

---

### Task 1: Drop component from tags and add the v1 override

**Files:**
- Modify: `release-please-config.json` (the `"."` package object)

**Interfaces:**
- Produces: `include-component-in-tag: false` on the `"."` package. Next release tag is `v0.1.0`.

- [ ] **Step 1: Add the key.** In `release-please-config.json`, add `"include-component-in-tag": false` to the `"."` package object, next to `release-type` and `bump-minor-pre-major`.

- [ ] **Step 2: Validate JSON.**
  Run: `node -e "JSON.parse(require('fs').readFileSync('release-please-config.json','utf8'))" && git diff --stat`
  Expected: no error; one file changed, 1 insertion (plus a trailing comma change on the previous line).

- [ ] **Step 3: Run the gates.**
  Run: `npm run check && npx vitest run && npx vite build`
  Expected: 0 errors, 0 warnings, all tests pass, `dist/index.html` built.

- [ ] **Step 4: Commit and push.**
  ```bash
  git add release-please-config.json docs/superpowers/plans/2026-12-06-release-tag-format.md
  git commit -m "fix: drop component from release tags"
  git push -u origin fix/release-tag-format
  ```

- [ ] **Step 5: Open the PR into `main`** with `gh pr create`, body following `.github/pull_request_template.md`, noting config-only and the PR #1 body edit.

- [ ] **Step 6: Append the override to PR #1's body.** Read the current body with `gh pr view 1 --json body -q .body`, then `gh pr edit 1 --body` with that text plus a blank line and:
  ```
  BEGIN_COMMIT_OVERRIDE
  feat: ClaudeConfigKit v1: config viewer, editor and time machine
  END_COMMIT_OVERRIDE
  ```
  Verify: `gh pr view 1 --json body -q .body` ends with the block and the earlier text is intact.

- [ ] **Step 7: After the user merges the PR, verify.** Check the Release run succeeded, then `gh pr view 6 --json title,body -q '.title, .body'`.
  Expected: title `chore(main): release 0.1.0`; changelog lists the v1 feature plus #2 and #3.
