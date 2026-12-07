<script lang="ts">
  import type { Field } from "../lib/schema/settings";

  const ALIASES = ["default", "best", "sonnet", "opus", "haiku", "fable", "sonnet[1m]", "opus[1m]", "opusplan", "opusplan[1m]", "claude-sonnet-5", "claude-opus-5-5"];

  let { id, field, value, oninput, errorId }: { id: string; field: Field; value: string; oninput: (s: string) => void; errorId?: string } = $props();
  const suggest = $derived(field.key.join(".") === "model" ? ALIASES : field.suggest);
  const invalid = $derived(errorId ? true : undefined);
</script>

{#if field.type === "select" || field.type === "bool"}
  <select {id} {value} aria-invalid={invalid} aria-describedby={errorId} onchange={(e) => oninput(e.currentTarget.value)}>
    <option value="">Not set</option>
    {#if field.type === "select" && value && !field.options!.includes(value)}<option value={value}>{value}</option>{/if}
    {#each field.type === "bool" ? ["on", "off"] : field.options! as o}<option value={o}>{field.type === "bool" ? (o === "on" ? "On" : "Off") : o}</option>{/each}
  </select>
{:else if field.type === "list"}
  <textarea {id} {value} aria-invalid={invalid} aria-describedby={errorId} oninput={(e) => oninput(e.currentTarget.value)} rows="4" placeholder="Not set"></textarea>
{:else}
  <input {id} {value} aria-invalid={invalid} aria-describedby={errorId} oninput={(e) => oninput(e.currentTarget.value)} list={suggest ? `${id}-opts` : undefined} inputmode={field.type === "int" ? "numeric" : field.type === "number" ? "decimal" : undefined} placeholder="Not set" />
  {#if suggest}<datalist id="{id}-opts">{#each suggest as o}<option value={o}></option>{/each}</datalist>{/if}
{/if}
