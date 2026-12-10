<script lang="ts">
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";
  import { dur } from "../lib/motion";
  import { app } from "../lib/state.svelte";
  import { href } from "../lib/router.svelte";
  import { checkTitle } from "../lib/checks";
  import type { Entry } from "../lib/history/store";
  import { overview } from "../lib/views/overview";
  import { markFor } from "../lib/views/layer";
  import { baseName } from "../lib/scan/projects";
  import { relativeTime, shortPath, sourceLabel } from "../lib/views/timeline";
  import Icon from "./Icon.svelte";
  import LayerMark from "./LayerMark.svelte";
  import QuickChange from "./QuickChange.svelte";

  const o = $derived(overview(app.findings, app.items));
  const home = $derived(app.host.home);
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

  // With no scan, no findings is not "all clear".
  const blocked = $derived(Boolean(app.unavailable["Config scan"] || app.unavailable.Checks));

  let entries = $state.raw<Entry[] | null>(null);
  let seq = 0;

  // Every refresh and drift tick reassigns items, so this also picks up new entries.
  $effect(() => {
    void app.items;
    void load();
  });

  async function load() {
    const n = ++seq;
    const next = await app.store.entries().catch(() => null);
    if (n !== seq) return; // a newer load started; drop this stale result
    if (next?.length !== entries?.length || next?.[0]?.id !== entries?.[0]?.id) entries = next;
  }
</script>

<div class="page">
  <div class="page-head">
    {#if o.errors || o.warnings}
      <h1>{plural(o.errors, "error")} · {plural(o.warnings, "warning")}</h1>
    {:else if blocked}
      <h1>Checks didn't run</h1>
    {:else}
      <h1 class="clear"><Icon name="check" size={20} /> All clear</h1>
    {/if}
  </div>
  {#if !o.errors && !o.warnings}
    <p class="muted">{blocked ? "See the banner above for why." : "No errors or warnings in your config."}</p>
  {/if}

  <QuickChange />

  {#each o.groups as g (g.check)}
    <section in:fade={{ duration: dur("fast") }}>
      <h2 class="muted check">{checkTitle(g.check)}</h2>
      <ul>
        {#each g.rows as r (r.key)}
          <li class="finding" animate:flip={{ duration: dur("base") }} in:fade={{ duration: dur("fast") }}>
            <span class="dot {r.severity}" role="img" aria-label={r.severity}></span>
            {#if r.exists}<a class="name" href={href("home", r.itemId)}>{r.name}</a>{:else}<span class="name">{r.name}</span>{/if}
            <span class="muted message">{r.message}</span>
            {#if r.file}
              {@const layer = markFor(app.items, r.file)}
              {#if layer}<LayerMark {layer} />{/if}
              <span class="path" title={shortPath(r.file, home)}>{baseName(r.file)}</span>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/each}

  {#if entries?.length}
    <section>
      <h2 class="muted">Recent changes</h2>
      <div class="cards">
        {#each entries.filter((e) => e.files.length).slice(0, 5) as e (e.id)}
          {@const first = e.files[0].path}
          {@const layer = e.files.length === 1 ? markFor(app.items, first) : undefined}
          <a class="card" href={href("timeline", first)} animate:flip={{ duration: dur("base") }} in:fade={{ duration: dur("fast") }}>
            <span class="badge {e.source === 'drift' ? 'warn' : ''}">{sourceLabel(e)}</span>
            <time datetime={new Date(e.ts).toISOString()}>{relativeTime(e.ts, Date.now())}</time>
            {#if layer}<LayerMark {layer} />{/if}
            <span class="files" title={e.files.length === 1 ? shortPath(first, home) : undefined}>{e.files.length === 1 ? baseName(first) : `${e.files.length} files`}</span>
          </a>
        {/each}
      </div>
      <a href={href("timeline")}>View all</a>
    </section>
  {/if}
</div>

<style>
  .clear {
    display: flex;
    align-items: center;
    gap: var(--s2);
    color: var(--ok);
  }
  section {
    margin-top: var(--s6);
  }
  h2 {
    font-size: var(--t-sm);
    font-weight: 600;
    color: var(--text-2);
    margin: 0 0 var(--s2);
  }
  h2.check {
    color: var(--text);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--s2);
    margin: 0 calc(-1 * var(--s2));
    padding: var(--s1) var(--s2);
    border-radius: var(--r-sm);
    min-width: 0;
    transition: background-color var(--dur-fast) var(--ease-out);
  }
  .finding:hover {
    background: var(--side);
  }
  li > * {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  li > :global(.layer-chip) {
    flex: none;
    min-width: 24px;
  }
  .name {
    flex: none;
    max-width: 40%;
    font-weight: 500;
  }
  .message {
    flex: 1;
  }
  .path {
    flex: 0 1 auto;
    max-width: 35%;
    font-family: var(--mono);
    font-size: var(--t-xs);
    color: var(--text-3);
  }
  .cards {
    display: grid;
    gap: var(--s2);
    margin-bottom: var(--s2);
  }
  .card {
    display: flex;
    align-items: center;
    gap: var(--s2);
    min-width: 0;
    padding: var(--s2) var(--s3);
    border-radius: var(--r-md);
    background: var(--panel);
    color: var(--text-2);
    text-decoration: none;
    transition: box-shadow var(--dur-fast) var(--ease-out);
  }
  .card:hover {
    box-shadow: var(--shadow-sm);
  }
  .files {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  a {
    color: var(--link);
  }
</style>
