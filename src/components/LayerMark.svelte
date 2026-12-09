<script lang="ts">
  import Icon from "./Icon.svelte";
  import { layerMark, type LayerKey } from "../lib/views/layer";

  let { layer, size = 13, decorative = false }: { layer: LayerKey; size?: number; decorative?: boolean } = $props();
  const m = $derived(layerMark(layer));
</script>

{#if decorative}
  <span class="layer-chip" style="--hue: var({m.token})" aria-hidden="true"><Icon name={m.icon} {size} /></span>
{:else}
  <span class="layer-chip" style="--hue: var({m.token})" title={m.label} aria-label={m.label} role="img"><Icon name={m.icon} {size} /></span>
{/if}
