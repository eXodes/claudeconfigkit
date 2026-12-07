<script lang="ts">
  import { applySelected, type ProposalEntry, type Writer } from "../lib/claude/apply";
  import ProposalCard from "./ProposalCard.svelte";

  let { entries, prompt, writer }: { entries: ProposalEntry[]; prompt: string; writer: Writer } = $props();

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
    <ProposalCard entry={e} selectable onapply={() => {}} ondiscard={() => (e.status = "discarded")} />
  {/each}

  {#if open.length || busy}
    <div class="row">
      <button class="primary" onclick={() => applySelected(writer, entries, prompt)} disabled={!k || busy}>Apply selected ({k})</button>
      <button onclick={discardRest} disabled={busy}>Discard rest</button>
    </div>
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
