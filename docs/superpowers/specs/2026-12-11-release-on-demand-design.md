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
- **Split triggers** (chosen): `release-please-action` gets `skip-github-pull-request` on push and `skip-github-release` on dispatch. One dispatch per release, tagging stays automatic. Trade-off: an open PR goes stale if more merges land, so re-dispatch to refresh it.
- **Dispatch only**: no push trigger. Two manual runs per release (open the PR, then tag after merge). Simpler file, but forgetting the second run leaves a merged release untagged.

## Design
- `on:` gains `workflow_dispatch`.
- release-please step: `skip-github-pull-request: ${{ github.event_name == 'push' }}`, `skip-github-release: ${{ github.event_name == 'workflow_dispatch' }}`.
- `badge` job runs only on dispatch, since only dispatch opens a PR.
- `CLAUDE.md` names the dispatch as the way to open a release PR.

## Left to the builder
Wording of the `CLAUDE.md` sentence.
