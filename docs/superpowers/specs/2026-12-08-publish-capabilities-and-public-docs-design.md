# Publish declares capabilities, fork-friendly live publish, public docs

## Intent

The repo is now public. Someone who clones or forks it should get a working installed app from the README alone.

Two things stop that today:

- The publish skill only uploads `dist/index.html`. A new artifact has no `desktop` or `sample` capability, so "Install as app" and Ask Claude do not work.
- Live publish takes the release from `origin`. A fork has no releases, so it stops.

The README also points at a public artifact that does not exist and describes publishing twice.

## Goals

- A newly published artifact has `desktop` and `sample` declared without a manual step.
- A fork or clone can publish the original project's latest release, by hand or from its own scheduled task.
- README reads as one install path for an outside user.
- CLAUDE.md holds maintainer release facts once and points to the skill for steps.

## Non-goals and anti-goals

- No change to app code, `index.html`, workflows or release-please config.
- No change to the superpowers pipeline, sizing, gates or hard rules in CLAUDE.md.
- No public artifact link and no artifact ids in the repo.
- A copy pushed to a new, non-fork repo is not supported by the scheduled task (by hand, an `upstream` remote makes it work).
- Failure: live publishes anything but a release tag, or the skill drops a capability the owner declared or changes sharing.

## Approaches

Declaring capabilities:

- **Skill declares after publishing (chosen).** One extra step, needed once per artifact; later republishes keep it.
- Put capabilities in the `index.html` manifest. Rejected: the manifest carries permissions only.

Live release in a fork:

- **Resolve the release from the source repo (chosen).** Works with no tags, releases or Actions in the fork.
- Fetch upstream tags into the fork. Rejected: a manual step on every release.
- Publish the fork's `main`. Rejected: would ship unreleased code.

## Design

### Publish skill (`.claude/skills/publish-artifact/SKILL.md`)

**Source repo, live only.** `SRC` is the repo of the `upstream` git remote if there is one, else `gh api "repos/$REPO" --jq '.source.full_name // .full_name'` (a fork gives the original; the original gives itself).

- Tag: from a release event, else `SRC`'s latest release.
- Fetch the tag and `main` from `https://github.com/$SRC`. The tag must be an ancestor of that `main`. Check it out detached.
- Wait for the `gates` check run on `SRC` for that commit.
- No release in `SRC`, or `SRC` cannot be read: stop and report. A cloud run gets a 403 for a repository not attached to its session.

Preview is unchanged and uses `origin`.

**Return to the starting branch.** A manual run that checked out a commit ends with `git switch -`, also when it stops early, so a later pull does not fail on a detached HEAD.

**Skip when up to date.** A live run without a release event (manual or scheduled, which cannot be told apart) does not publish if the target artifact changed after the release was published, because each new version re-asks the user for full access; it still runs the declare step. Release-event and preview runs always publish.

The comparison uses the `published_at` of the tag being built (`releases/tags/$TAG`), not of the latest release.

**Clean tree for live.** Live refuses to check out the tag over uncommitted changes, which the build would bundle; it asks the user to commit or stash.

**Declare capabilities, after a successful publish.** `read_declaration`; if `desktop` and `sample` are both there, skip. Else `declare_capabilities` with the existing declaration plus the missing ones, using `shared_live` when the artifact is not owner-only. On a conflict re-read and retry once, then stop and report that the artifact was published (or already current) but not declared.

The final report says whether capabilities were added or already present. For a new artifact it also says: open it, Install as app, allow full access.

The only capability change the skill may make is adding `desktop` and `sample`.

### README

Order: intro, Features, Install (with "Keep it updated"), What it reads and writes, Safety model, Known limitations, Development, Docs, License.

- **Install**: prerequisites (macOS, Claude desktop app, Claude Code, Node 22, `gh` signed in); clone or fork; `npm ci`; `/publish-artifact live`; open the link, Install as app, allow full access. Keep the id-or-link and `preview` notes. The paste-in prompt for people without the skill also names the two capabilities.
- **Keep it updated**: pull or sync, rerun the command. Optional: a Claude Code scheduled task that runs the same prompt daily, with both repositories selected (your fork first, then the original). A schedule is used because GitHub triggers have no push event (only pull request, release and issue). State plainly that live always publishes the original project's latest release, not your local changes, and that automating it ships new releases of a full-access app into your account.
- Drop the separate "Publishing" section and the release-please text.
- Tighten wording; keep the tables and facts.

### CLAUDE.md

The "What this is" release paragraph becomes the maintainer reference: release-please and the "allow Actions to create pull requests" setting, the preview and live triggers, the preview title and `VITE_APP_NAME`, and that a new artifact needs `desktop` and `sample` declared (the skill does it). Steps live in the skill.

### Past specs

The 2026-12-06 releases and 2026-12-04 deploy specs get a "Superseded in part by" note pointing here. Their text stays as written.

## Verification

- `npm run check`, `npx vitest run`, `npx vite build`.
- The `SRC` and latest-release commands, run here, give this repo and its current tag.
- The fork path and its scheduled task are not tested here; that needs a second GitHub account.
- With the owner's go-ahead, publish once and confirm `read_declaration` shows `desktop` and `sample` and the app installs.
