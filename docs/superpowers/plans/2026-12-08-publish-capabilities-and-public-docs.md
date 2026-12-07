# Publish Capabilities and Public Docs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A newly published artifact installs and works, forks can publish the original project's latest release, and the public docs read clearly.

**Architecture:** Documentation and skill text only. The publish skill resolves live releases from a source repo and declares capabilities after publishing.

**Tech Stack:** Markdown, `gh` REST, git, claude-artifacts tools (`read_declaration`, `declare_capabilities`).

**Spec:** `docs/superpowers/specs/2026-12-08-publish-capabilities-and-public-docs-design.md`

## Global Constraints

- No change to app code, `index.html`, workflows or release-please config.
- No change to CLAUDE.md's superpowers pipeline, sizing, gates or hard rules.
- No public artifact link and no artifact ids in the repo.
- Live publishes a release tag only. The skill never drops a declared capability or changes sharing.
- Capabilities are exactly `desktop` and `sample`.
- No unit tests: no runtime code changes. Each task proves itself with commands.

## Review Focus

- Artifact already declares another capability: it survives the declare step.
- Shared or public artifact: `declare_capabilities` gets `shared_live`.
- Publish succeeds, declare fails: the report says published but not declared.
- Cloud run without the original repo attached: stops with the 403, publishes nothing.
- Fork with no tags and Actions off: live still builds the original's latest tag.

---

### Task 1: Publish skill

**Files:**
- Modify: `.claude/skills/publish-artifact/SKILL.md`

- [ ] **Step 1: Cloud-task paragraph.** Replace "Cloud tasks start from a GitHub event (pull request into `main` for preview, a published release for live)." with "Cloud tasks start from a GitHub event (a pull request into `main` for preview, a published release for live) or, for a fork's live publish, on a schedule."

- [ ] **Step 2: Live source.** In step 1, replace the `live:` bullet (through the end of its tag instructions) with:

````markdown
   - live: a release tag `vX.Y.Z` of the **source repo**, so a fork publishes the original project's releases. The source is the `upstream` remote if there is one, else the fork's origin repo, else `origin` itself:
     ```sh
     slug() { git remote get-url "$1" | sed -E 's#.*github.com[:/]##; s#\.git$##'; }
     if git remote get-url upstream >/dev/null 2>&1; then SRC=$(slug upstream)
     else SRC=$(gh api "repos/$(slug origin)" --jq '.source.full_name // .full_name'); fi
     ```
     Take `TAG` from a release event. Any other event or a manual run: `TAG=$(gh api "repos/$SRC/releases/latest" --jq .tag_name)`. Then:
     ```sh
     git fetch "https://github.com/$SRC" tag "$TAG" &&
     git fetch "https://github.com/$SRC" main &&
     git merge-base --is-ancestor "$TAG" FETCH_HEAD &&
     git checkout --detach "$TAG"
     ```
     Any failure: stop and report it. A 403 saying access `is not enabled for this session` means the cloud task must also select the `$SRC` repository.
````

Keep the "No release exists yet" bullet.

- [ ] **Step 3: CI wait.** In step 2, set `REPO` to the repo that owns the commit: `$SRC` for live, `origin`'s for preview. Shell variables may not survive between calls, so say to set `SRC` again.

- [ ] **Step 4: Declare step.** Insert after the "Conflict?" step, and renumber "Report" to 8:

````markdown
7. **Declare capabilities.** The app needs `desktop` and `sample`; publishing a file does not declare them. `read_declaration` with the slug. Both declared: skip. Otherwise `declare_capabilities` with the existing declaration plus the missing ones as `{}`, `base_version` from `read_declaration`, and `shared_live` when it is not `owner`. Conflict: read again and retry once. If it still fails, report that the artifact was published but the capabilities were not declared.
````

- [ ] **Step 5: Report and Never.** Report also states whether capabilities were added or already present; for a new artifact add "open it, choose Install as app, allow full access". In "Never": the live line becomes "Publish live from anything but a release tag on the source repo's `main`." Add "Remove a declared capability, or add any other than `desktop` and `sample`."

Also in the "Find the target artifact" step: a live run without a release event (manual or scheduled) skips the publish (not the declare step) when the target changed after the release's `published_at`; call `list_artifacts` for that time even when an id or link was given.

Read that `published_at` from `releases/tags/$TAG`, not `releases/latest`.

Put `test -z "$(git status --porcelain)" &&` first in the live fetch/checkout chain; on failure ask the user to commit or stash.

- [ ] **Step 6: Verify.**

Run:
```sh
slug() { git remote get-url "$1" | sed -E 's#.*github.com[:/]##; s#\.git$##'; }
SRC=$(gh api "repos/$(slug origin)" --jq '.source.full_name // .full_name'); echo $SRC
TAG=$(gh api "repos/$SRC/releases/latest" --jq .tag_name); echo $TAG
git fetch "https://github.com/$SRC" tag "$TAG" && git fetch "https://github.com/$SRC" main && git merge-base --is-ancestor "$TAG" FETCH_HEAD && echo ok
gh api "repos/$SRC/commits/$(git rev-parse "$TAG^{commit}")/check-runs?check_name=gates" --jq '.check_runs[0].conclusion'
```
Expected: `eXodes/claudeconfigkit`, the latest `vX.Y.Z`, `ok`, `success`. If the last prints nothing, release commits get no `gates` run and live would time out: stop and tell the user.

- [ ] **Step 7: Commit** `fix(publish): declare capabilities and publish source releases from forks`

### Task 2: README and CLAUDE.md

**Files:**
- Modify: `README.md`, `CLAUDE.md`

- [ ] **Step 1: README Install.** Replace "Install" and "Publish your own clone" with:

````markdown
## Install

ClaudeConfigKit ships as one file that you publish as a Claude artifact in your own account.

You need macOS (Windows is planned), the Claude desktop app, Claude Code, Node 22 and a signed-in [GitHub CLI](https://cli.github.com).

1. Clone or fork this repo, then run `npm ci`.
2. In Claude Code, from the repo, run:

   ```text
   /publish-artifact live
   ```

3. Open the link it prints, choose **Install as app**, and allow full access. ClaudeConfigKit needs it to read and write your config files.

Live always publishes the original project's latest release, not your local changes. To try your own changes, use `/publish-artifact preview`, which publishes a separate "Preview ClaudeConfigKit" artifact.

To target a specific artifact, pass the id or link of an artifact you own: `/publish-artifact live https://claude.ai/artifact/<id>`.

No skill available? Paste this instead:

```text
Build ClaudeConfigKit with `npx vite build` and publish dist/index.html as an artifact titled "ClaudeConfigKit" in my account, updating my existing one if there is one. Then declare its `desktop` and `sample` capabilities.
```

### Keep it updated

Pull or sync your fork, then run `/publish-artifact live` again.

To automate it, create a Claude Code scheduled task that runs `/publish-artifact live` daily. Select both repositories in the task: your fork first, then the original. This ships new releases of a full-access app into your account without you reviewing them first.
````

- [ ] **Step 2: README order.** Then: What it reads and writes, Safety model, Known limitations, Development, Docs, License. Delete the "Publishing" section. Table and bullet contents stay byte-identical.

- [ ] **Step 3: CLAUDE.md.** Replace the paragraph starting "CI (`.github/workflows/ci.yml`) runs the gates." with:

```markdown
CI (`.github/workflows/ci.yml`) runs the gates. Releases are versioned by release-please (`.github/workflows/release.yml`, Conventional Commits; the repo must allow Actions to create pull requests): merging its "release" PR tags `vX.Y.Z` and attaches `dist/index.html` to the GitHub Release.

Publishing goes through the `publish-artifact` skill (`/publish-artifact preview|live [id or link]`), so no artifact ids live in the repo. Here, PRs into `main` publish a preview (titled "Preview ClaudeConfigKit", built with `VITE_APP_NAME="Preview ClaudeConfigKit"`) and a published release publishes live. A new artifact needs the `desktop` and `sample` capabilities declared; the skill does it. Design: `docs/superpowers/specs/2026-12-08-publish-capabilities-and-public-docs-design.md`, `2026-12-06-project-meta-and-releases-design.md` (releases, project names) and `2026-12-04-artifact-deploy-design.md` (original deploy).
```

- [ ] **Step 4: Verify.** `grep -n "^## " README.md` shows Features, Install, What it reads and writes, Safety model, Known limitations, Development, Docs, License. `git diff CLAUDE.md` touches only that paragraph. Run `npm run check` (0 errors, 0 warnings), `npx vitest run` (all pass), `npx vite build`.

- [ ] **Step 5: Commit** `docs: clearer install and release info for the public repo`

### Task 3: Note the change in past specs

**Files:**
- Modify: `docs/superpowers/specs/2026-12-06-project-meta-and-releases-design.md`, `docs/superpowers/specs/2026-12-04-artifact-deploy-design.md`

- [ ] **Step 1: Releases spec.** Insert under the title, with a blank line either side:

```markdown
> Superseded in part by `2026-12-08-publish-capabilities-and-public-docs-design.md`: live publishes the source repo's release (the original project, in a fork), and the skill declares the `desktop` and `sample` capabilities. The text below is the original design.
```

- [ ] **Step 2: Deploy spec.** In its existing note, before "The text below is the original design.", add: "`2026-12-08-publish-capabilities-and-public-docs-design.md` later adds the capability declaration and fork releases."

- [ ] **Step 3: Verify.** `git diff --stat docs/superpowers/specs` shows only those two files, additions in the notes only.

- [ ] **Step 4: Commit** `docs: note newer publish design in past specs`

### Task 4: Simplify the publish skill

> Replaces the skill text from Task 1 and the publish commands in Task 2.

**Files:**
- Modify: `.claude/skills/publish-artifact/SKILL.md`, `README.md`, `CLAUDE.md`

- [ ] **Step 1: Replace the whole skill file** with:

````markdown
---
name: publish-artifact
description: Build ClaudeConfigKit and publish it to your own Claude artifact, live by default or preview when asked. Use when asked to publish, deploy, ship or update ClaudeConfigKit.
---

# Publish ClaudeConfigKit

Arguments: `[preview|live] [<artifact id or claude.ai link>]`. No target means live. Anything else: stop and say so.

| Target | Artifact title | Builds |
|---|---|---|
| live | `ClaudeConfigKit` | the latest release of the original project |
| preview | `Preview ClaudeConfigKit` | your working tree |

## Steps

Run all commands from the repo root.

1. **Find the artifact.** An id or link: use it. Otherwise `list_artifacts` with `query` set to the title, keeping entries marked `mine` with exactly that title. More than one: list them and ask for an id. None: step 3 creates it. For live, call `list_artifacts` even when an id or link is given: step 2 needs its last-changed time.
2. **Build.**
   - preview: `npm ci && VITE_APP_NAME="Preview ClaudeConfigKit" npx vite build`. Output: `dist/index.html`.
   - live: find the release. `SRC` is the original of a fork, else this repo. Run as one shell call:
     ```sh
     SRC=$(gh api 'repos/{owner}/{repo}' --jq '.source.full_name // .full_name') &&
     gh api "repos/$SRC/releases/latest" --jq '"\(.tag_name) \(.published_at) '"$SRC"'"'
     ```
     A 404 means there is no release yet: stop and say so. If `gh` cannot tell the repo from the remotes (a cloud proxy URL), replace `'repos/{owner}/{repo}'` with `repos/<owner>/<repo>`, taken from the last two path segments of `git remote get-url origin` (without `.git`).

     If the artifact's last-changed time (`list_artifacts`) is after that `published_at`, it is up to date: skip to step 4. Each new version re-asks the user for full access. Otherwise build the tag in the ignored `dist/release` folder, leaving the checkout alone. Run each line on its own, with the values filled in:
     ```sh
     git fetch https://github.com/<SRC> refs/tags/<TAG>
     rm -rf dist/release && mkdir -p dist/release
     git archive -o dist/release/src.tar FETCH_HEAD
     (cd dist/release && tar -xf src.tar && npm ci && npx vite build)
     ```
     Output: `dist/release/dist/index.html`.

   Any failure: stop and report it. A 403 saying access `is not enabled for this session` means the scheduled task must also select the `SRC` repository.
3. **Publish** with `publish_files`: `files` `[{ "as": "index.html", "path": "<absolute repo root>/<output>" }]`, `label` the tag (live) or `preview@<short sha>`. Existing artifact: call `get_artifact` and `list_files` first, then pass `slug`, `base_version` from `get_artifact`, and `shared_live` when `read` is not `owner` (for `public`, also `artifact_title`). New artifact: `title` from the table and `icon` `settings`. On a conflict, read again and retry once.
4. **Declare capabilities.** `read_declaration`. If `desktop` or `sample` is missing, `declare_capabilities` with the existing declaration plus the missing ones as `{}`, `base_version` from `read_declaration` (same `shared_live` rule). If that fails, say the capabilities are not declared.
5. **Report** the target, tag or commit, and artifact URL, or that it was already up to date. New artifact: it is private; open it, choose Install as app, allow full access.

## Never

- Publish to an artifact the user does not own, or change its sharing or icon.
- Remove a declared capability, or add any other than `desktop` and `sample`.
- Publish live from anything but a release tag.
````

- [ ] **Step 2: README.** `/publish-artifact live` becomes `/publish-artifact` everywhere. The id example becomes `/publish-artifact https://claude.ai/artifact/<id>`. "Keep it updated" becomes:

```markdown
Run `/publish-artifact` again. It fetches the latest release itself and does nothing if your artifact is already newer.

To automate it, create a Claude Code scheduled task that runs `/publish-artifact` daily. Select both repositories in the task: your fork first, then the original. This ships new releases of a full-access app into your account without you reviewing them first.
```

- [ ] **Step 3: CLAUDE.md.** In the "Publishing goes through" paragraph, the command becomes `` `/publish-artifact [preview] [id or link]`, live by default ``. Nothing else changes.

- [ ] **Step 4: Verify.** Run the two live shell blocks of the new skill here (skip nothing, publish nothing): they print this repo and its tag, and `dist/release/dist/index.html` exists. Then delete `dist/release`. `grep -rn "gates" .claude/skills` prints nothing. Run `npm run check`, `npx vitest run`, `npx vite build`.

- [ ] **Step 5: Commit** `refactor(publish): live by default and no repository gates`

- [ ] **Step 6: Cloud sessions.** Add a paragraph before "## Steps" in the skill on using the `Artifact` tool where the named tools are missing.

### Task 5: Enable superpowers for contributors

- [ ] Add `"enabledPlugins": {"superpowers@claude-plugins-official": true}` to `.claude/settings.json`, and the install command to README "Development". Verify the file parses and run the gates.
