<script lang="ts">
  import { slide } from "svelte/transition";
  import { applySelected, type ProposalEntry, type Writer } from "../lib/claude/apply";
  import { dur } from "../lib/motion";
  import ProposalCard from "./ProposalCard.svelte";

  let { entries, prompt, writer, live = false }: { entries: ProposalEntry[]; prompt: string; writer: Writer; live?: boolean } = $props();

  const hintId = $props.id();
  const open = $derived(entries.filter((e) => e.status === "open"));
  const k = $derived(open.filter((e) => e.include).length);
  const busy = $derived(entries.some((e) => e.status === "applying"));
  const summary = $derived(
    (["applied", "discarded", "conflict"] as const)
      .map((s) => [entries.filter((e) => e.status === s).length, s] as const)
      .filter(([n]) => n)
      .map(([n, s]) => `${n} ${s}`)
      .join(", "),
  );

  const setAll = (v: boolean) => open.forEach((e) => (e.include = v));
  const discardRest = () => open.forEach((e) => (e.status = "discarded"));
</script>

<section>
  <header>
    <strong>{entries.length} changes proposed</strong>
    <button onclick={() => setAll(true)} disabled={!open.length}>Select all</button>
    <button onclick={() => setAll(false)} disabled={!open.length}>Select none</button>
  </header>

  {#each entries as e}
    <ProposalCard entry={e} selectable onapply={() => {}} ondiscard={() => (e.status = "discarded")} oninclude={(v) => (e.include = v)} />
  {/each}

  {#if open.length || busy}
    <div class="row">
      <button class="primary" onclick={() => applySelected(writer, entries, prompt)} disabled={!k || busy || live} aria-describedby={live ? hintId : undefined}>Apply selected ({k})</button>
      <button onclick={discardRest} disabled={busy || live} aria-describedby={live ? hintId : undefined}>Discard rest</button>
    </div>
    {#if live}<p id={hintId} class="muted" transition:slide={{ duration: dur("base") }}>More changes may still arrive.</p>{/if}
  {:else}
    <p class="muted">{summary}</p>
  {/if}
</section>

<style>
  section {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s2);
  }
  header,
  .row {
    display: flex;
    align-items: center;
    gap: var(--s2);
  }
  header strong {
    flex: 1;
  }
  p {
    margin: 0;
  }
</style>
