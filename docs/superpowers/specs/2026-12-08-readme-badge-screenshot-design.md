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
| Release workflow writes `badge.json` to a `badges` branch (**picked**) | Never drifts, adds one CI step and a branch |
| `badge.json` as a release asset | Shields blocks `github.com` as an endpoint domain |

The user picked the automatic option. The `badges` branch keeps release noise off `main`.

## Design

- **Screenshot:** capture the landing page `.preview` element with alpha, padded so its shadow fades out.
- **Badge:** after the release build, `release.yml` writes raw and gzip size of `dist/index.html` to `badge.json` on `badges`. The README reads it through the shields `endpoint` badge. The branch is seeded by hand with the v0.2.0 numbers.
- **Publish live:**
  - Repo is the one in the `origin` remote.
  - It has a release: download that release's `index.html`.
  - It has none (fork or clone): build its highest `v*` tag.
- **README without a clone or fork:** the paste prompt downloads the latest release `index.html` of `eXodes/claudeconfigkit` and publishes it.
- **README requirements:** no GitHub CLI. Node 22 only to build.
