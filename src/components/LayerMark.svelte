<script lang="ts">
  import Icon from "./Icon.svelte";
  import { layerMark, type LayerKey } from "../lib/views/layer";

  let { layer, size = 13, decorative = false, prefix }: { layer: LayerKey; size?: number; decorative?: boolean; prefix?: string } = $props();
  const m = $derived(layerMark(layer));
  const label = $derived(prefix ? `${prefix}: ${m.label}` : m.label);
</script>

{#if decorative}
  <span class="layer-chip" style="--hue: var({m.token})" aria-hidden="true"><Icon name={m.icon} {size} /></span>
{:else}
  <span class="layer-chip" style="--hue: var({m.token})" title={label} aria-label={label} role="img"><Icon name={m.icon} {size} /></span>
{/if}
