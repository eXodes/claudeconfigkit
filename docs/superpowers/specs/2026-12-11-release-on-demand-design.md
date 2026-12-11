# Release PR on demand

## Intent
The release PR is opened or updated by every push to `main`. Open it only when a release is actually wanted.

## Goals
- The release PR is created or refreshed only by a manual run of the Release workflow (`workflow_dispatch`).
- Merging the release PR still tags `vX.Y.Z`, creates the GitHub Release and attaches `dist/index.html` with no further manual step.
- The bundle-size badge amend still runs on the release PR.

## Non-goals
- No change to versioning, `release-please-config.json` or the manifest.
- No automatic refresh of an open release PR when more commits land.

## Constraints
- The push run must stay free of a release PR side effect. It only handles a merged release PR.
- The repo must keep allowing Actions to create pull requests.

## Approaches
- **Two workflows** (chosen): `release.yml` runs on push with `skip-github-pull-request` and only tags, releases and uploads. New `release-pr.yml` runs on `workflow_dispatch` with `skip-github-release` and opens the PR and amends the badge. One dispatch per release, tagging stays automatic. Each file has one purpose and no event-name conditionals. Trade-off: an open PR goes stale if more merges land, so re-dispatch to refresh it.
- **One workflow, two triggers**: same behavior with `github.event_name` conditionals on the action inputs and the badge job. Rejected: mixes two purposes in one file.
- **Dispatch only**: no push trigger. Two manual runs per release (open the PR, then tag after merge). Simpler file, but forgetting the second run leaves a merged release untagged.

## Design
- `release.yml` (name `Release`): `on: push: branches: [main]`; release-please step gets `skip-github-pull-request: true`; the `badge` job is removed (moved).
- `release-pr.yml` (name `Release PR`): `on: workflow_dispatch`; release-please step gets `skip-github-release: true`; carries the `badge` job unchanged, needing the release-please job; no build/upload steps.
- Permissions: `release.yml` keeps `contents: write`, `issues: write`, `pull-requests: write` (release-please labels the merged PR). `release-pr.yml` the same.
- `CLAUDE.md` names `gh workflow run release-pr.yml` as the way to open a release PR.

## Left to the builder
Wording of the `CLAUDE.md` sentence.
