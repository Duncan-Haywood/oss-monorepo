import { renderSsp, type SspInput } from "@worker/services/ssp/render";
import { describe, expect, it } from "vitest";
import { documentXml, inlineRuns, markdownToDocx, parseBlocks, tableCells } from "./docx";
import { unzip } from "./xlsx";

const dec = new TextDecoder();

async function parts(bytes: Uint8Array) {
  const z = unzip(bytes);
  const out: Record<string, string> = {};
  for (const [name, read] of z) out[name] = dec.decode(await read());
  return out;
}

/** Every element opened is closed in order: a cheap well-formedness check without a parser. */
function balanced(xml: string): boolean {
  const stack: string[] = [];
  for (const m of xml.replace(/<\?xml[^>]*\?>/, "").matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
    const [, close, name, self] = m;
    if (self) continue;
    if (close) {
      if (stack.pop() !== name) return false;
    } else stack.push(name as string);
  }
  return stack.length === 0;
}

describe("inlineRuns", () => {
  it("reads bold, italic and escapes", () => {
    expect(inlineRuns("Score: **-203** of 110")).toEqual([
      { text: "Score: ", bold: false, italic: false },
      { text: "-203", bold: true, italic: false },
      { text: " of 110", bold: false, italic: false },
    ]);
    expect(inlineRuns("_Not yet provided._")).toEqual([
      { text: "Not yet provided.", bold: false, italic: true },
    ]);
    expect(inlineRuns("No lockout \\| yet \\## x \\\\ y")).toEqual([
      { text: "No lockout | yet ## x \\ y", bold: false, italic: false },
    ]);
  });

  it("leaves underscores inside words and unpaired markers as written", () => {
    expect(inlineRuns("file_name_here and snake_case")).toEqual([
      { text: "file_name_here and snake_case", bold: false, italic: false },
    ]);
    expect(inlineRuns("a ** b and _open")).toEqual([
      { text: "a ** b and _open", bold: false, italic: false },
    ]);
    expect(inlineRuns("2 * 3 * 4")).toEqual([{ text: "2 * 3 * 4", bold: false, italic: false }]);
  });

  it("nests italic inside bold", () => {
    expect(inlineRuns("**Enduring _exception_:**")).toEqual([
      { text: "Enduring ", bold: true, italic: false },
      { text: "exception", bold: true, italic: true },
      { text: ":", bold: true, italic: false },
    ]);
  });
});

describe("parseBlocks", () => {
  it("splits table cells on unescaped pipes only", () => {
    expect(tableCells("| AC.L2-3.1.8 | No lockout \\| yet | 2027-01-01 |")).toEqual([
      "AC.L2-3.1.8",
      "No lockout \\| yet",
      "2027-01-01",
    ]);
    expect(tableCells("| a |  |  |")).toEqual(["a", "", ""]);
  });

  it("reads each block kind", () => {
    const blocks = parseBlocks(
      [
        "# Title",
        "",
        "> A notice",
        "",
        "- one",
        "  - nested",
        "",
        "| A | B |",
        "| --- | --- |",
        "| 1 | 2 |",
        "",
        "line one",
        "line two",
        "\\## not a heading",
      ].join("\n"),
    );
    expect(blocks.map((b) => b.type)).toEqual([
      "heading",
      "quote",
      "bullet",
      "bullet",
      "table",
      "para",
    ]);
    expect(blocks[3]).toEqual({ type: "bullet", depth: 1, lines: ["nested"] });
    expect(blocks[5]).toEqual({
      type: "para",
      lines: ["line one", "line two", "\\## not a heading"],
    });
  });

  it("does not take a pipe line without a separator row for a table", () => {
    expect(parseBlocks("| just text").map((b) => b.type)).toEqual(["para"]);
  });
});

describe("documentXml", () => {
  it("escapes XML and drops control characters a paste can carry", () => {
    const xml = documentXml('R&D <lab> "x" \u0001\u000b end');
    expect(xml).toContain("R&amp;D &lt;lab&gt; &quot;x&quot;  end");
    expect(xml.includes("\u0001") || xml.includes("\u000b")).toBe(false);
    expect(balanced(xml)).toBe(true);
  });

  it("keeps a line break inside a paragraph", () => {
    expect(documentXml("a\nb")).toContain("<w:br/>");
  });
});

const ssp: SspInput = {
  orgName: "Acme Machining",
  level: 2,
  generatedAt: new Date("2026-11-24T00:00:00Z"),
  profile: {
    legalName: "Acme Machining & Sons LLC",
    cageCode: "1ABC2",
    systemName: "Shop <network>",
    systemDescription: "Two CNC cells and an office LAN.\nfile_server_01 holds drawings.",
    boundaryDescription: "## injected heading",
    environmentDescription: "",
    connectionsDescription: "",
    sspUpdateFrequency: "Annually",
    affirmingOfficial: "J. Smith, President",
  },
  records: [
    {
      controlId: "CA.L2-3.12.4",
      status: "implemented",
      partialCredit: null,
      statement: "This document.",
      draftStatement: null,
      ownerName: "J. Smith",
    },
  ],
  evidenceCount: { "CA.L2-3.12.4": 2 },
  poam: [
    {
      controlId: "AC.L2-3.1.8",
      weakness: "No lockout | yet",
      scheduledCompletion: "2027-01-01",
      status: "open",
    },
  ],
};

describe("markdownToDocx on a rendered SSP", () => {
  it("writes a package Word opens: every part, well-formed, with the SSP's content", async () => {
    const md = renderSsp(ssp);
    const bytes = markdownToDocx(md, { title: "System Security Plan", footerNote: "Level 2" });
    expect(dec.decode(bytes.slice(0, 2))).toBe("PK");
    const p = await parts(bytes);
    expect(Object.keys(p).sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "docProps/core.xml",
      "word/_rels/document.xml.rels",
      "word/document.xml",
      "word/footer1.xml",
      "word/numbering.xml",
      "word/settings.xml",
      "word/styles.xml",
    ]);
    for (const [name, xml] of Object.entries(p)) expect(balanced(xml), name).toBe(true);
    const doc = p["word/document.xml"] as string;
    // 110 requirements, each a Heading 3 (# is the Title, ## Heading 1) the navigation pane lists.
    expect(doc.match(/<w:pStyle w:val="Heading3"\/>/g)).toHaveLength(110);
    expect(doc).toContain("Acme Machining &amp; Sons LLC");
    expect(doc).toContain("Shop &lt;network&gt;");
    // The forged heading stays text; the escaped pipe stays inside its cell.
    expect(doc).toContain("## injected heading");
    expect(doc).toContain("No lockout | yet");
    expect(doc).toContain("file_server_01 holds drawings.");
    expect(doc).toContain("not a CMMC certification");
    // POA&M and asset tables repeat their header row on each page.
    expect(doc).toContain("<w:tblHeader/>");
    // Every relationship target exists in the package.
    for (const m of (p["word/_rels/document.xml.rels"] as string).matchAll(/Target="([^"]+)"/g))
      expect(p[`word/${m[1]}`], m[1]).toBeDefined();
  });

  it("is deterministic", () => {
    const md = renderSsp(ssp);
    const a = markdownToDocx(md, { title: "T" });
    const b = markdownToDocx(md, { title: "T" });
    expect(a).toEqual(b);
  });
});
