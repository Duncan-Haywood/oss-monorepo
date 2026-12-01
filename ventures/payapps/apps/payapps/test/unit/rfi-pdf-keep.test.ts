// The RFI PDF keeps the response's "Answered:" line (and the change order line under it) on the
// page of the response's last line, and the "Response" heading with a line of the response, as
// export-pdf-keep.test.ts does for the change order. Each case lengthens the question one line at a
// time, so the response's end is tried at every height on the page.
import type { RfiDto } from "@shared/api/types";
import type { RfiDocument } from "@worker/services/payapps/rfis";
import { rfiPdf } from "@worker/services/export/rfi-export";
import { describe, expect, it } from "vitest";

const H = 792;
/** The RFI's body ends here (FOOTER_TOP - 10); its footer band starts below. */
const BODY_END = H - 48 - 10;
const ANSWERED = "Answered: Dana Ruiz, 2026-03-02";
const PRICED = "Priced by change order CO-004";
const LAST = "Last line of the response.";

const decode = (b: Uint8Array) => new TextDecoder("latin1").decode(b);
function pageRuns(pdf: Uint8Array) {
  return [...decode(pdf).matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) =>
    [...(m[1] ?? "").matchAll(/Tf [\d.-]+ ([\d.-]+) Td \(((?:\\.|[^\\)])*)\) Tj ET/g)].map((t) => ({
      text: t[2] ?? "",
      y: H - Number(t[1]),
    })),
  );
}
const pageOf = (pages: ReturnType<typeof pageRuns>, text: string) =>
  pages.findIndex((p) => p.some((r) => r.text === text));

function doc(questionLines: number, responseLines: number, co: boolean): RfiDocument {
  const rfi: RfiDto = {
    id: "r1",
    number: 3,
    subject: "Ceiling height at corridor 2",
    question: Array.from({ length: questionLines }, (_, i) => `Question line ${i + 1}.`).join("\n"),
    suggestion: null,
    reference: null,
    sentOn: "2026-02-20",
    responseDueOn: "2026-02-27",
    answeredOn: "2026-03-02",
    answer: [
      ...Array.from({ length: responseLines - 1 }, (_, i) => `Response line ${i + 1}.`),
      LAST,
    ].join("\n"),
    answeredBy: "Dana Ruiz",
    costImpact: null,
    timeImpact: null,
    changeOrderId: co ? "co4" : null,
    changeOrderNumber: co ? "CO-004" : null,
    status: "answered",
    daysOutstanding: null,
    daysOverdue: 0,
    needsChangeOrder: false,
    fileCount: 0,
  } as RfiDto;
  return {
    contractor: { name: "Volt Electric" },
    project: {
      name: "Riverside Clinic",
      number: null,
      location: null,
      gcName: "Harbor Builders",
      gcAddress: null,
      gcPmName: null,
      gcPmEmail: null,
      ownerName: null,
      architectName: null,
      isSample: false,
    } as RfiDocument["project"],
    rfi,
    attached: [],
    today: "2026-03-03",
  };
}

describe("RFI PDF keeps the response's end together", () => {
  for (const co of [false, true]) {
    for (const responseLines of [1, 2, 5]) {
      it(`answered line on the last line's page (${responseLines} response line(s), change order: ${co})`, () => {
        for (let q = 1; q <= 110; q++) {
          const pages = pageRuns(rfiPdf(doc(q, responseLines, co)));
          const where = `question lines ${q}`;
          const last = pageOf(pages, LAST);
          expect(last, where).toBeGreaterThanOrEqual(0);
          expect(pageOf(pages, ANSWERED), where).toBe(last);
          if (co) expect(pageOf(pages, PRICED), where).toBe(last);
          // The heading keeps at least one line of the response under it.
          const first = responseLines === 1 ? LAST : "Response line 1.";
          expect(pageOf(pages, "Response"), where).toBe(pageOf(pages, first));
          // Nothing prints in the footer band.
          for (const p of pages)
            for (const r of p)
              if (r.text === ANSWERED || r.text === PRICED || r.text === LAST)
                expect(r.y, where).toBeLessThanOrEqual(BODY_END);
        }
      });
    }
  }
});
