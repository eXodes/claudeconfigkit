# Publish from the release commit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Live publish works on a fork with no GitHub Release and no tags, by building the latest release commit on `origin/main`.

**Architecture:** One file, `.claude/skills/publish-artifact/SKILL.md`. The `404` branch of step 2 resolves `REF` (SHA), the date and `TAG` from the release-please commit instead of from tags. The build-from-source fallback archives `REF`.

**Tech Stack:** Markdown skill, git, curl.

**Spec:** `docs/superpowers/specs/2026-12-12-publish-fork-release-commit-design.md`

## Global Constraints

- Gates before the commit: `npm run check`, `npx vitest run`, `npx vite build`. Nothing in `src` changes.
- Conventional Commits. No spec or plan references in the skill text.

## Task 1: Resolve the reference from the release commit

**Files:**
- Modify: `.claude/skills/publish-artifact/SKILL.md` (table row, step 2, Never list)

- [ ] **Step 1: Prove the lookup on a fork-like clone (the failing check today)**

```sh
S=/private/tmp/claude-501/s/017658900356/scratchpad
rm -rf $S/fork && git clone -q --no-tags --single-branch -b main /Users/exodes/Projects/claudeconfigkit $S/fork
cd $S/fork && git tag --list 'v*'   # empty: today's skill stops here
git fetch --quiet origin main
git log -1 --format='%H %cI %s' --grep='^chore(main): release ' origin/main
```
Expected: no tags, then one line ending `chore(main): release 0.4.0 (#30)`.

- [ ] **Step 2: Edit `SKILL.md`**
  - Table, live row: "the latest release of your `origin` repo, else its latest release commit on `main`".
  - Step 2 `404` branch: replace the tag lookup with the fetch plus `git log` command above. `REF` is the SHA, the date is `%cI`, `TAG` is `v` plus the version in the subject. No match: stop and say so.
  - Step 2 `200` branch: note `REF` is `TAG`.
  - Build fallback: `git archive -o dist/release/src.tar <REF>`; keep `git fetch --tags --quiet origin` for the `200` branch and fetch `main` for the `404` branch.
  - Never: "Publish live from anything but a release tag or release commit."

- [ ] **Step 3: Verify the build path from the fork clone**

```sh
cd $S/fork && mkdir -p dist/release && git archive -o dist/release/src.tar <SHA>
cd dist/release && tar -xf src.tar && npm ci && npx vite build && ls dist/index.html
```
Also check in this repo: `git rev-parse v0.4.0^{commit}` equals the SHA from step 1.

- [ ] **Step 4: Gates, then commit**

Run the three gates. Commit: `fix(skills): publish live from the release commit when a fork has no release or tags`.
