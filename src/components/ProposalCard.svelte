<script lang="ts">
  import { fly } from "svelte/transition";
  import { dur } from "../lib/motion";
  import { app } from "../lib/state.svelte";
  import { href } from "../lib/router.svelte";
  import type { ProposalEntry } from "../lib/claude/apply";
  import { markFor } from "../lib/views/layer";
  import DiffView from "./DiffView.svelte";
  import LayerMark from "./LayerMark.svelte";

  let { entry, onapply, ondiscard, oninclude, selectable = false }: { entry: ProposalEntry; onapply: () => void; ondiscard: () => void; oninclude?: (v: boolean) => void; selectable?: boolean } = $props();

  const p = $derived(entry.p);
  const status = $derived(entry.status);
  const item = $derived(app.items.find((i) => i.id === p.itemId));
  const mark = $derived(markFor(app.items, p.file));
  const where = $derived(app.host?.home ? p.file.replace(app.host.home, "~") : p.file);
</script>

<article class={{ done: status === "applied" || status === "discarded" }} in:fly={{ y: 8, duration: dur("slow") }}>
  <header class="head">
    {#if selectable}
      <input type="checkbox" checked={entry.include} onchange={(e) => oninclude?.(e.currentTarget.checked)} disabled={status !== "open"} aria-label={`Include ${item ? item.name : (p.keyPath?.join(".") ?? where)}`} />
    {/if}
    <div>
      <strong>{item ? `Change ${item.name}` : `Set ${p.keyPath?.join(".") ?? "file"}`}</strong>
      <span class="where">
        {#if mark}<LayerMark layer={mark} />{/if}
        <code>{where}{#if p.keyPath}{" · "}{p.keyPath.join(".")}{/if}</code>
      </span>
    </div>
    {#if item}<a href={href("home", item.id)}>Open</a>{/if}
  </header>
  {#if p.reason}<p class="reason">{p.reason}</p>{/if}

  {#if status === "applied"}
    <p class="callout ok">Applied. It is in the Timeline as a Claude change.</p>
  {:else if status === "discarded"}
    <p class="muted">Discarded.</p>
  {:else if status === "conflict"}
    <p class="callout warn">This changed on disk after Claude read it. The current content is shown with the proposal as changes. Ask again to get a fresh proposal.</p>
    <DiffView before={entry.current ?? ""} after={p.after} />
    <div class="row"><button onclick={ondiscard}>Discard</button></div>
  {:else}
    {#if p.keepsSecrets}<p class="callout warn">This change keeps your existing secrets and sends them to the new target.</p>{/if}
    <DiffView before={p.before} after={p.after} />
    {#if entry.failure}<p class="callout err">{entry.failure}</p>{/if}
    <div class="row">
      {#if !selectable}<button class="primary" onclick={onapply} disabled={status === "applying"}>Apply</button>{/if}
      <button onclick={ondiscard} disabled={status === "applying"}>Discard</button>
    </div>
  {/if}
</article>

<style>
  article {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s2);
    padding: var(--s3);
    border-radius: var(--r-md);
    background: var(--panel);
    box-shadow: var(--shadow-sm);
  }
  article.done {
    opacity: 0.75;
  }
  .head {
    display: flex;
    justify-content: space-between;
    gap: var(--s4);
  }
  .head div {
    display: grid;
    min-width: 0;
    flex: 1;
  }
  .where {
    display: flex;
    align-items: center;
    gap: var(--s2);
    min-width: 0;
  }
  .where :global(.layer-chip) {
    flex: none;
    min-width: 24px;
  }
  code {
    min-width: 0;
    color: var(--text-2);
    font-size: var(--t-sm);
    word-break: break-all;
  }
  a {
    color: var(--link);
  }
  p {
    margin: 0;
  }
  .reason {
    white-space: pre-wrap;
  }
  .row {
    display: flex;
    gap: var(--s2);
  }
</style>
