# Run the Release workflow only on release PR merges

**Intent:** `release.yml` runs on every push to `main`, but only a release PR merge can create a release.

**Goal:** other merges start no run. **Non-goals:** changing the release steps or the release PR workflow.

**Constraint:** tags made with `GITHUB_TOKEN` trigger no other workflow.

## Approaches

- **Paths filter on `.release-please-manifest.json` (picked):** no run at all on other merges. A hand edit of the manifest also starts a run, which finds nothing to release.
- `pull_request: closed` with a head-branch `if`: every merged PR still lists a skipped run.
- Tag trigger: needs a PAT or App token and a second workflow.

**Accepted trade-off:** a failed release run is not retried by the next merge; re-run it by hand. If the tag and release already exist, a re-run skips the build, so upload `dist/index.html` from a build of the tag with `gh release upload`.

**Left to the builder:** nothing.
