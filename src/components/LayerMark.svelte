<script lang="ts">
  import Icon from "./Icon.svelte";
  import { layerMark, type LayerKey } from "../lib/views/layer";

  let { layer, size = 12, decorative = false }: { layer: LayerKey; size?: number; decorative?: boolean } = $props();
  const m = $derived(layerMark(layer));
</script>

{#snippet glyph()}{#if m.icon}<Icon name={m.icon} {size} />{:else}{m.letter}{/if}{/snippet}

{#if decorative}
  <span class="layer-chip" style="--hue: var({m.token})" aria-hidden="true">{@render glyph()}</span>
{:else}
  <span class="layer-chip" style="--hue: var({m.token})" title={m.label} aria-label={m.label} role="img">{@render glyph()}</span>
{/if}
