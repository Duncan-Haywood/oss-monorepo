// First article balloons: placed beside each characteristic of a real Chromium-printed drawing
// (test/fixtures/pdf/bracket-drawing-chrome.pdf), numbered as the Form 3 draft numbers them, and
// appended as a valid incremental update (classic xref table, and a cross-reference stream).
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  addedKeyUsable,
  balloonDrawing,
  balloonPdf,
  balloonStream,
  matchKey,
  placeBalloons,
  withoutKey,
} from "./fai-balloons";
import { draftCharacteristics } from "./fai-characteristics";
import { latin1 } from "./pdf-pages";
import { extractPdfText, readPdfLayout } from "./pdf-text";

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../../test/fixtures/pdf/${name}`, import.meta.url)));
const bytes = (s: string) => new Uint8Array(Buffer.from(s, "latin1"));

/** Every entry of the update's xref table points at "num gen obj". */
function checkClassicXref(pdf: Uint8Array) {
  const text = latin1(pdf);
  const at = Number([...text.matchAll(/startxref\s+(\d+)/g)].at(-1)?.[1]);
  expect(text.slice(at, at + 4)).toBe("xref");
  const table = text.slice(at, text.indexOf("trailer", at));
  const entries = [...table.matchAll(/(\d+) 1\n(\d{10}) (\d{5}) n\r\n/g)];
  expect(entries.length).toBeGreaterThan(0);
  for (const [, num, off, gen] of entries) {
    expect(text.slice(Number(off), Number(off) + 20)).toMatch(
      new RegExp(`^${num} ${Number(gen)} obj\\n`),
    );
  }
  return text;
}

describe("matchKey", () => {
  it("matches the characteristic reader's sign rules without spaces or case", () => {
    expect(matchKey("1.250 +/- .005")).toBe("1.250±.005");
    expect(matchKey("⌀.010 – a")).toBe("Ø.010-A");
  });
});

describe("balloonDrawing on a Chromium-printed drawing", () => {
  it("puts one balloon per characteristic beside its text, numbered like the Form 3 draft", async () => {
    const pdf = fixture("bracket-drawing-chrome.pdf");
    const text = (await extractPdfText(pdf)) ?? "";
    const draft = draftCharacteristics(text);
    const res = await balloonDrawing(pdf, text);
    expect(res).not.toBeNull();
    if (!res) return;
    // 4X makes rows 3.1-3.4 and one balloon "3".
    expect(draft.characteristics.filter((c) => c.no.startsWith("3.")).length).toBe(4);
    const bases = [...new Set(draft.characteristics.map((c) => c.no.split(".")[0]))];
    expect(res.placements.map((p) => p.label)).toEqual(bases);
    expect(res.unplaced).toEqual([]);
    const at = (label: string) => res.placements.find((p) => p.label === label);
    const layout = await readPdfLayout(pdf);
    const run = (s: string) => layout?.runs.find((r) => r.text.startsWith(s));
    // "4.000 ±.005" (balloon 1): left of the text's start, on its line.
    const dim = run("4.000");
    const b1 = at("1");
    expect(b1 && dim && b1.x < dim.x0 && dim.x0 - b1.x < 15).toBe(true);
    expect(b1 && dim && Math.abs(b1.y - dim.y0) < 6).toBe(true);
    // The vertical "2.200 ±.005" reads bottom to top: its balloon is below the text's start.
    const vert = run("2.200");
    const b2 = at("2");
    expect(vert?.upX).toBeCloseTo(-1);
    expect(b2 && vert && Math.abs(b2.x - vert.x0) < 6 && b2.y < vert.y0).toBe(true);
    // A note's balloon sits before its number, not on it.
    const note = run("1. BREAK");
    const noteBalloon = res.placements.find(
      (p) => note && Math.abs(p.y - note.y0) < 8 && p.x < note.x0,
    );
    expect(noteBalloon).toBeTruthy();
    // No two balloons overlap.
    for (const a of res.placements)
      for (const b of res.placements)
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r);
  });

  it("appends an incremental update: original bytes untouched, xref valid, page wraps its contents", async () => {
    const pdf = fixture("bracket-drawing-chrome.pdf");
    const res = await balloonDrawing(pdf, (await extractPdfText(pdf)) ?? "");
    if (!res) throw new Error("no result");
    expect(Buffer.from(res.pdf.subarray(0, pdf.length)).equals(Buffer.from(pdf))).toBe(true);
    const text = checkClassicXref(res.pdf);
    const prev = /startxref\s+(\d+)/.exec(latin1(pdf).slice(-64))?.[1];
    expect(text.slice(pdf.length)).toContain(`/Prev ${prev}`);
    // The new page revision: q-stream, the original streams, then the balloons.
    const layout = await readPdfLayout(res.pdf);
    const page = layout?.objects.get(layout.pages[0]?.num ?? -1)?.body ?? "";
    const refs = [...(/\/Contents\s*\[([^\]]*)\]/.exec(page)?.[1]?.matchAll(/(\d+) \d+ R/g) ?? [])];
    expect(refs.length).toBeGreaterThanOrEqual(3);
    // The text still reads the same after the update.
    expect(await extractPdfText(res.pdf)).toBe(await extractPdfText(pdf));
  });

  it("refuses a file that is not a PDF, and returns no placements when nothing matches", async () => {
    expect(await balloonDrawing(bytes("not a pdf"), "1.000 ±.005")).toBeNull();
    const pdf = fixture("drawing-1-chrome.pdf");
    const res = await balloonDrawing(pdf, "1.000 ±.005");
    expect(res?.placements).toEqual([]);
    expect(res?.unplaced).toEqual(["1"]);
    expect(res?.pdf).toBe(pdf);
  });
});

/** A one-page PDF 1.5 whose page sits in a compressed object stream and whose xref is a stream. */
function xrefStreamPdf(rotate = 0) {
  const content = "BT /F1 10 Tf 100 300 Td (1.250 +/-.005) Tj ET";
  const page = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792]${rotate ? ` /Rotate ${rotate}` : ""} /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  // Object stream 6 holds objects 1, 2, 3 (the page) and 5 (the font).
  const packed = [objs[0], objs[1], page, objs[2]] as string[];
  const nums = [1, 2, 3, 5];
  let header = "";
  let body = "";
  packed.forEach((o, i) => {
    header += `${nums[i]} ${body.length} `;
    body += `${o}\n`;
  });
  const objstm = deflateSync(Buffer.from(header + body, "latin1"));
  let out = "%PDF-1.5\n";
  const off4 = out.length;
  out += `4 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`;
  const off6 = out.length;
  out += `6 0 obj\n<< /Type /ObjStm /N 4 /First ${header.length} /Length ${objstm.length} /Filter /FlateDecode >>\nstream\n`;
  const head = Buffer.from(out, "latin1");
  const mid = Buffer.from("\nendstream\nendobj\n", "latin1");
  const off7 = head.length + objstm.length + mid.length;
  // Entries 0-7, W [1 2 1]: type, offset or object stream number, generation or index.
  const row = (t: number, a: number, b: number) => [t, (a >> 8) & 0xff, a & 0xff, b];
  const xref = Buffer.from([
    ...row(0, 0, 255),
    ...row(2, 6, 0),
    ...row(2, 6, 1),
    ...row(2, 6, 2),
    ...row(1, off4, 0),
    ...row(2, 6, 3),
    ...row(1, off6, 0),
    ...row(1, off7, 0),
  ]);
  const xhead = Buffer.from(
    `7 0 obj\n<< /Type /XRef /Size 8 /W [1 2 1] /Root 1 0 R /Length ${xref.length} >>\nstream\n`,
    "latin1",
  );
  const xtail = Buffer.from(`\nendstream\nendobj\nstartxref\n${off7}\n%%EOF\n`, "latin1");
  return new Uint8Array(Buffer.concat([head, objstm, mid, xhead, xref, xtail]));
}

describe("balloonPdf on a PDF 1.5 file (object streams, cross-reference stream)", () => {
  it("writes the update as a cross-reference stream whose offsets point at the new objects", async () => {
    const pdf = xrefStreamPdf();
    const res = await balloonPdf(pdf, draftCharacteristics("1.250 ±.005"));
    if (!res) throw new Error("no result");
    expect(res.placements.map((p) => p.label)).toEqual(["1"]);
    const text = latin1(res.pdf);
    const at = Number([...text.matchAll(/startxref\s+(\d+)/g)].at(-1)?.[1]);
    const dict = text.slice(at, text.indexOf("stream", at));
    expect(dict).toMatch(
      /^10 0 obj\n<< \/Type \/XRef \/Size 11 \/Root 1 0 R \/Prev \d+ \/Index \[/,
    );
    const index = (/\/Index \[([^\]]*)\]/.exec(dict)?.[1] ?? "").split(" ").map(Number);
    const raw = res.pdf.subarray(text.indexOf("stream\n", at) + 7);
    for (let i = 0; i < index.length / 2; i++) {
      const num = index[2 * i] as number;
      const e = raw.subarray(7 * i, 7 * i + 7);
      expect(e[0]).toBe(1);
      const off =
        ((e[1] as number) << 24) |
        ((e[2] as number) << 16) |
        ((e[3] as number) << 8) |
        (e[4] as number);
      expect(text.slice(off, off + 12)).toMatch(new RegExp(`^${num} 0 obj\\n`));
    }
    // Page 3 now lives as a plain object in the update, with the wrapped contents.
    expect(text.slice(pdf.length)).toMatch(
      /3 0 obj\n<< \/Type \/Page [\s\S]*\/Contents \[8 0 R 4 0 R 9 0 R\]/,
    );
  });

  it("draws upright on a page shown rotated", async () => {
    const res = await balloonPdf(xrefStreamPdf(90), draftCharacteristics("1.250 ±.005"));
    if (!res) throw new Error("no result");
    expect(latin1(res.pdf.subarray(xrefStreamPdf(90).length))).toMatch(
      /q 0 1 -1 0 [\d.]+ [\d.]+ cm/,
    );
  });
});

describe("balloonStream", () => {
  it("draws a circle and stroked digits for each label, nothing for other characters", () => {
    const s = balloonStream([{ label: "12", page: 0, x: 100, y: 200, r: 8, zone: null }], 0);
    expect(s).toMatch(/^q 1 0 0 1 100 200 cm/);
    // One circle (four Bézier arcs, filled and stroked) for the two digits.
    expect((s.match(/ c(?= )/g) ?? []).length).toBe(4);
    expect((s.match(/ c B/g) ?? []).length).toBe(1);
    expect(s).toContain("S Q");
  });

  // The digit strokes, as [x, y] points in the balloon's own frame (after its `cm`).
  const strokePoints = (s: string) =>
    s
      .split("\n")
      .filter((l) => / l$/.test(l) && !/ c /.test(l) && !/ w /.test(l))
      .map((l) =>
        [...l.matchAll(/(-?[\d.]+) (-?[\d.]+) [ml]/g)].map(
          (m) => [Number(m[1]), Number(m[2])] as const,
        ),
      );

  it("draws every digit inside its own cell, and every label inside its circle", () => {
    const r = 10;
    for (const label of ["0123456789", "7", "42", "123", "1234"]) {
      const s = balloonStream([{ label, page: 0, x: 0, y: 0, r, zone: null }], 0);
      const polys = strokePoints(s);
      expect(polys.length).toBeGreaterThanOrEqual(label.length);
      const h = Math.min(r, (1.5 * r) / (0.6 + 0.75 * (label.length - 1)));
      for (const pts of polys) {
        for (const [x, y] of pts) {
          expect(Math.abs(y)).toBeLessThanOrEqual(h / 2 + 0.001);
          if (label.length <= 4) expect(Math.hypot(x, y)).toBeLessThan(r);
        }
      }
    }
    // Each digit stays in a 0.6 x 1 cell of the height, cells 0.75 apart.
    const label = "0123456789";
    const h = (1.5 * r) / (0.6 + 0.75 * 9);
    const x0 = -(0.6 * h + 0.75 * h * 9) / 2;
    const s = balloonStream([{ label, page: 0, x: 0, y: 0, r, zone: null }], 0);
    for (const pts of strokePoints(s)) {
      const cell = Math.floor(((pts[0]?.[0] ?? 0) - x0 + 0.001) / (0.75 * h));
      for (const [x, y] of pts) {
        expect(x).toBeGreaterThanOrEqual(x0 + cell * 0.75 * h - 0.001);
        expect(x).toBeLessThanOrEqual(x0 + cell * 0.75 * h + 0.6 * h + 0.001);
        expect(y).toBeGreaterThanOrEqual(-h / 2 - 0.001);
        expect(y).toBeLessThanOrEqual(h / 2 + 0.001);
      }
    }
  });
});

// What the inspector said on the first article screen: rows the draft missed get a balloon where
// their text is found; rows marked "not a characteristic" get none, and the rest keep their places.
describe("placeBalloons with the inspector's rows", () => {
  const setup = async () => {
    const pdf = fixture("bracket-drawing-chrome.pdf");
    const layout = await readPdfLayout(pdf);
    if (!layout) throw new Error("no layout");
    const draft = draftCharacteristics((await extractPdfText(pdf)) ?? "");
    return { layout, draft, plain: placeBalloons(layout, draft) };
  };

  it("drafts and balloons the surface finish printed on the position frame's baseline", async () => {
    const { layout, draft, plain } = await setup();
    // "Ra 63" shares the frame's baseline 160 pt to its left; the text reader splits the two, so the
    // frame keeps datum C and the finish is row 5.
    const rows = draft.characteristics.map((c) => `${c.no} ${c.requirement}`);
    expect(rows).toContain("4 POSITION Ø.010 A B C");
    expect(rows).toContain("5 Ra 63");
    const b4 = plain.placements.find((p) => p.label === "4");
    const b5 = plain.placements.find((p) => p.label === "5");
    const ra = layout.runs.find((r) => r.text.startsWith("Ra 63"));
    // Balloon 5 is beside "Ra 63", on its line, not on the frame's.
    expect(b5 && ra && b5.x < ra.x0 && ra.x0 - b5.x < 15 && Math.abs(b5.y - ra.y0) < 6).toBe(true);
    expect(b4 && b5 && Math.abs(b5.x - b4.x) > b5.r + b4.r).toBe(true);
  });

  it("balloons an added row where its text is printed, the drafted balloons unmoved", async () => {
    const { layout, draft, plain } = await setup();
    // A row the draft does not list (the title block's drawing number, standing in for a missed one).
    const res = placeBalloons(layout, draft, { added: [{ no: "11", requirement: "BRK-2001" }] });
    expect(res.unplaced).toEqual([]);
    const b11 = res.placements.find((p) => p.label === "11");
    const dwg = layout.runs.find((r) => r.text.startsWith("DWG NO"));
    expect(b11 && dwg && Math.abs(b11.y - dwg.y0) < 6).toBe(true);
    for (const o of res.placements)
      if (o !== b11 && b11)
        expect(Math.hypot(o.x - b11.x, o.y - b11.y)).toBeGreaterThanOrEqual(o.r + b11.r);
    expect(res.placements.filter((p) => p.label !== "11")).toEqual(plain.placements);
  });

  it("never puts an added row on a place a drafted row already took, nor on too short a text", async () => {
    const { layout, draft, plain } = await setup();
    const res = placeBalloons(layout, draft, {
      added: [
        { no: "11", requirement: "4.000 ±.005" }, // row 1's text, which appears once
        { no: "12", requirement: "A" }, // would land on any A
        { no: "13", requirement: "CHAMFER" }, // not on the drawing
      ],
    });
    expect(res.unplaced).toEqual(["11", "12", "13"]);
    expect(res.placements).toEqual(plain.placements);
    expect(addedKeyUsable(matchKey(".01"))).toBe(true);
    expect(addedKeyUsable(matchKey("THRU"))).toBe(false);
    expect(addedKeyUsable(matchKey("DEBURR"))).toBe(true);
  });

  it("draws no balloon for a row marked not a characteristic; a repeat keeps its balloon until every row is", async () => {
    const { layout, draft, plain } = await setup();
    const labels = (skip: string[]) =>
      placeBalloons(layout, draft, { skip: new Set(skip) }).placements.map((p) => p.label);
    expect(labels(["5"])).toEqual(["1", "2", "3", "4", "6", "7", "8", "9", "10"]);
    expect(labels(["3.2"])).toContain("3");
    expect(labels(["3.1", "3.2", "3.3", "3.4"])).not.toContain("3");
    // The others stay exactly where they were.
    const res = placeBalloons(layout, draft, { skip: new Set(["5"]) });
    expect(res.placements).toEqual(plain.placements.filter((p) => p.label !== "5"));
    expect(res.unplaced).toEqual([]);
  });

  it("balloons the added row in the PDF itself", async () => {
    const pdf = fixture("bracket-drawing-chrome.pdf");
    const draft = draftCharacteristics((await extractPdfText(pdf)) ?? "");
    const res = await balloonPdf(pdf, draft, {
      added: [{ no: "11", requirement: "BRK-2001" }],
      skip: new Set(["7"]),
    });
    expect(res?.placements.map((p) => p.label)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "8",
      "9",
      "10",
      "11",
    ]);
  });
});

describe("the ballooned file's title", () => {
  const titleOf = (pdf: Uint8Array) => {
    const text = latin1(pdf);
    const tail = text.slice(text.lastIndexOf("startxref") - 400);
    const ref = [...tail.matchAll(/\/Info (\d+) (\d+) R/g)].at(-1);
    if (!ref) return null;
    const obj = [
      ...text.matchAll(
        new RegExp(`(?:^|\\n)${ref[1]} ${ref[2]} obj\\n(<<[\\s\\S]*?>>)\\nendobj`, "g"),
      ),
    ].at(-1)?.[1];
    return obj ?? null;
  };
  const decode = (hex: string) =>
    String.fromCharCode(...(hex.slice(4).match(/.{4}/g) ?? []).map((h) => Number.parseInt(h, 16)));

  it("names the parts in a new Info title and keeps the drawing's other Info entries", async () => {
    const pdf = fixture("bracket-drawing-chrome.pdf");
    const res = await balloonDrawing(pdf, (await extractPdfText(pdf)) ?? "", {
      title: "BRK-1001 - first article balloons, S/N 101, (S/N) 102\\",
    });
    if (!res) throw new Error("no result");
    checkClassicXref(res.pdf);
    const info = titleOf(res.pdf) ?? "";
    const hex = /\/Title <(FEFF[0-9A-F]*)>/.exec(info)?.[1] ?? "";
    expect(decode(hex)).toBe("BRK-1001 - first article balloons, S/N 101, (S/N) 102\\");
    // One title only, and the original Info's other entries (Chromium writes a Creator) kept.
    expect(info.match(/\/Title/g)?.length).toBe(1);
    const original = latin1(pdf);
    if (/\/Creator/.test(original)) expect(info).toContain("/Creator");
    // The text still reads the same.
    expect(await extractPdfText(res.pdf)).toBe(await extractPdfText(pdf));
  });

  it("writes a title on a cross-reference-stream file with no Info of its own", async () => {
    const res = await balloonPdf(xrefStreamPdf(), draftCharacteristics("1.250 ±.005"), {
      title: "Ä part",
    });
    if (!res) throw new Error("no result");
    const text = latin1(res.pdf);
    const at = Number([...text.matchAll(/startxref\s+(\d+)/g)].at(-1)?.[1]);
    const ref = /\/Info (\d+) 0 R/.exec(text.slice(at, at + 200))?.[1];
    expect(ref).toBeDefined();
    expect(text).toMatch(new RegExp(`${ref} 0 obj\\n<< /Title <FEFF00C400200070006100720074> >>`));
  });

  it("leaves the Info alone with no title asked for", async () => {
    const pdf = fixture("bracket-drawing-chrome.pdf");
    const res = await balloonDrawing(pdf, (await extractPdfText(pdf)) ?? "");
    if (!res) throw new Error("no result");
    expect(latin1(res.pdf).slice(pdf.length)).not.toContain("/Title");
  });
});

describe("withoutKey", () => {
  it("removes one top-level entry whatever its value, nested and escaped parentheses included", () => {
    expect(withoutKey("/Title (a (b) \\) c) /Author (x)", "Title").trim()).toBe("/Author (x)");
    expect(withoutKey("/A <</Title (in)>> /Title <FEFF0041> /B 1 0 R", "Title")).toBe(
      "/A <</Title (in)>>  /B 1 0 R",
    );
    expect(withoutKey("/Author (x)", "Title")).toBe("/Author (x)");
  });
});
