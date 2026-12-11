---
name: publish-artifact
description: Build ClaudeConfigKit and publish it to your own Claude artifact, live by default or preview when asked. Use when asked to publish, deploy, ship or update ClaudeConfigKit.
---

# Publish ClaudeConfigKit

Arguments: `[preview|live] [<artifact id or claude.ai link>]`. No target means live. Anything else: stop and say so.

| Target | Artifact title | Builds |
|---|---|---|
| live | `ClaudeConfigKit` | the latest release of your `origin` repo, else its latest release commit on `main` |
| preview | `Preview ClaudeConfigKit` | your working tree |

Tool names differ by session. Where `publish_files` and the other tools named here are missing (cloud sessions), use the `Artifact` tool's matching actions, and pass `capabilities` on publish: the existing declaration plus `desktop` and `sample`. If the last-changed time cannot be read there, the artifact is up to date when its live version is labelled with the tag.

## Steps

Run all commands from the repo root.

1. **Find the artifact.** An id or link: use it. Otherwise `list_artifacts` with `query` set to the title, keeping entries marked `mine` with exactly that title. More than one: list them and ask for an id. None: step 3 creates it. For live, call `list_artifacts` even when an id or link is given: step 2 needs its last-changed time.
2. **Build.**
   - preview: `npm ci && VITE_APP_NAME="Preview ClaudeConfigKit" npx vite build`. Output: `dist/index.html`.
   - live: `REPO` is the last two path segments of `git remote get-url origin`, without `.git`. Ask for its release:
     ```sh
     rm -rf dist/release && mkdir -p dist/release && curl -sS -o dist/release/release.json -w '%{http_code}' https://api.github.com/repos/<REPO>/releases/latest
     ```
     - `200`: `TAG` is `tag_name` in that file, `REF` is `TAG`, the date is `published_at`.
     - `404`: no release (forks have none, and often no tags). Use the release commit that release-please leaves on `main`:
       ```sh
       git fetch --quiet origin main && git log -1 --format='%H %cI %s' --grep='^chore(main): release ' origin/main
       ```
       No output: stop and say so. `REF` is the SHA, the date is `%cI`, `TAG` is `v` plus the version in the subject (`chore(main): release 0.4.0 (#30)` gives `v0.4.0`).
     - Any other code: stop and report it.

     If the artifact's last-changed time (`list_artifacts`) is after that date, it is up to date: skip to step 4. Each new version re-asks the user for full access. Otherwise get the file, with the values filled in.

     With a release, download it. Output: `dist/release/index.html`.
     ```sh
     curl -fsSL -o dist/release/index.html https://github.com/<REPO>/releases/download/<TAG>/index.html
     ```
     Without a release, or if that download fails (the asset is attached a few minutes after a release appears), build `REF` in the ignored `dist/release` folder, leaving the checkout alone. After a `200`, run `git fetch --tags --quiet origin` first. Output: `dist/release/dist/index.html`.
     ```sh
     git archive -o dist/release/src.tar <REF>
     (cd dist/release && tar -xf src.tar && npm ci && npx vite build)
     ```

   Any other failure: stop and report it.
3. **Publish** with `publish_files`: `files` `[{ "as": "index.html", "path": "<absolute repo root>/<output>" }]`, `label` the tag (live) or `preview@<short sha>`. Existing artifact: call `get_artifact` and `list_files` first, then pass `slug`, `base_version` from `get_artifact`, and `shared_live` when `read` is not `owner` (for `public`, also `artifact_title`). New artifact: `title` from the table and `icon` `settings`. On a conflict, read again and retry once.
4. **Declare capabilities.** `read_declaration`. If `desktop` or `sample` is missing, `declare_capabilities` with the existing declaration plus the missing ones as `{}`, `base_version` from `read_declaration` (same `shared_live` rule). If that fails, say the capabilities are not declared.
5. **Report** the target, tag or commit, and artifact URL, or that it was already up to date. New artifact: it is private; open it, choose Install as app, allow full access.

## Never

- Publish to an artifact the user does not own, or change its sharing or icon.
- Remove a declared capability, or add any other than `desktop` and `sample`.
- Publish live from anything but a release tag or release commit.
