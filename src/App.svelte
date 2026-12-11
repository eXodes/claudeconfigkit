<script lang="ts">
  import { getDesktop, isInstalled } from "./lib/platform/claude";
  import { app, boot, BOOT_STEPS } from "./lib/state.svelte";
  import { iconSvg } from "./lib/icon";
  import { route } from "./lib/router.svelte";
  import { APP_VERSION } from "./lib/app";
  import Landing from "./pages/Landing.svelte";
  import Home from "./pages/Home.svelte";
  import Ask from "./pages/Ask.svelte";
  import Preferences from "./pages/Preferences.svelte";
  import MapPage from "./pages/Map.svelte";
  import Effective from "./pages/Effective.svelte";
  import Timeline from "./pages/Timeline.svelte";
  import Sidebar from "./components/Sidebar.svelte";
  import Onboarding from "./components/Onboarding.svelte";
  import QuickOpen from "./components/QuickOpen.svelte";

  const desktop = getDesktop().then((d) => {
    if (isInstalled(d)) boot(d!);
    return d;
  });

  $effect(() => {
    if (route.page === "home") app.selected = route.param;
  });
  $effect(() => () => app.stop());

  const logo = `data:image/svg+xml,${encodeURIComponent(iconSvg())}`;

  const issues = $derived(Object.entries(app.unavailable));
</script>

{#await desktop then d}
  {#if isInstalled(d)}
    <div class="shell">
      {#if app.phase === "ready"}
        <div class="app">
          <Sidebar />
          <main>
            <div class="drag">{#if APP_VERSION}<span class="faint">v{APP_VERSION}</span>{/if}</div>
            {#if issues.length}
              <div class="callout warn" role="status">
                {#each issues as [feature, reason] (feature)}<p><b>{feature} unavailable.</b> {reason}</p>{/each}
              </div>
            {/if}
            <div class="view">
              {#if route.page === "home"}<Home />
              {:else if route.page === "map"}<MapPage />
              {:else if route.page === "effective"}<Effective />
              {:else if route.page === "timeline"}<Timeline />
              {:else if route.page === "ask"}<Ask />
              {:else}<Preferences />{/if}
            </div>
          </main>
          <QuickOpen />
        </div>
      {:else}
        <div class="drag"></div>
        {#if app.phase === "onboarding"}
          <Onboarding />
        {:else if app.phase === "no-access"}
          <section class="center">
            <h1>ClaudeConfigKit needs full access</h1>
            <p>
              It reads and writes <code>~/.claude</code>, your project config and Claude Desktop config, and runs
              <code>claude</code> commands for plugin and MCP changes. Without full access it cannot show anything.
            </p>
            {#if app.refused}
              <p>Full access is on, but a file call was refused. This can happen briefly while Claude signs in.</p>
            {:else if app.access === "denied"}
              <p>Full access is turned off for this app. Turn it on in the app's permissions.</p>
            {:else if app.access === "unavailable"}
              <p>Claude has not confirmed access yet. This can happen while it signs in or when another organization is selected.</p>
            {/if}
            {#if app.watching}<p class="muted">Checking access…</p>{/if}
            <div class="row">
              {#if app.access === "denied" || app.access === "prompt"}
                <button class="primary" onclick={() => app.grantAccess()} disabled={app.busyBooting}>
                  {app.access === "prompt" ? "Allow full access" : "Open permissions"}
                </button>
              {/if}
              <button onclick={() => boot(d!)} disabled={app.busyBooting}>Try again</button>
            </div>
          </section>
        {:else if app.phase === "error"}
          <section class="center">
            <h1>Could not load config</h1>
            <p>{app.error}</p>
            <button onclick={() => boot(d!)}>Try again</button>
          </section>
        {:else}
          <section class="loading">
            <img src={logo} width="56" height="56" alt="" />
            <h1>Loading config</h1>
            <progress aria-label="Loading config" max={BOOT_STEPS.length} value={app.bootStep + 1}></progress>
            <p class="muted" aria-live="polite">{BOOT_STEPS[app.bootStep]}… ({app.bootStep + 1} of {BOOT_STEPS.length})</p>
          </section>
        {/if}
      {/if}
    </div>
  {:else}
    <Landing desktop={d} />
  {/if}
{/await}

<style>
  .shell {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    color: var(--text);
    background: var(--bg);
    color-scheme: light dark;
  }
  .app {
    flex: 1;
    display: grid;
    grid-template-columns: var(--side-w) 1fr;
    min-height: 0;
  }
  main {
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
  }
  .view {
    view-transition-name: view;
    flex: 1;
    min-height: 0;
  }
  .drag {
    height: var(--bar-h);
    flex: none;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    padding: 0 var(--s4);
    font-size: var(--t-xs);
    -webkit-app-region: drag;
  }
  .callout {
    margin: 0 var(--s5) var(--s3);
  }
  .center {
    max-width: 34rem;
    margin: 4rem auto;
    padding: 0 1.5rem;
  }
  .center h1 {
    font-size: 1.4rem;
    margin: 0 0 0.5rem;
  }
  .loading {
    margin: auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s3);
    padding: var(--s5);
    animation: rise var(--dur-slow) var(--ease-out);
  }
  .loading h1 {
    margin: 0;
    font-size: var(--t-xl);
    font-weight: 600;
  }
  .loading p {
    margin: 0;
  }
  @keyframes rise {
    from {
      opacity: 0;
      translate: 0 var(--s2);
    }
  }
  .row {
    display: flex;
    gap: var(--s2);
  }
</style>
