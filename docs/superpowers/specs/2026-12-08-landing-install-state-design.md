# Landing page: open the installed app, refresh stale copy

## Intent

In the Claude desktop app, with the app installed, the landing page tells the person to install it instead of
offering to open it. The feature list also lags behind the README.

## Goals

- An installed app gets an "Open app" button, or, where the runtime cannot open it, a note that says it is installed.
- The install state recovers without a reload.
- The feature list matches the README.

## Non-goals

Preview mockup, platform line, `App.svelte`, `src/lib/platform/claude.ts`.

## Anti-goals

Never tell a person who has the app to install it. Never show a button that cannot work.

## Constraints

- `install.state()` is `"available" | "installed" | "unavailable"`. It reads `"unavailable"` in a browser and pop-out windows.
- `install.open` is optional. `install.request()` and `install.open()` need a click.
- Landing is light-only and uses the existing button and note styles.

## Suspected cause (not yet confirmed)

The state is read once on mount, and `"installed"` without `install.open` falls through to the install note.
The real value in the desktop app can only be seen on a published preview.

## Approaches

| Approach | Trade-off |
| --- | --- |
| **Re-read on focus and visibility, split the note by state** (picked) | Few lines, covers both suspected causes |
| Split the note only | Smaller, but a stale `"unavailable"` stays until reload |
| Poll `state()` on a timer | Catches changes with no focus event, but runs for nothing most of the time |

## Behavior

| State | Shows |
| --- | --- |
| `available` | "Install as app" button |
| `installed`, `open` exists | "Open app" button |
| `installed`, no `open` | "{name} is installed. Open it from your Applications folder or Launchpad." |
| `unavailable` or no desktop, page served as an artifact | "Open in Claude Desktop" link and "You need the Claude desktop app on macOS.", plus the error line on failure |
| `unavailable` or no desktop, anywhere else | "{name} runs as a desktop app. Open this page in the Claude desktop app on macOS to install it." plus the error line on failure |

- The state is re-read on window `focus` and when the document becomes visible, except while a click is in flight.
- `"opened"` and `"cancelled"` results keep the current button.
- A failed click keeps the button and shows the error, so a failed open never turns into install advice.

## Feature list

Home, Map, Effective, Timeline, Ask Claude, Preferences, Local checks, Actions, Quick open, worded from the README.
Ask Claude mentions that secrets are redacted.

## Link to Claude Desktop

A browser reads `unavailable`, so the page links to `https://claude.ai/desktop/artifact/<id>` (new tab).
The page is served from `<uuid>.frame.claudeusercontent.com`; `<id>` is that UUID in base58, padded to 22
characters with `1`. This keeps artifact ids out of the repo and works for forks. Both the encoding and the
route are observed behavior, not a documented API. Rejected: injecting the link at publish time (needs a
second publish for a new artifact).
