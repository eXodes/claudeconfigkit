<script lang="ts">
  import { app } from "../lib/state.svelte";
  import { href, route, PAGES } from "../lib/router.svelte";
  import { PAGE_ICON, PAGE_LABEL } from "../lib/views/quickopen";
  import Icon from "./Icon.svelte";
  import { openQuickOpen } from "./QuickOpen.svelte";

  const mac = navigator.platform.startsWith("Mac");

  const errors = $derived(app.findings.filter((f) => f.severity === "error").length);
  const warnings = $derived(app.findings.filter((f) => f.severity === "warning").length);
</script>

<aside>
  <div class="drag"></div>
  <nav>
    {#each PAGES as page}
      <a href={href(page)} class={{ active: route.page === page }} aria-current={route.page === page ? "page" : undefined}>
        <Icon name={PAGE_ICON[page]} />
        <span class="label">{PAGE_LABEL[page]}</span>
        {#if page === "home"}
          {#if errors}{#key errors}<span class="badge err" role="img" aria-label="{errors} {errors === 1 ? 'error' : 'errors'}">{errors}</span>{/key}
          {:else if warnings}{#key warnings}<span class="badge warn" role="img" aria-label="{warnings} {warnings === 1 ? 'warning' : 'warnings'}">{warnings}</span>{/key}{/if}
        {/if}
      </a>
    {/each}
  </nav>
  <button type="button" class="find" onclick={openQuickOpen}>
    <Icon name="search" />
    <span class="label">Find config</span>
    <kbd>{mac ? "⌘K" : "Ctrl K"}</kbd>
  </button>
</aside>

<style>
  aside {
    background: var(--side);
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .drag {
    height: var(--bar-h);
    flex: none;
    -webkit-app-region: drag;
  }
  nav {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: var(--s1) var(--s2);
  }
  a {
    display: flex;
    align-items: center;
    gap: var(--s2);
    padding: 5px var(--s2);
    border-radius: var(--r-sm);
    color: var(--text-2);
    text-decoration: none;
    transition: background var(--dur-fast) var(--ease-out);
  }
  /* Raised so the next link's background cannot paint over the ring. */
  a:focus-visible {
    position: relative;
    z-index: 1;
  }
  a:hover {
    background: var(--hover);
    color: var(--text);
  }
  .find {
    display: flex;
    align-items: center;
    gap: var(--s2);
    margin: auto var(--s2) var(--s2);
    padding: 5px var(--s2);
    border: 0;
    border-radius: var(--r-sm);
    background: transparent;
    box-shadow: none;
    color: var(--text-2);
    text-align: left;
    transition: background var(--dur-fast) var(--ease-out);
  }
  .find:active {
    transform: none;
  }
  .find:hover {
    background: var(--hover);
    color: var(--text);
  }
  a:not(.active) :global(svg) {
    color: var(--text-3);
  }
  a:not(.active):hover :global(svg) {
    color: inherit;
  }
  .find :global(svg) {
    color: var(--text-3);
  }
  .find:hover :global(svg) {
    color: inherit;
  }
  a.active {
    background: var(--sel);
    --text-2: var(--sel-text);
    --text-3: var(--sel-text);
    color: var(--sel-text);
  }
  .label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .badge {
    animation: pop var(--dur-base) var(--ease-emph);
  }
  @keyframes pop {
    from {
      scale: 0.8;
    }
  }
</style>
