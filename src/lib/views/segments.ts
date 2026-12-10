export type ToolEvent = { name: string; label: string; ok: boolean; at: number; itemId?: string };
export type Segment = { t: "text"; v: string } | { t: "tool"; e: ToolEvent };

export function segments(text: string, events: ToolEvent[]): Segment[] {
  const out: Segment[] = [];
  let pos = 0;
  const clamp = (n: number) => Math.min(Math.max(n, 0), text.length);
  const sorted = events.map((e) => ({ e, at: clamp(e.at) })).sort((a, b) => a.at - b.at);
  for (const { e, at } of sorted) {
    if (at > pos) out.push({ t: "text", v: text.slice(pos, at) });
    pos = Math.max(pos, at);
    out.push({ t: "tool", e });
  }
  if (pos < text.length) out.push({ t: "text", v: text.slice(pos) });
  return out;
}

// Proposals render after this chip, so they do not move as the rest of the answer streams in.
export const proposalAnchor = (segs: Segment[]) => segs.findIndex((s) => s.t === "tool" && s.e.name === "propose_change" && s.e.ok);

const MAX_LABEL = 60;

// Built from the tool input only, never its output, so it is safe to show without redaction.
export function toolLabel(name: string, input: unknown, itemName?: string): string {
  const i = (input && typeof input === "object" ? input : {}) as { kind?: unknown; query?: unknown };
  let label: string;
  if (name === "list_items") {
    const arg = typeof i.kind === "string" && i.kind ? i.kind : typeof i.query === "string" && i.query ? `"${i.query}"` : "";
    label = arg ? `List items · ${arg}` : "List items";
  } else if (name === "read_item") label = itemName ? `Read item · ${itemName}` : "Read item";
  else if (name === "list_findings") label = "List findings";
  else if (name === "propose_change") label = "Propose change";
  else label = name;
  return label.slice(0, MAX_LABEL);
}
