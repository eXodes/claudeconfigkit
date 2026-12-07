# Publish declares capabilities, fork-friendly live publish, public docs

## Intent

The repo is now public. Someone who clones or forks it should get a working installed app from the README alone.

Two things stop that today:

- The publish skill only uploads `dist/index.html`. A new artifact has no `desktop` or `sample` capability, so "Install as app" and Ask Claude do not work.
- Live publish takes the release from `origin`. A fork has no releases, so it stops.

The README also points at a public artifact that does not exist and describes publishing twice.

## Goals

- The publish skill is short: live by default, preview only when asked, no repository CI gates.
- A newly published artifact has `desktop` and `sample` declared without a manual step.
- A fork or clone can publish the original project's latest release, by hand or from its own scheduled task.
- README reads as one install path for an outside user.
- CLAUDE.md holds maintainer release facts once and points to the skill for steps.

## Non-goals and anti-goals

- No change to app code, `index.html`, workflows or release-please config.
- No change to the superpowers pipeline, sizing, gates or hard rules in CLAUDE.md.
- No public artifact link and no artifact ids in the repo.
- A copy pushed to a new, non-fork repo is not supported: it has no releases.
- Failure: live publishes anything but a release tag, or the skill drops a capability the owner declared or changes sharing.

## Approaches

Declaring capabilities:

- **Skill declares after publishing (chosen).** One extra step, needed once per artifact; later republishes keep it.
- Put capabilities in the `index.html` manifest. Rejected: the manifest carries permissions only.

Live release in a fork:

- **Resolve the release from the source repo (chosen).** Works with no tags, releases or Actions in the fork.
- Build the fork's current checkout. Simplest, but the owner chose releases.
- Fetch upstream tags into the fork. Rejected: a manual step on every release.
- Publish the fork's `main`. Rejected: would ship unreleased code.

## Design

### Publish skill (`.claude/skills/publish-artifact/SKILL.md`)

Arguments: `[preview|live] [id or link]`. No target means live.

- **Live** builds the latest release of the source repo (`gh api 'repos/{owner}/{repo}' --jq '.source.full_name // .full_name'`: the original for a fork, else itself). The tag is exported with `git archive` into the ignored `dist/release` and built there, so the checkout is never touched.
- **Preview** builds the current working tree.
- **Up to date.** Live does not publish when the target artifact changed after the release was published, because each new version re-asks for full access. It still runs the declare step.
- **Declare capabilities** after publishing: add `desktop` and `sample` when missing, never remove or add others, never change sharing. Report if it fails.
- Cloud sessions offer an `Artifact` tool in place of the named tools; the skill says to use it.
- No CI wait and no event handling. No release, or an unreadable source repo: stop and report.

### Owner's triggers (not in the repo)

The `gates` wait, the PR head checkout, and following the skill from `origin/main` for previews move into the prompts of the owner's two scheduled tasks. They must be updated before this merges, or previews publish without gates.

### README

Order: intro, Features, Install (with "Keep it updated"), What it reads and writes, Safety model, Known limitations, Development, Docs, License.

- **Install**: prerequisites (macOS, Claude desktop app, Claude Code, Node 22, `gh` signed in); clone or fork; `npm ci`; `/publish-artifact`; open the link, Install as app, allow full access. Keep the id-or-link and `preview` notes. The paste-in prompt for people without the skill also names the two capabilities.
- **Keep it updated**: pull or sync, rerun the command. Optional: a Claude Code scheduled task that runs the same prompt daily, with both repositories selected (your fork first, then the original). A schedule is used because GitHub triggers have no push event (only pull request, release and issue). State plainly that live always publishes the original project's latest release, not your local changes, and that automating it ships new releases of a full-access app into your account.
- Badges under the title: CI, release, compiled bundle size (a fixed number, updated by hand) and license.
- Drop the separate "Publishing" section and the release-please text.
- Tighten wording; keep the tables and facts.

### CLAUDE.md

The "What this is" release paragraph becomes the maintainer reference: release-please and the "allow Actions to create pull requests" setting, which events trigger preview and live, the preview title and `VITE_APP_NAME`, and that a new artifact needs `desktop` and `sample` declared (the skill does it). Steps live in the skill.

### Contributor setup

`.claude/settings.json` enables `superpowers@claude-plugins-official`. Project settings cannot install a plugin, so README "Development" gives the one command. The official marketplace needs no `extraKnownMarketplaces` entry.

### Past specs

The 2026-12-06 releases and 2026-12-04 deploy specs get a "Superseded in part by" note pointing here. Their text stays as written.

## Verification

- `npm run check`, `npx vitest run`, `npx vite build`.
- The live commands, run here, resolve this repo and its tag, and the exported tag builds.
- The fork path and its scheduled task are not tested here; that needs a second GitHub account.
- With the owner's go-ahead, publish once and confirm `read_declaration` shows `desktop` and `sample` and the app installs.
