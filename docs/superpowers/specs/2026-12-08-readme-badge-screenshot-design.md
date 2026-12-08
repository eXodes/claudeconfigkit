# README screenshot, bundle badge and publishing

## Intent

The README screenshot shows a warm block on GitHub, the bundle badge drifts after each release, and publishing needs a signed-in GitHub CLI although the repo is public.

## Goals

- Screenshot with a transparent background around the app window.
- Bundle badge that each release updates.
- `/publish-artifact` and the Install steps work without the GitHub CLI.

## Non-goals

App changes, new badges, new dependencies.

## Approaches (bundle badge)

| Approach | Trade-off |
| --- | --- |
| Hand-edit the number | One line, drifts again |
| Release workflow amends release-please's release commit (**picked**) | Never drifts, no extra commit or branch; force-pushes the release PR branch |
| Release workflow writes `badge.json` to a `badges` branch | Never drifts, adds a branch to seed and keep |
| `badge.json` as a release asset | Shields blocks `github.com` as an endpoint domain |

The user picked the automatic option, then amending the release commit.

## Design

- **Screenshot:** capture the landing page `.preview` element with alpha, padded so its shadow fades out.
- **Badge:** it stays a static shields badge in the README. While a release PR is open, each push to `main` makes `release.yml` build `main`, write raw and gzip size of `dist/index.html` into the badge on the PR branch, and amend the release commit. This change sets the v0.2.0 numbers: `338 kB (110 kB gzip)`.
- **Publish live:**
  - Repo is the one in the `origin` remote.
  - It has a release: download that release's `index.html`; if that fails, build its tag.
  - It has none (fork or clone): build its highest `v*` tag.
- **README without a clone or fork:** the paste prompt downloads the latest release `index.html` of `eXodes/claudeconfigkit` and publishes it.
- **README requirements:** no GitHub CLI. Node 22 only to build.
