# Release Paths Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `release.yml` runs only when a release PR merges.

**Architecture:** A `paths` filter on the push trigger. Steps unchanged.

**Tech Stack:** GitHub Actions, release-please.

**Spec:** `docs/superpowers/specs/2026-12-14-release-paths-filter-design.md`

## Global Constraints

- Change the trigger block only.

## Review Focus

None. No unit test can exercise a workflow trigger.

---

### Task 1: Filter the trigger

**Files:**
- Modify: `.github/workflows/release.yml`

- [ ] **Step 1:** Add `paths: [.release-please-manifest.json]` under `on.push`, after `branches: [main]`.
- [ ] **Step 2:** Run `npm run check`, `npx vitest run`, `npx vite build`. Expected: all pass, 0 errors, 0 warnings.
- [ ] **Step 3:** Commit as `ci(release): run only when a release PR merges`.
