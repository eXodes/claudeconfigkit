<script lang="ts">
  import { untrack } from "svelte";
  import type { Finding } from "../lib/checks";
  import type { Item } from "../lib/scan/model";
  import type { Plugin } from "../lib/scan/plugins";
  import type { ProjectMeta } from "../lib/scan/projects";
  import { treeSections, type Row, type Section } from "../lib/views/tree";
  import { mixesLayers } from "../lib/views/layer";
  import { href } from "../lib/router.svelte";
  import { openQuickOpen } from "./QuickOpen.svelte";
  import { dur } from "../lib/motion";
  import Icon from "./Icon.svelte";
  import LayerMark from "./LayerMark.svelte";

  let {
    items,
    findings,
    projects,
    missing,
    meta = {},
    plugins = [],
    selected,
  }: { items: Item[]; findings: Finding[]; projects: string[]; missing: string[]; meta?: Record<string, ProjectMeta>; plugins?: Plugin[]; selected?: string } = $props();

  const mac = navigator.platform.startsWith("Mac");
  let expanded = false; // what a section that appears later starts as
  let anyOpen = $state(false);

  // An attachment, not `open={expanded}`: that binding shares an effect with the label text,
  // so every refresh of items would reset sections the user toggled by hand.
  const follow = (d: HTMLDetailsElement) => {
    d.open = expanded;
  };

  const sections = $derived(treeSections(items, projects, missing, meta, plugins));

  // Only top-level sections count: a group left open inside a closed one shows nothing.
  const sync = () => {
    anyOpen = !!root.querySelector(":scope > details[open]");
    // closing everything by hand also means later sections start closed
    if (!anyOpen) expanded = false;
  };

  function toggleAll() {
    expanded = !anyOpen;
    for (const d of root.querySelectorAll("details")) d.open = expanded;
    sync();
  }

  // a refresh can remove an open section, which fires no toggle event
  $effect(() => {
    sections;
    sync();
  });

  const rank = { error: 3, warning: 2, info: 1 };
  const severity = $derived.by(() => {
    const m = new Map<string, Finding["severity"]>();
    for (const f of findings) if (rank[f.severity] > rank[m.get(f.itemId) ?? "info"] || !m.has(f.itemId)) m.set(f.itemId, f.severity);
    return m;
  });
  const worst = (r: Row) => [r.item, r.def].flatMap((i) => (i && severity.get(i.id)) || []).sort((a, b) => rank[b] - rank[a])[0];

  let root: HTMLElement;
  let head: HTMLElement;

  let last: string | undefined;

  // Depends on `selected` alone, so a refresh never reopens or scrolls what the user arranged.
  $effect(() => {
    const id = selected;
    // A previous id that no longer exists means a refresh renamed the item; the user picked nothing.
    const renamed = last !== undefined && !untrack(() => items.some((i) => i.id === last));
    last = id;
    if (id && !renamed) void reveal(id);
  });

  const outside = (row: Element) => {
    const at = row.getBoundingClientRect();
    return at.top < head.getBoundingClientRect().bottom || at.bottom > root.parentElement!.getBoundingClientRect().bottom;
  };

  async function reveal(id: string) {
    // an item can be listed in several sections; if any copy is in view, leave the tree as it is
    const rows = [...root.querySelectorAll<HTMLAnchorElement>("a.sel")];
    const row = rows[0];
    if (!row || rows.some((r) => !r.closest("details:not([open])") && !outside(r))) return;
    for (let d = row.closest("details"); d; d = d.parentElement!.closest("details")) d.open = true;
    // the row has no final position until the sections finish opening
    await Promise.allSettled((root.getAnimations?.({ subtree: true }) ?? []).map((a) => a.finished));
    if (id !== selected) return;
    if (outside(row)) row.scrollIntoView({ block: "center", behavior: dur("base") ? "smooth" : "auto" });
  }
</script>

{#snippet label(r: Row, chip: boolean)}
  {#if chip && r.layer}<LayerMark layer={r.layer} />{/if}
  <span class="name">{r.name}</span>
  {#if r.detail}<span class="detail">{r.detail}</span>{/if}
{/snippet}

{#snippet section(s: Section)}
  <details {@attach follow} class:plugin={s.key.startsWith("plugin:")} class:off={s.off}>
    <summary>{s.label}{#if s.note}<span class="note">{s.note}</span>{/if}</summary>
    {#if s.sections}
      {#each s.sections as c (c.key)}{@render section(c)}{/each}
    {:else}
      {#if !s.groups.length}<p class="none">{s.key.startsWith("plugin:") ? "No components" : "No config files"}</p>{/if}
      {@const mixed = mixesLayers(s.groups.flatMap((g) => g.items))}
      {#each s.groups as g (g.label)}
        <details {@attach follow} class="group">
          <summary>{g.label} <span class="n faint">{g.items.length}</span></summary>
          <ul>
            {#each g.items as r (r.key)}
              <li>
                {#if r.item}
                  {@const found = worst(r)}
                  <!-- a state row also stands for the project's own definition or entry behind it -->
                  {@const sel = r.item.id === selected || (!!r.def?.project && r.def.id === selected)}
                  <a href={href("home", r.item.id)} class:sel class:off={r.off} title={r.item.file}>
                    {@render label(r, mixed)}
                    {#if found}<span class="dot {found}" role="img" aria-label={found}></span>{/if}
                  </a>
                {:else}
                  <span class="row" class:off={r.off}>{@render label(r, mixed)}</span>
                {/if}
              </li>
            {/each}
          </ul>
        </details>
      {/each}
    {/if}
  </details>
{/snippet}

<!-- toggle does not bubble, so listen on the way down -->
<div class="tree" bind:this={root} ontogglecapture={sync}>
  <div class="head" bind:this={head}>
    <button type="button" class="search" onclick={openQuickOpen}>
      <span>Quick open</span><kbd>{mac ? "⌘K" : "Ctrl K"}</kbd>
    </button>
    <button type="button" class="toggle" onclick={toggleAll}>
      <Icon name={anyOpen ? "collapse" : "expand"} size={12} />{anyOpen ? "Collapse all" : "Expand all"}
    </button>
  </div>
  {#each sections as s, x (s.key)}
    {#if s.group && s.group !== sections[x - 1]?.group}<h3 class="grp">{s.group}</h3>{/if}
    {@render section(s)}
  {:else}
    <p class="empty">No config found.</p>
  {/each}
</div>

<style>
  .tree {
    padding: 0 var(--s2) var(--s4);
  }
  .head {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s1);
    padding: var(--s2) 0 var(--s1);
    background: var(--bg);
  }
  .search {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    padding: 0.35rem var(--s2);
    color: var(--text-2);
    text-align: left;
  }
  .toggle {
    display: inline-flex;
    align-items: center;
    gap: var(--s1);
    align-self: flex-end;
    padding: 0 var(--s1);
    border-color: transparent;
    background: transparent;
    font-size: var(--t-xs);
    color: var(--text-2);
    cursor: pointer;
    box-shadow: none;
  }
  .toggle:hover {
    color: var(--text);
  }
  summary {
    font-size: var(--t-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-2);
  }
  .group summary {
    display: flex;
    align-items: center;
    padding-left: var(--s3);
  }
  .group summary,
  .plugin > summary {
    font-size: var(--t-md);
    font-weight: 500;
    text-transform: none;
    letter-spacing: normal;
  }
  .grp {
    margin: var(--s3) 0 0;
    padding: 0 var(--s1);
    font-size: var(--t-xs);
    font-weight: 600;
    color: var(--text-2);
  }
  details .plugin {
    margin-left: var(--s3);
  }
  .plugin.off > summary {
    opacity: 0.6;
  }
  .n {
    margin-left: auto;
    font-weight: 400;
    font-size: var(--t-xs);
  }
  .note {
    margin-left: var(--s2);
    font-weight: 500;
    text-transform: none;
    letter-spacing: normal;
    color: var(--warn);
  }
  .plugin .note {
    font-size: var(--t-xs);
    color: var(--text-2);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0 0 var(--s1);
  }
  a,
  .row {
    display: flex;
    align-items: center;
    gap: var(--s2);
    min-height: var(--row-h);
    box-sizing: border-box;
    padding: 0 var(--s2) 0 var(--s6);
    white-space: nowrap;
  }
  a {
    border-radius: var(--r-sm);
    color: var(--text);
    text-decoration: none;
    transition: background var(--dur-fast) var(--ease-out);
  }
  a:hover {
    background: var(--hover);
  }
  a:focus-visible {
    --ring: var(--ring-inset);
    outline-offset: -1px;
  }
  a.sel {
    background: var(--sel);
    color: var(--sel-text);
  }
  a.sel .detail {
    color: inherit;
  }
  a.off .name,
  .row.off .name {
    color: var(--text-2);
    text-decoration: line-through;
  }
  a :global(.layer-chip),
  .row :global(.layer-chip) {
    flex: none;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .detail {
    font-size: var(--t-xs);
    color: var(--text-2);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  a .dot {
    margin-left: auto;
  }
  .none {
    margin: 0 0 var(--s1) var(--s6);
    color: var(--text-2);
  }
  .empty {
    color: var(--text-2);
    padding: var(--s2);
  }
</style>
