<script lang="ts">
  import { markdown, type Block, type Inline } from "../lib/views/markdown";

  let { text }: { text: string } = $props();
  const tree = $derived(markdown(text));
</script>

{#snippet spans(nodes: Inline[])}
  {#each nodes as n}
    {#if n.t === "text"}{n.v}
    {:else if n.t === "code"}<code>{n.v}</code>
    {:else if n.t === "strong"}<strong>{@render spans(n.c)}</strong>
    {:else if n.t === "em"}<em>{@render spans(n.c)}</em>
    {:else if n.t === "link"}<a href={n.href} target="_blank" rel="noopener noreferrer">{@render spans(n.c)}</a>{/if}
  {/each}
{/snippet}

{#snippet blocks(nodes: Block[])}
  {#each nodes as b}
    {#if b.t === "p"}<p>{@render spans(b.c)}</p>
    {:else if b.t === "h"}
      {#if b.level <= 3}<h3>{@render spans(b.c)}</h3>
      {:else if b.level === 4}<h4>{@render spans(b.c)}</h4>
      {:else}<h5>{@render spans(b.c)}</h5>{/if}
    {:else if b.t === "pre"}
      {#if b.lang}<div class="lang">{b.lang}</div>{/if}
      <pre>{b.v}</pre>
    {:else if b.t === "ul"}<ul>{#each b.items as it}<li>{@render blocks(it)}</li>{/each}</ul>
    {:else if b.t === "ol"}<ol start={b.start}>{#each b.items as it}<li>{@render blocks(it)}</li>{/each}</ol>
    {:else if b.t === "quote"}<blockquote>{@render blocks(b.c)}</blockquote>
    {:else if b.t === "hr"}<hr />
    {:else if b.t === "table"}
      {@const al = b.align}
      <div class="table">
        <table>
          <thead><tr>{#each b.head as c, i}<th scope="col" style:text-align={al[i]}>{@render spans(c)}</th>{/each}</tr></thead>
          <tbody>
            {#each b.rows as r}<tr>{#each r as c, i}<td style:text-align={al[i]}>{@render spans(c)}</td>{/each}</tr>{/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/each}
{/snippet}

<div class="md">{@render blocks(tree)}</div>

<style>
  .md {
    display: grid;
    gap: var(--s3);
    min-width: 0;
  }
  p,
  ul,
  ol,
  pre,
  h3,
  h4,
  h5,
  blockquote,
  hr {
    margin: 0;
  }
  p {
    white-space: pre-line;
  }
  /* Headings in a chat answer read as section labels, not page titles. */
  h3,
  h4,
  h5 {
    font-size: inherit;
    font-weight: 600;
  }
  ul,
  ol {
    padding-left: var(--s5);
    display: grid;
    gap: var(--s1);
  }
  li {
    min-width: 0;
  }
  li > * + * {
    margin-top: var(--s1);
  }
  blockquote {
    display: grid;
    gap: var(--s2);
    padding-left: var(--s3);
    border-left: 3px solid var(--line);
    color: var(--text-2);
  }
  hr {
    border: 0;
    border-top: 1px solid var(--line);
    width: 100%;
  }
  .lang {
    color: var(--text-2);
    font-size: var(--t-xs);
    margin-bottom: calc(-1 * var(--s2));
  }
  .table {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
  }
  th,
  td {
    padding: var(--s1) var(--s3);
    border: 1px solid var(--line);
    text-align: left;
    vertical-align: top;
  }
  th {
    background: var(--panel);
    font-weight: 600;
  }
  code {
    padding: 0 var(--s1);
    border-radius: var(--r-sm);
    background: var(--panel);
    word-break: break-word;
  }
  pre {
    white-space: pre-wrap;
  }
  a {
    color: var(--link);
  }
</style>
