<script lang="ts">
  import ClaudeSettings from "../components/ClaudeSettings.svelte";
  import AppPrefs from "../components/AppPrefs.svelte";
  import { PREF_TABS, prefTab } from "../lib/views/prefs";
  import { route, go } from "../lib/router.svelte";

  const tab = $derived(prefTab(route.param));
  let appDirty = $state(false);

  function onkey(e: KeyboardEvent) {
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const i = PREF_TABS.findIndex((t) => `tab-${t.id}` === (e.currentTarget as HTMLElement).id);
    const n = PREF_TABS.length;
    const next = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const id = PREF_TABS[next].id;
    go("preferences", id);
    document.getElementById(`tab-${id}`)?.focus();
  }
</script>

<div class="page prefs">
  <header class="page-head"><h1>Preferences</h1></header>
  <div class="tabs" role="tablist" aria-label="Preferences">
    {#each PREF_TABS as t (t.id)}
      <button role="tab" id="tab-{t.id}" aria-selected={tab === t.id} aria-controls="panel-{t.id}" tabindex={tab === t.id ? 0 : -1} onclick={() => go("preferences", t.id)} onkeydown={onkey}>
        {t.label}
        {#if t.id === "app" && appDirty}<span class="dot info" aria-hidden="true"></span><span class="sr">unsaved changes</span>{/if}
      </button>
    {/each}
  </div>
  <div class="panels">
    <div role="tabpanel" id="panel-claude" aria-labelledby="tab-claude" hidden={tab !== "claude"} data-active={tab === "claude"}><ClaudeSettings /></div>
    <div role="tabpanel" id="panel-projects" aria-labelledby="tab-projects" hidden={tab !== "projects"} data-active={tab === "projects"}><AppPrefs section="projects" /></div>
    <div role="tabpanel" id="panel-app" aria-labelledby="tab-app" hidden={tab !== "app"} data-active={tab === "app"}><AppPrefs section="app" bind:dirty={appDirty} /></div>
  </div>
</div>

<style>
  .prefs {
    display: grid;
    align-content: start;
    gap: var(--s4);
  }
  .page-head {
    margin-bottom: 0;
  }
  .panels {
    display: grid;
  }
  [role="tabpanel"] {
    grid-area: 1 / 1;
    min-width: 0;
    opacity: 0;
    pointer-events: none;
    transition:
      opacity var(--dur-fast) var(--ease-out),
      display var(--dur-fast) allow-discrete;
  }
  [role="tabpanel"][data-active="true"] {
    opacity: 1;
    pointer-events: auto;
    @starting-style {
      opacity: 0;
    }
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
