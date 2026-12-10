<script lang="ts">
  import { untrack } from "svelte";
  import { APP_NAME } from "../lib/app";
  import { iconSvg } from "../lib/icon";
  import { desktopLink } from "../lib/platform/desktop-link";
  import { PAGES } from "../lib/router.svelte";
  import { KIND_LABEL } from "../lib/scan/model";
  import { layerMark, type LayerKey } from "../lib/views/layer";
  import { PAGE_ICON, PAGE_LABEL } from "../lib/views/quickopen";
  import Icon from "../components/Icon.svelte";

  const logo = `data:image/svg+xml,${encodeURIComponent(iconSvg())}`;
  const REPO = "https://github.com/eXodes/claudeconfigkit";
  const NAV = PAGES.map((p) => [PAGE_LABEL[p], PAGE_ICON[p]] as const);
  const link = desktopLink(location.hostname);

  let { desktop }: { desktop: ClaudeDesktop | null } = $props();

  let phase = $state<"available" | "installed" | "unavailable">("unavailable");
  let busy = $state(false);
  let error = $state("");
  const hasOpen = $derived(!!desktop?.install.open);

  // An error belongs to the phase it happened in, so it stays until the phase changes or the next click.
  const move = (next: typeof phase) => {
    if (next === phase) return;
    phase = next;
    error = "";
  };
  const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

  const refresh = async () => {
    if (!desktop || busy) return;
    try {
      move(await desktop.install.state());
    } catch (e) {
      // A failed re-read must not turn a known app into install advice.
      if (phase === "unavailable") error = `Install is unavailable: ${reason(e)}.`;
    }
  };

  $effect(() => {
    const visible = () => document.visibilityState === "visible" && refresh();
    untrack(refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  });

  const act = async () => {
    if (!desktop || busy) return;
    busy = true;
    error = "";
    const verb = phase === "installed" ? "open" : "install";
    try {
      const result = await (verb === "open" ? desktop.install.open!() : desktop.install.request());
      if (result === "installed" || (result === "unavailable" && verb === "install")) move(result);
      else if (result === "failed" || result === "unavailable") error = `Could not ${verb} the app.`;
    } catch (e) {
      error = `Could not ${verb} the app: ${reason(e)}.`;
    } finally {
      busy = false;
    }
  };

  // Sample data for the preview, shaped like the Home view with a project setting selected.
  // A layer shows only in sections whose rows come from more than one layer, as in the app.
  const TREE: [string, [string, [string, string?, LayerKey?, boolean?][]][]][] = [
    [
      "Global",
      [
        ["Settings", [["model", undefined, "global"], ["permissions", undefined, "global"], ["env", undefined, "global"]]],
        ["Hooks", [["PreToolUse", "error", "global"]]],
        ["MCP servers", [["claude.ai Drive", undefined, "claude-ai"]]],
      ],
    ],
    [
      "acme-web",
      [
        ["Settings", [["model", undefined, "project-local", true]]],
        ["MCP servers", [["github", "warning", "project-shared"], ["postgres", undefined, "project-shared"], ["claude.ai Gmail", undefined, "claude-ai"]]],
        ["Skills", [["review-pr", undefined, "project-local"], ["deploy-preview", undefined, "global"], ["code-review", undefined, "plugin"]]],
      ],
    ],
  ];
  const LAYERS: [LayerKey, string, "applies" | "beaten" | "unset"][] = [
    ["managed", "not set", "unset"],
    ["project-local", '"haiku"', "applies"],
    ["project-shared", '"opus"', "beaten"],
    ["global", '"sonnet"', "beaten"],
  ];
  const local = layerMark("project-local");

  const features = [
    ["Home", "Open on a health overview, then browse every config item in a layered tree (Desktop, Global, Managed, Plugins, each project) with an inspector for the source file, key and what overrides it."],
    ["Map", "See how layers, projects, plugins and MCP servers connect in one graph."],
    ["Effective", "See what each layer sets for a project and what Claude Code applies."],
    ["Timeline", "Review every change, including edits made outside the app, and restore any point in time."],
    ["Ask Claude", "Ask for reviews or edits in plain language. Secrets are redacted before anything reaches Claude, and you approve every change as a diff."],
    ["Preferences", "Change Claude Code settings, agent models and tracked projects through forms; settings follow the official schema."],
    ["Local checks", "Catch invalid JSON, missing hook scripts, duplicate MCP servers, unused plugins, and shadowed, unknown or deprecated settings."],
    ["Actions", "Enable, disable, add and remove plugins and MCP servers; enable, disable and remove skills; remove agents and commands; turn MCP servers and claude.ai connectors on or off per project."],
    ["Find config", "Press ⌘K to jump to any page or config item."],
  ];
</script>

<main class="landing">
  <h1 class="hero"><img src={logo} width="48" height="48" alt="" />{APP_NAME}</h1>
  <p class="lead">
    One desktop app to see, edit and version everything that shapes Claude on your machine: Desktop,
    global and project config in one place.
  </p>

  <section class="cta">
    {#if phase === "available" || (phase === "installed" && hasOpen)}
      <button onclick={act} disabled={busy}>{phase === "available" ? "Install as app" : "Open app"}</button>
    {:else if phase === "installed"}
      <p class="note">{APP_NAME} is installed. Open it from your Applications folder or Launchpad.</p>
    {:else if link}
      <a href={link} target="_blank" rel="noopener noreferrer">Open in Claude Desktop</a>
      <p class="note">You need the Claude desktop app on macOS.</p>
    {:else}
      <p class="note">
        {APP_NAME} runs as a desktop app. Open this page in the Claude desktop app on macOS to install it.
      </p>
    {/if}
    {#if error}<p class="note error" role="alert">{error}</p>{/if}
  </section>

  <div class="preview" aria-hidden="true">
    <div class="side">
      <div class="lights"><i></i><i></i><i></i></div>
      {#each NAV as [label, icon], i}
        <span class="row" class:active={i === 0}><Icon name={icon} />{label}{#if i === 0}<span class="badge err">1</span>{/if}</span>
      {/each}
      <span class="row find"><Icon name="search" />Find config<kbd>⌘K</kbd></span>
    </div>
    <div class="tree">
      <span class="toggle"><Icon name="collapse" size={12} />Collapse all</span>
      {#each TREE as [section, groups]}
        <span class="row label"><Icon name="chevron" size={10} />{section}</span>
        {#each groups as [group, items]}
          <span class="row group"><Icon name="chevron" size={10} />{group}<small class="faint">{items.length}</small></span>
          {#each items as [name, severity, layer, selected]}
            {@const m = layer && layerMark(layer)}
            <span class="row item" class:selected>
              {#if m}<span class="layer-chip" style="--hue: var({m.token})"><Icon name={m.icon} size={13} /></span>{/if}
              <span class="name">{name}</span>{#if severity}<i class="dot {severity}"></i>{/if}
            </span>
          {/each}
        {/each}
      {/each}
    </div>
    <div class="inspector">
      <strong class="title">model</strong>
      <span class="meta">
        <span class="layer-chip" style="--hue: var({local.token})"><Icon name={local.icon} size={13} /></span>
        <span class="badge">{KIND_LABEL.setting}</span>
      </span>
      <span class="muted">Override the default model used by Claude Code.</span>
      <em>Layers</em>
      {#each LAYERS as [key, value, state]}
        {@const m = layerMark(key)}
        <span class="layer {state}" style="--hue: var({m.token})">
          <span class="band"><Icon name={m.icon} /></span>
          <span class="who">{m.label}{#if state === "applies"}<b>applies</b>{/if}</span>
          <code>{value}</code>
        </span>
      {/each}
      <em>File</em>
      <code class="file">~/code/acme-web/.claude/settings.local.json</code>
    </div>
  </div>

  <section>
    <h2>What it does</h2>
    <ul class="features">
      {#each features as [name, text]}
        <li><strong>{name}</strong><span>{text}</span></li>
      {/each}
    </ul>
  </section>

  <section>
    <h2>Why it needs full access</h2>
    <p>
      {APP_NAME} reads and writes <code>~/.claude</code>, project config and Claude Desktop config, so
      it needs full access to your files. It runs only as an installed app and does nothing in the
      browser.
    </p>
  </section>

  <p class="platform"><strong>macOS now, Windows planned.</strong></p>
  <p>
    <a class="gh" href={REPO} target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>
      View on GitHub
    </a>
  </p>
</main>

<style>
  main {
    max-width: 44rem;
    margin: 0 auto;
    padding: var(--s7) var(--s5) var(--s8);
  }
  /* The hero title sits above the type scale on purpose; it shrinks so one long word fits a 320px screen. */
  .hero {
    font-family: var(--serif);
    font-size: clamp(1.5rem, 8vw, 2.25rem);
    font-weight: 600;
    letter-spacing: -0.01em;
    margin: 0 0 var(--s2);
    display: flex;
    align-items: center;
    gap: var(--s3);
  }
  .gh {
    display: inline-flex;
    align-items: center;
    gap: var(--s2);
    color: var(--grey-700);
  }
  h2 {
    font-size: var(--t-xl);
    font-weight: 600;
    margin: var(--s6) 0 var(--s3);
  }
  .lead {
    font-size: var(--t-lg);
    color: var(--grey-600);
  }
  .cta {
    margin: var(--s5) 0;
  }
  button,
  .cta a {
    display: inline-block;
    text-decoration: none;
    font-weight: 600;
    padding: var(--s2) var(--s5);
    border: 0;
    border-radius: var(--r-md);
    background: var(--accent-600);
    color: #fff;
    cursor: pointer;
  }
  button:hover:not(:disabled),
  .cta a:hover {
    background: color-mix(in srgb, var(--accent-600) 85%, #000);
  }
  button:disabled {
    cursor: default;
  }
  .note {
    padding: var(--s3) var(--s4);
    border: 1px solid var(--grey-200);
    border-radius: var(--r-md);
    background: #fff;
  }
  .note.error {
    margin-top: var(--s2);
    border-color: var(--accent-200);
    color: #8a3b1f;
  }
  /* Wider than the text column: the three panes of the app do not fit in it. */
  .preview {
    display: grid;
    grid-template-columns: 10rem 12rem 1fr;
    width: min(60rem, 100vw - 2 * var(--s5));
    margin: var(--s6) 0 0 50%;
    translate: -50%;
    border: 1px solid var(--line);
    border-radius: var(--r-lg);
    background: var(--bg);
    overflow: hidden;
    box-shadow: var(--shadow-md);
    animation: appear var(--dur-slow) var(--ease-emph);
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  .preview > * {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: var(--s3) var(--s2) var(--s4);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--s2);
    min-width: 0;
    min-height: 26px;
    white-space: nowrap;
  }
  .side {
    background: var(--side);
    gap: 1px;
  }
  .lights {
    display: flex;
    gap: var(--s2);
    padding: 0 var(--s1) var(--s5);
  }
  .lights i {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: var(--grey-300);
  }
  .side .row {
    padding: 0 var(--s2);
    border-radius: var(--r-sm);
    color: var(--text-2);
  }
  .side .row:not(.active) :global(svg) {
    color: var(--text-3);
  }
  .side .active {
    background: var(--sel);
    --text-2: var(--sel-text);
    --text-3: var(--sel-text);
    color: var(--sel-text);
  }
  .side .badge {
    margin-left: auto;
  }
  .tree {
    border-right: 1px solid var(--line);
  }
  .side .find {
    margin-top: auto;
  }
  .side kbd {
    margin-left: auto;
  }
  .toggle {
    display: flex;
    align-items: center;
    align-self: flex-end;
    gap: var(--s1);
    margin-block: var(--s1);
    font-size: var(--t-xs);
    color: var(--text-2);
  }
  .label,
  em {
    font-style: normal;
    font-weight: 600;
    font-size: var(--t-sm);
    color: var(--text-2);
  }
  .tree .row > :global(svg) {
    rotate: 90deg;
  }
  .group {
    padding: 0 var(--s2) 0 var(--s3);
    font-weight: 500;
    color: var(--text-2);
  }
  .group small {
    margin-left: auto;
    font-weight: 400;
    font-size: var(--t-xs);
  }
  .item {
    padding: 0 var(--s2) 0 var(--s6);
  }
  .item .dot {
    margin-left: auto;
  }
  .item .layer-chip {
    flex: none;
  }
  .item .name {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .item.selected {
    border-radius: var(--r-sm);
    background: var(--sel);
    --text-2: var(--sel-text);
    --text-3: var(--sel-text);
    color: var(--sel-text);
  }
  .preview > .inspector {
    gap: var(--s1);
    padding-inline: var(--s5);
  }
  .title {
    font-family: var(--serif);
    font-size: var(--t-xl);
    letter-spacing: -0.01em;
  }
  .meta {
    display: flex;
    gap: var(--s1);
  }
  em {
    margin: var(--s4) 0 var(--s1);
  }
  /* the Inspector Layers section: the layer that applies is tinted, the ones it beat are hollow */
  .layer {
    display: grid;
    grid-template-columns: auto auto minmax(0, 1fr);
    align-items: center;
    min-height: var(--row-h);
    border-radius: var(--r-sm);
    box-shadow: inset 0 0 0 1px var(--line);
    font-size: var(--t-sm);
    color: var(--text-2);
  }
  .band {
    align-self: stretch;
    display: grid;
    place-items: center;
    padding: 0 var(--s2);
    border-radius: var(--r-sm) 0 0 var(--r-sm);
    color: var(--hue);
    background: color-mix(in srgb, var(--hue) 14%, var(--bg));
  }
  .who {
    padding: 0 var(--s2);
    white-space: nowrap;
  }
  .who b {
    margin-left: var(--s2);
    font-weight: 600;
  }
  .layer code {
    padding-right: var(--s2);
    text-align: right;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .layer.applies {
    background: color-mix(in srgb, var(--hue) 18%, var(--bg));
    color: var(--text);
    box-shadow: none;
  }
  .layer.applies .band {
    color: var(--hue);
    background: color-mix(in srgb, var(--hue) 32%, var(--bg));
  }
  .layer.beaten code {
    text-decoration: line-through;
  }
  .layer.unset code {
    font-family: inherit;
    font-style: italic;
  }
  .file {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-2);
  }
  @media (max-width: 40rem) {
    .preview {
      grid-template-columns: 9rem 1fr;
    }
    .tree {
      display: none;
    }
  }
  @media (max-width: 28rem) {
    .preview {
      grid-template-columns: 1fr;
    }
    .side {
      display: none;
    }
  }
  .features {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: var(--s2);
  }
  .features li {
    display: grid;
    grid-template-columns: 7rem 1fr;
    gap: var(--s4);
    padding: var(--s2) 0;
    border-bottom: 1px solid var(--grey-200);
  }
  section code {
    background: var(--grey-100);
    padding: 0.1em 0.35em;
    border-radius: var(--r-sm);
  }
  .platform {
    margin-top: var(--s6);
  }
</style>
