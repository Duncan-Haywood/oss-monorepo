// Writes a Word document (.docx, Office Open XML) from the Markdown this app generates (the System
// Security Plan), with no library. Primes and assessors take an SSP as a Word file they can open,
// mark up and print, not as Markdown, so the SSP tab offers this download beside the Markdown one.
//
// Only the Markdown subset the SSP renderer writes is read: headings (# to ####), "> " notes,
// "- " bullets (two spaces per nesting level), pipe tables with a header row, paragraphs (a single
// line break inside one is kept as a line break), **bold**, _italic_ and backslash escapes (\| \# \\
// and the like, which the renderer uses so a shop's own text cannot forge a heading or a table cell).
// Anything else is printed as the text it is, never dropped. Headings carry Word's built-in heading
// styles, so the navigation pane and an inserted table of contents work. Pure: same input, same bytes.

import { zipStored } from "./zip-write";

export interface DocxOptions {
  /** The document's title (File > Properties) and the running footer. */
  title: string;
  /** Second footer text, e.g. the generated date. */
  footerNote?: string;
}

// ---- inline: **bold**, _italic_, escapes ----

interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
}

const ESCAPABLE = new Set("\\`*_{}[]()#+-.!|>~".split(""));
const isWordChar = (ch: string | undefined) => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);
const isSpace = (ch: string | undefined) => ch === undefined || /\s/.test(ch);

interface Delim {
  pos: number;
  len: number;
  kind: "b" | "i";
  open: boolean;
  close: boolean;
}

/** Splits one block's text into runs. A marker with no partner is printed as written. */
export function inlineRuns(src: string): Run[] {
  // Pass 1: escapes become literal characters (flagged), and candidate markers are found.
  const chars: { ch: string; literal: boolean }[] = [];
  for (let i = 0; i < src.length; i++) {
    const ch = src[i] as string;
    const next = src[i + 1];
    if (ch === "\\" && next !== undefined && ESCAPABLE.has(next)) {
      chars.push({ ch: next, literal: true });
      i++;
    } else chars.push({ ch, literal: false });
  }
  const at = (i: number) => chars[i]?.ch;
  const delims: Delim[] = [];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (!c || c.literal) continue;
    if (c.ch === "*" && at(i + 1) === "*" && !chars[i + 1]?.literal) {
      delims.push({
        pos: i,
        len: 2,
        kind: "b",
        open: !isSpace(at(i + 2)),
        close: !isSpace(at(i - 1)),
      });
      i++;
    } else if (c.ch === "_") {
      delims.push({
        pos: i,
        len: 1,
        kind: "i",
        open: !isWordChar(at(i - 1)) && !isSpace(at(i + 1)),
        close: !isSpace(at(i - 1)) && !isWordChar(at(i + 1)),
      });
    }
  }
  // Pass 2: pair closers with the nearest open marker of the same kind.
  const used = new Set<number>();
  const stack: Delim[] = [];
  for (const d of delims) {
    const openerIdx = d.close ? stack.map((s) => s.kind).lastIndexOf(d.kind) : -1;
    if (openerIdx >= 0) {
      const o = stack[openerIdx] as Delim;
      stack.splice(openerIdx);
      used.add(o.pos).add(d.pos);
      continue;
    }
    if (d.open) stack.push(d);
  }
  // Pass 3: emit runs.
  const runs: Run[] = [];
  let bold = false;
  let italic = false;
  let buf = "";
  const flush = () => {
    if (buf) runs.push({ text: buf, bold, italic });
    buf = "";
  };
  for (let i = 0; i < chars.length; i++) {
    const d = used.has(i) ? delims.find((x) => x.pos === i) : undefined;
    if (d) {
      flush();
      if (d.kind === "b") bold = !bold;
      else italic = !italic;
      i += d.len - 1;
      continue;
    }
    buf += chars[i]?.ch ?? "";
  }
  flush();
  return runs;
}

// ---- blocks ----

export type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "quote"; lines: string[] }
  | { type: "bullet"; depth: number; lines: string[] }
  | { type: "table"; header: string[]; rows: string[][] }
  | { type: "para"; lines: string[] };

/** Splits a table row on unescaped pipes; escapes stay for the inline pass. */
export function tableCells(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i] as string;
    if (ch === "\\" && i + 1 < s.length) {
      cur += ch + s[i + 1];
      i++;
    } else if (ch === "|") {
      cells.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

const isTableSep = (line: string | undefined) =>
  line !== undefined && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);

export function parseBlocks(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] as string;
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      blocks.push({
        type: "heading",
        level: (h[1] as string).length,
        text: (h[2] as string).trim(),
      });
      i++;
      continue;
    }
    if (line.startsWith(">")) {
      const q: string[] = [];
      while (i < lines.length && (lines[i] as string).startsWith(">")) {
        q.push((lines[i] as string).replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "quote", lines: q });
      continue;
    }
    const b = /^(\s*)[-*]\s+(.*)$/.exec(line);
    if (b) {
      const depth = Math.min(3, Math.floor((b[1] as string).length / 2));
      const item = [b[2] as string];
      i++;
      // A following indented line that is not itself a bullet continues the item.
      while (
        i < lines.length &&
        /^\s{2,}\S/.test(lines[i] as string) &&
        !/^\s*[-*]\s+/.test(lines[i] as string)
      ) {
        item.push((lines[i] as string).trim());
        i++;
      }
      blocks.push({ type: "bullet", depth, lines: item });
      continue;
    }
    if (line.trimStart().startsWith("|") && isTableSep(lines[i + 1])) {
      const header = tableCells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && (lines[i] as string).trimStart().startsWith("|")) {
        rows.push(tableCells(lines[i] as string));
        i++;
      }
      blocks.push({ type: "table", header, rows });
      continue;
    }
    const p: string[] = [];
    while (i < lines.length) {
      const l = lines[i] as string;
      if (!l.trim() || /^#{1,6}\s/.test(l) || l.startsWith(">") || /^\s*[-*]\s+/.test(l)) break;
      if (l.trimStart().startsWith("|") && isTableSep(lines[i + 1])) break;
      p.push(l);
      i++;
    }
    blocks.push({ type: "para", lines: p });
  }
  return blocks;
}

// ---- XML ----

// XML 1.0 forbids most control characters; a pasted one would make Word refuse the whole file.
const xmlEsc = (s: string) =>
  s
    // biome-ignore lint/suspicious/noControlCharactersInRegex: removing them is the point
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function runsXml(text: string, extra: { bold?: boolean } = {}): string {
  return inlineRuns(text)
    .map((r) => {
      const props = (r.bold || extra.bold ? "<w:b/>" : "") + (r.italic ? "<w:i/>" : "");
      return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${xmlEsc(r.text)}</w:t></w:r>`;
    })
    .join("");
}

const linesXml = (lines: string[], extra: { bold?: boolean } = {}) =>
  lines.map((l) => runsXml(l, extra)).join("<w:r><w:br/></w:r>");

const para = (style: string | null, body: string, pPrExtra = "") =>
  `<w:p>${style || pPrExtra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${pPrExtra}</w:pPr>` : ""}${body}</w:p>`;

const HEADING_STYLE = ["Title", "Heading1", "Heading2", "Heading3", "Heading4", "Heading4"];

// Letter page, 1-inch margins: 12240 - 2 * 1440 twips of text width.
const TEXT_WIDTH = 9360;

function tableXml(t: { header: string[]; rows: string[][] }): string {
  const cols = Math.max(t.header.length, ...t.rows.map((r) => r.length), 1);
  const w = Math.floor(TEXT_WIDTH / cols);
  const grid = `<w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(cols)}</w:tblGrid>`;
  const cell = (text: string, header: boolean) =>
    `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${header ? '<w:shd w:val="clear" w:color="auto" w:fill="E7E5E4"/>' : ""}</w:tcPr>${para("TableText", runsXml(text, { bold: header }))}</w:tc>`;
  const row = (cells: string[], header: boolean) => {
    const filled = [...cells];
    while (filled.length < cols) filled.push("");
    return `<w:tr>${header ? "<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>" : "<w:trPr><w:cantSplit/></w:trPr>"}${filled
      .slice(0, cols)
      .map((c) => cell(c, header))
      .join("")}</w:tr>`;
  };
  return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${TEXT_WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>${grid}${row(t.header, true)}${t.rows.map((r) => row(r, false)).join("")}</w:tbl>${para(null, "")}`;
}

export function blocksXml(blocks: Block[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case "heading":
          return para(HEADING_STYLE[b.level - 1] ?? "Heading4", runsXml(b.text));
        case "quote":
          return para("Notice", linesXml(b.lines));
        case "bullet":
          return para(
            "ListBullet",
            linesXml(b.lines),
            `<w:numPr><w:ilvl w:val="${b.depth}"/><w:numId w:val="1"/></w:numPr>`,
          );
        case "table":
          return tableXml(b);
        default:
          return para(null, linesXml(b.lines));
      }
    })
    .join("");
}

const NS_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const NS_R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const CONTENT_TYPES = `${XML_DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;

const ROOT_RELS = `${XML_DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;

const DOC_RELS = `${XML_DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`;

const SETTINGS = `${XML_DECL}<w:settings ${NS_W}><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;

const heading = (id: string, name: string, size: number, outline: number, extra = "") =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="${outline === 0 ? 360 : 240}" w:after="80"/><w:outlineLvl w:val="${outline}"/></w:pPr><w:rPr><w:b/><w:color w:val="1C1917"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${extra}</w:rPr></w:style>`;

const STYLES = `${XML_DECL}<w:styles ${NS_W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="240"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="1C1917"/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>${heading("Heading1", "heading 1", 32, 0)}${heading("Heading2", "heading 2", 26, 1)}${heading("Heading3", "heading 3", 23, 2)}${heading("Heading4", "heading 4", 21, 3, '<w:color w:val="44403C"/>')}<w:style w:type="paragraph" w:styleId="Notice"><w:name w:val="Notice"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="A8A29E"/><w:left w:val="single" w:sz="4" w:space="4" w:color="A8A29E"/><w:bottom w:val="single" w:sz="4" w:space="4" w:color="A8A29E"/><w:right w:val="single" w:sz="4" w:space="4" w:color="A8A29E"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F5F5F4"/><w:ind w:left="144" w:right="144"/><w:spacing w:before="120" w:after="240"/></w:pPr><w:rPr><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="40"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="TableText"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:tabs><w:tab w:val="right" w:pos="${TEXT_WIDTH}"/></w:tabs><w:spacing w:after="0"/></w:pPr><w:rPr><w:color w:val="57534E"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="A8A29E"/><w:left w:val="single" w:sz="4" w:space="0" w:color="A8A29E"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="A8A29E"/><w:right w:val="single" w:sz="4" w:space="0" w:color="A8A29E"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="A8A29E"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="A8A29E"/></w:tblBorders></w:tblPr></w:style></w:styles>`;

const bulletLevel = (lvl: number, glyph: string) =>
  `<w:lvl w:ilvl="${lvl}"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="${glyph}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 + lvl * 360}" w:hanging="270"/></w:pPr></w:lvl>`;

const NUMBERING = `${XML_DECL}<w:numbering ${NS_W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${bulletLevel(0, "•")}${bulletLevel(1, "◦")}${bulletLevel(2, "▪")}${bulletLevel(3, "–")}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;

const field = (instr: string, shown: string) =>
  `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${shown}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;

const footerXml = (opts: DocxOptions) => {
  const left = [opts.title, opts.footerNote].filter(Boolean).join(" · ");
  return `${XML_DECL}<w:ftr ${NS_W} ${NS_R}><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEsc(left)}</w:t></w:r><w:r><w:tab/><w:t xml:space="preserve">Page </w:t></w:r>${field("PAGE", "1")}<w:r><w:t xml:space="preserve"> of </w:t></w:r>${field("NUMPAGES", "1")}</w:p></w:ftr>`;
};

const coreXml = (title: string) =>
  `${XML_DECL}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlEsc(title)}</dc:title><dc:creator>CMMC Workspace</dc:creator></cp:coreProperties>`;

export function documentXml(md: string): string {
  const body = blocksXml(parseBlocks(md));
  const sect = `<w:sectPr><w:footerReference w:type="default" r:id="rId4"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="576" w:gutter="0"/></w:sectPr>`;
  return `${XML_DECL}<w:document ${NS_W} ${NS_R}><w:body>${body}${sect}</w:body></w:document>`;
}

/** The .docx bytes for a Markdown document of the subset above. */
export function markdownToDocx(md: string, opts: DocxOptions): Uint8Array {
  return zipStored([
    { name: "[Content_Types].xml", data: CONTENT_TYPES },
    { name: "_rels/.rels", data: ROOT_RELS },
    { name: "docProps/core.xml", data: coreXml(opts.title) },
    { name: "word/document.xml", data: documentXml(md) },
    { name: "word/_rels/document.xml.rels", data: DOC_RELS },
    { name: "word/styles.xml", data: STYLES },
    { name: "word/numbering.xml", data: NUMBERING },
    { name: "word/settings.xml", data: SETTINGS },
    { name: "word/footer1.xml", data: footerXml(opts) },
  ]);
}

export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
