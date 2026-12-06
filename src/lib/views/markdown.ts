// Parsed into a tree so the view renders real elements: Claude output must never go through {@html}.
export type Inline =
  | { t: "text"; v: string }
  | { t: "code"; v: string }
  | { t: "strong" | "em"; c: Inline[] }
  | { t: "link"; href: string; c: Inline[] };

export type Block =
  | { t: "p"; c: Inline[] }
  | { t: "h"; level: number; c: Inline[] }
  | { t: "ul"; items: Block[][] }
  | { t: "ol"; start: number; items: Block[][] }
  | { t: "pre"; v: string; lang?: string }
  | { t: "quote"; c: Block[] }
  | { t: "hr" }
  | { t: "table"; align: ("left" | "center" | "right" | null)[]; head: Inline[][]; rows: Inline[][][] };

// Bold may hold one level of italic, as in **opus *now***. Links are http(s) only.
// Italic needs a word start after its opening * and no word char before it, so globs like *.json, Bash(npm *) and 2*3*4 stay text.
const INLINE = /`([^`]+)`|\*\*((?:[^*]|\*(?!\*)[^*]*\*)+?)\*\*|(?<![\p{L}\p{N}_*])\*([\p{L}\p{N}_`[](?:[^*]*?[^*\s])?)\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gu;

export function inline(s: string): Inline[] {
  const out: Inline[] = [];
  const text = (v: string) => {
    if (!v) return;
    const last = out[out.length - 1];
    if (last?.t === "text") last.v += v;
    else out.push({ t: "text", v });
  };
  let at = 0;
  for (const m of s.matchAll(INLINE)) {
    text(s.slice(at, m.index));
    if (m[1] !== undefined) out.push({ t: "code", v: m[1] });
    else if (m[2] !== undefined) out.push({ t: "strong", c: inline(m[2]) });
    else if (m[3] !== undefined) out.push({ t: "em", c: inline(m[3]) });
    else out.push({ t: "link", href: m[5], c: inline(m[4]) });
    at = m.index + m[0].length;
  }
  text(s.slice(at));
  return out;
}

const FENCE = /^\s*```(.*)$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
const QUOTE = /^\s*>/;
const SEP = /^(?=.*[|:])\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?$/;

const indentOf = (ws: string) => ws.replace(/\t/g, "    ").length;

function cells(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

function align(sep: string): "left" | "center" | "right" | null {
  const l = sep.startsWith(":");
  const r = sep.endsWith(":");
  return l && r ? "center" : r ? "right" : l ? "left" : null;
}

// Reads one list starting at lines[i]; deeper-indented items nest inside the previous item.
function list(lines: string[], i: number): [Block, number] {
  const first = ITEM.exec(lines[i])!;
  const base = indentOf(first[1]);
  const ordered = /\d/.test(first[2]);
  const items: Block[][] = [];
  while (i < lines.length) {
    let j = i;
    while (j < lines.length && !lines[j].trim()) j++;
    const m = j < lines.length ? ITEM.exec(lines[j]) : null;
    if (!m) break;
    const indent = indentOf(m[1]);
    if (indent < base) break;
    if (indent > base) {
      const [nested, next] = list(lines, j);
      items[items.length - 1].push(nested);
      i = next;
      continue;
    }
    if (/\d/.test(m[2]) !== ordered) break;
    items.push([{ t: "p", c: inline(m[3]) }]);
    i = j + 1;
  }
  // keep the source number so steps split by a code block don't restart at 1
  return [ordered ? { t: "ol", start: Number(first[2].slice(0, -1)), items } : { t: "ul", items }, i];
}

export function markdown(src: string): Block[] {
  const out: Block[] = [];
  const lines = src.split("\n");
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ t: "p", c: inline(para.join("\n")) });
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = FENCE.exec(line);
    if (fence) {
      flush();
      const lang = fence[1].trim().split(/\s+/)[0];
      const code: string[] = [];
      while (++i < lines.length && !FENCE.test(lines[i])) code.push(lines[i]);
      out.push(lang ? { t: "pre", v: code.join("\n"), lang } : { t: "pre", v: code.join("\n") });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    const h = HEADING.exec(line);
    if (h) {
      flush();
      out.push({ t: "h", level: h[1].length, c: inline(h[2]) });
    } else if (HR.test(line)) {
      flush();
      out.push({ t: "hr" });
    } else if (QUOTE.test(line)) {
      flush();
      const body: string[] = [];
      for (; i < lines.length && QUOTE.test(lines[i]); i++) body.push(lines[i].replace(/^\s*> ?/, ""));
      i--;
      out.push({ t: "quote", c: markdown(body.join("\n")) });
    } else if (ITEM.test(line)) {
      flush();
      const [block, next] = list(lines, i);
      out.push(block);
      i = next - 1;
    } else if (line.trim().startsWith("|") && i + 1 < lines.length && SEP.test(lines[i + 1].trim()) && cells(lines[i + 1]).length === cells(line).length) {
      flush();
      const head = cells(line).map(inline);
      const aligns = cells(lines[i + 1]).map(align);
      const rows: Inline[][][] = [];
      for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes("|"); i++) rows.push(cells(lines[i]).map(inline));
      i--;
      out.push({ t: "table", align: aligns, head, rows });
    } else {
      para.push(line.trim());
    }
  }
  flush();
  return out;
}
