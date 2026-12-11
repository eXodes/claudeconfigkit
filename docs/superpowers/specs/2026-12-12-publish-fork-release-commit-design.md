# Publish live from the release commit

## Intent
A fork user cannot publish live. The skill asks the user's `origin` for its latest GitHub Release, and forks have none (`404`). Its fallback is the highest `v*` tag, and forks often have no tags, so the skill stops. Every release is also a release-please commit on `main` (`chore(main): release X.Y.Z`), and a fork carries those commits. Use that commit as the reference.

## Goals
- With no GitHub Release, live publish builds the latest release commit on `origin/main`.
- The artifact label and report still name the version (`vX.Y.Z`).
- Repos that have tags and releases behave as before.

## Non-goals
- No change to preview publish, to the `200` (release exists) path, or to any app code.
- No reading of upstream releases from a fork.

## Constraints
- Live must never build from anything but a release (a release tag or a release commit).
- The checkout stays untouched: build in the ignored `dist/release` folder.

## Approaches
- **Release commit on `origin/main`** (chosen): `git log -1 --grep='^chore(main): release ' origin/main` gives the SHA, date and version. Works with or without tags, because each tag points at its release commit. Trade-off: it relies on release-please's commit subject.
- **Fetch upstream's tags or releases**: needs the upstream repo name and a remote the fork may not have. Rejected: more setup, and a fork should publish its own `main`.
- **Tell the user to push tags**: pushes a side effect outside the skill. Rejected: the commit already holds the same information.

## Design
- Step 2, `404` branch: run `git fetch --quiet origin main`, then `git log -1 --format='%H %cI %s' --grep='^chore(main): release ' origin/main`. `REF` is the SHA, the date is `%cI`, `TAG` is `v` plus the version in the subject. No match: stop and say so.
- Step 2, `200` branch: `REF` is `TAG`; the download and the build-from-tag fallback use it.
- Build without a release asset: `git archive -o dist/release/src.tar <REF>`. For the `404` branch run `git fetch --quiet origin main` first (and `git fetch --tags --quiet origin` for the `200` branch, as today).
- Table row (live) and the Never rule say "release tag or release commit".

## Left to the builder
Exact wording of the edited steps.
