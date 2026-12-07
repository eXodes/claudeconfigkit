# Project names, labels, hiding, worktree exclusion, releases and license

> Superseded in part by `2026-12-08-publish-capabilities-and-public-docs-design.md`: live publishes the source repo's release (the original project, in a fork), and the skill declares the `desktop` and `sample` capabilities. The text below is the original design.

## Intent

Tracked projects were a bare list of paths labelled by folder name, with no way to rename, group or hide one, and Claude Code worktrees cluttered the suggestions. The repo also had no license, no versions and no release flow, and the publish skill carried the owner's artifact ids, so nobody else could use it.

## Goals

- Optional per-project name, group label and hidden flag.
- Worktrees never offered as projects and never scanned as part of their parent.
- Versioned releases with a changelog, and an MIT license.
- Anyone can clone the repo and publish to their own artifacts from a prompt.

## Non-goals and anti-goals

- No per-project scan or check settings. Hidden is a view setting only.
- No migration of `prefs.projects`, no new dependency, no per-project objects.
- Do not silently drop projects the user already tracks, even if they are worktrees.

## Approaches

Storage of name, label and hidden:

- **Side map `projectMeta` (chosen).** `projects: string[]` stays. About 47 call sites that treat projects as paths stay untouched, and only view code reads the map.
- Project objects (`projects: { path, name?, label?, hidden? }[]`). One source of truth, but every scan, state and view site changes and old prefs need migrating.

Releases:

- **release-please, with live publishing on release (chosen).** A release PR carries the version bump and changelog. Merging it tags `vX.Y.Z` and attaches `dist/index.html`. Live follows releases, so main can merge ahead of what users get. Preview is unchanged.
- release-please with live on push to main. Simpler, but live moves ahead of the version number.
- Manual tag workflow. No release PR and no changelog.

Finding the artifact to publish to:

- **Title lookup, or an id or link argument (chosen).** A fresh clone works with no setup, and a fork can still pin an artifact.
- Slugs in env vars, or a gitignored local file. Each needs a setup step, and cloud tasks start from a clean clone.

## Decisions

- **Name** replaces the folder name in every project label. When two display names still match, the parent folder is appended.
- **Label** groups projects in the Home tree, labelled groups A to Z, unlabelled under "Other" once any label exists.
- **Hidden** removes a project from the Home tree, the Map and Effective pickers, the Map graph and quick open. It is still scanned, drift and history are still recorded, and its findings still count on Home and in the findings list.
- **Worktrees** are detected by a `.git` file whose `gitdir:` points into `.git/worktrees/`, or a path under `.claude/worktrees/`. They are left out of suggestions and not descended into when walking a tracked project. Adding one by hand still works, and a tracked root that is itself a worktree is still walked. Submodules (`.git/modules`) are not worktrees.
- **Version** starts at 0.1.0 and uses `bump-minor-pre-major`. The version shows in the sidebar footer.
- **License** is MIT with no copyright line, by the owner's request.
- **Publish skill** takes `preview|live [id or link]`, finds the user's own artifact by exact title, creates it when missing and stops when two match.

## Constraints

- Writes to user files still go through the safe-write path, and prefs save atomically.
- No remote scripts or assets, and the build stays one inlined HTML file.

## Left to the builder or the user

- Switching the cloud scheduled task for live from "push to main" to the GitHub release event. This is a change to the user's own task configuration.
- A release created with the default `GITHUB_TOKEN` does not start other Actions workflows. Confirm the cloud trigger fires on the first release. If it does not, give release-please a personal access token, or trigger on a `v*` tag push.
- Repo setting: allow Actions to create pull requests.
