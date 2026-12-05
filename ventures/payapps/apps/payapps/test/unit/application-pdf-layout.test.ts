// Layout invariants of the pay application PDF, checked on every text run and box the writer draws:
// nothing leaves the page, no two text runs print over each other, and no two outlined boxes cut
// across one another. A mis-typed coordinate (a "-" for a "+", a "/" for a "*") breaks one of these
// even when every word is still in the file, which is all the string checks in exports.test.ts see.
// Found by the red-team run of 2026-12-03: 7 of 8 layout mutants of application-pdf.ts escaped.
import { certificateGapNote, lineRatesNote } from "@shared/payapp-math";
import { applicationPdf } from "@worker/services/export/application-pdf";
import { toPdfText } from "@worker/services/export/pdf";
import { describe, expect, it } from "vitest";
import { sampleDocument } from "./fixtures";
import { layoutProblems, pdfLayout } from "./pdf-layout";

const layout = (data: ReturnType<typeof sampleDocument>) => pdfLayout(() => applicationPdf(data));

/** The variants that change page 1's height: notary block, certificate gap note, own-rate note. */
function variants() {
  const plain = sampleDocument({ lines: 30 });
  const tall = sampleDocument({ lines: 30 });
  tall.project.notaryBlock = true;
  tall.project.architectName = "Example Architects";
  tall.computed.summary.lineRates = [
    { sovLineId: "L1", itemNumber: "1", retainagePctBps: 500 },
    { sovLineId: "L2", itemNumber: "2", retainagePctBps: 0 },
  ];
  const gap = sampleDocument();
  gap.computed.summary.previousCertificateGapCents = -123_456;
  return { plain, tall, gap };
}

describe("pay application PDF layout", () => {
  for (const [name, data] of Object.entries(variants())) {
    it(`keeps every text run on the page, apart, and no box across another (${name})`, () => {
      const l = layout(data);
      expect(l.texts.length).toBeGreaterThan(50);
      expect(layoutProblems(l)).toEqual([]);
    });
  }

  it("prints the whole certificate gap and own-rate notes, every wrapped line of them", () => {
    const { gap, tall } = variants();
    const gapNote = certificateGapNote(gap.computed.summary.previousCertificateGapCents);
    const own = lineRatesNote(tall.computed.summary.lineRates);
    expect(gapNote).toBeTruthy();
    expect(own).toBeTruthy();
    for (const [data, note] of [
      [gap, gapNote],
      [tall, `Lines 5a and 5b: these lines are held at their own retainage rate instead: ${own}.`],
    ] as const) {
      const { texts } = layout(data);
      // The notes are the 7.5-point lines of page 1.
      const small = texts.filter(
        (t) => t.page === texts[0]?.page && Math.abs(t.y1 - t.y0 - 6.75) < 0.01,
      );
      const printed = small.map((t) => t.text).join(" ");
      for (const word of toPdfText(note ?? "").split(/\s+/)) expect(printed).toContain(word);
    }
  });

  it("lines up each header column's labels on one left edge", () => {
    const { texts } = layout(variants().plain);
    const x = (label: string) => texts.find((t) => t.text === label)?.x0;
    const columns = [
      ["To (general contractor)", "Project", "Architect / engineer"],
      ["From (contractor)", "Owner", "Contract date"],
      ["Application no.", "Period", "Application date"],
    ];
    for (const col of columns) {
      const xs = col.map(x);
      expect(
        xs.every((v) => v !== undefined),
        col.join(", "),
      ).toBe(true);
      expect(new Set(xs).size, col.join(", ")).toBe(1);
    }
  });
});
