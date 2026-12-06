import { describe, expect, it } from "vitest";
import { inline, markdown } from "../../src/lib/views/markdown";

describe("markdown", () => {
  it("parses inline code, bold, italic and links", () => {
    expect(inline("Set `model` to **opus *now*** via [docs](https://x.dev/a).")).toEqual([
      { t: "text", v: "Set " },
      { t: "code", v: "model" },
      { t: "text", v: " to " },
      { t: "strong", c: [{ t: "text", v: "opus " }, { t: "em", c: [{ t: "text", v: "now" }] }] },
      { t: "text", v: " via " },
      { t: "link", href: "https://x.dev/a", c: [{ t: "text", v: "docs" }] },
      { t: "text", v: "." },
    ]);
  });

  it("leaves non-http links and stray markers as text", () => {
    expect(inline("[x](javascript:alert(1)) a * b")).toEqual([{ t: "text", v: "[x](javascript:alert(1)) a * b" }]);
  });

  it("keeps globs and products as text, not italics", () => {
    for (const s of ["Allow Read(*.env) and Read(*.json)", "Bash(git *) and Bash(npm *)", "2*3*4"]) {
      expect(inline(s)).toEqual([{ t: "text", v: s }]);
    }
    expect(inline("an *important* note")[1]).toEqual({ t: "em", c: [{ t: "text", v: "important" }] });
  });

  it("keeps list numbering across a code block", () => {
    const blocks = markdown("1. Open settings:\n```json\n{}\n```\n2. Save it");
    expect(blocks.map((b) => b.t)).toEqual(["ol", "pre", "ol"]);
    expect(blocks[2]).toMatchObject({ t: "ol", start: 2 });
  });

  it("splits paragraphs, headings and lists, with a list right after a bold line", () => {
    const md = "Intro line\nsecond line\n\n## Title\n**Plugin servers**\n- one\n- `two`\n\n1. first\n2) second";
    expect(markdown(md).map((b) => b.t)).toEqual(["p", "h", "p", "ul", "ol"]);
    const [p, h, , ul, ol] = markdown(md);
    expect(p).toEqual({ t: "p", c: [{ t: "text", v: "Intro line\nsecond line" }] });
    expect(h).toEqual({ t: "h", level: 2, c: [{ t: "text", v: "Title" }] });
    expect(ul).toEqual({
      t: "ul",
      items: [[{ t: "p", c: [{ t: "text", v: "one" }] }], [{ t: "p", c: [{ t: "code", v: "two" }] }]],
    });
    expect(ol.t === "ol" && ol.items.length).toBe(2);
  });

  it("keeps fenced code verbatim, including an unclosed fence while streaming", () => {
    expect(markdown("```json\n{ \"a\": \"**b**\" }\n```\nafter")).toEqual([
      { t: "pre", v: '{ "a": "**b**" }', lang: "json" },
      { t: "p", c: [{ t: "text", v: "after" }] },
    ]);
    expect(markdown("```\nline one\nline")).toEqual([{ t: "pre", v: "line one\nline" }]);
  });

  it("nests lists by indentation", () => {
    const blocks = markdown("- a\n  - b\n  - c\n- d");
    expect(blocks).toHaveLength(1);
    const ul = blocks[0];
    if (ul.t !== "ul") throw new Error("expected ul");
    expect(ul.items).toHaveLength(2);
    expect(ul.items[0][0]).toEqual({ t: "p", c: [{ t: "text", v: "a" }] });
    const nested = ul.items[0][1];
    expect(nested.t === "ul" && nested.items).toHaveLength(2);
  });

  it("parses a table with alignment", () => {
    expect(markdown("| a | b |\n|:--|--:|\n| 1 | **2** |")).toEqual([
      {
        t: "table",
        align: ["left", "right"],
        head: [[{ t: "text", v: "a" }], [{ t: "text", v: "b" }]],
        rows: [[[{ t: "text", v: "1" }], [{ t: "strong", c: [{ t: "text", v: "2" }] }]]],
      },
    ]);
  });

  it("treats a header line without a separator row as a paragraph", () => {
    expect(markdown("| a | b |").map((b) => b.t)).toEqual(["p"]);
  });

  it("parses blockquotes recursively and rules", () => {
    const blocks = markdown("> quote\n> - item\n\n---");
    expect(blocks.map((b) => b.t)).toEqual(["quote", "hr"]);
    const q = blocks[0];
    expect(q.t === "quote" && q.c.map((b) => b.t)).toEqual(["p", "ul"]);
  });

  it("keeps the fence language", () => {
    expect(markdown("```json\n{}\n```")).toEqual([{ t: "pre", v: "{}", lang: "json" }]);
    expect(Object.keys(markdown("```\n{}\n```")[0])).not.toContain("lang");
  });

  it("leaves unclosed markers literal", () => {
    for (const s of ["**bol", "a `code"]) expect(inline(s)).toEqual([{ t: "text", v: s }]);
  });

  it("keeps non-http links in table cells as text", () => {
    const [t] = markdown("| a |\n|---|\n| [x](javascript:alert(1)) |");
    expect(t.t === "table" && t.rows[0][0]).toEqual([{ t: "text", v: "[x](javascript:alert(1))" }]);
  });

  it("does not read a bare rule after a pipe line as a table", () => {
    const blocks = markdown("|a\n---");
    expect(blocks.map((b) => b.t)).not.toContain("table");
    expect(blocks.map((b) => b.t)).toEqual(["p", "hr"]);
  });

  it("uses only the first word of the fence info string as the language", () => {
    expect(markdown("```json title=x\n{}\n```")).toEqual([{ t: "pre", v: "{}", lang: "json" }]);
  });

  it("keeps non-http links in quotes as text", () => {
    const [q] = markdown("> [x](javascript:alert(1))");
    expect(q.t === "quote" && q.c).toEqual([{ t: "p", c: [{ t: "text", v: "[x](javascript:alert(1))" }] }]);
  });

  it("keeps markup in table cells as text", () => {
    const [t] = markdown("| a |\n|---|\n| <script>alert(1)</script> |");
    expect(t.t === "table" && t.rows[0][0]).toEqual([{ t: "text", v: "<script>alert(1)</script>" }]);
  });

  it("returns nothing for empty text", () => {
    expect(markdown("  \n\n")).toEqual([]);
  });
});
