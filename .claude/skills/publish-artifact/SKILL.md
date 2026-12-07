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

Tool names differ by session. Where `publish_files` and the other tools named here are missing (cloud sessions), use the `Artifact` tool's matching actions, and pass `capabilities` on publish: the existing declaration plus `desktop` and `sample`. If the last-changed time cannot be read there, the artifact is up to date when its live version is labelled with the tag.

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
