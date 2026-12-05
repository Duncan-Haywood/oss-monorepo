// The change order and pay application PDFs keep what a reader takes as one piece together, as the
// waiver PDFs do (waiver-pdf-keep.test.ts): the change order's line table ends with its total on
// the same page and above the footer band, the "Based on RFI" heading never sits alone at the foot
// of a page, and a continuation sheet never starts a page with a line's quantity row. Each case
// pushes the piece down the page one step at a time, so every break point is tried.
import type { ChangeOrderRequestData } from "@shared/change-order-request";
import { continuationChunks } from "@worker/services/export/application-pdf";
import { changeOrderPdf } from "@worker/services/export/change-order-pdf";
import { describe, expect, it } from "vitest";

const H = 792;
/** The change order's body ends here (FOOTER_TOP - 10); its footer band starts below 756. */
const BODY_END = H - 48 - 10;

const decode = (b: Uint8Array) => new TextDecoder("latin1").decode(b);
/** Each page's text runs, with the baseline measured from the top of the page. */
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

function data(lines: number, descriptionWords: number, rfis = 0): ChangeOrderRequestData {
  return {
    contractor: { name: "Volt Electric" },
    project: {
      name: "Riverside Clinic",
      number: "RC-12",
      location: "Tucson, AZ",
      gcName: "Harbor Builders",
      gcAddress: null,
      ownerName: null,
      contractDate: "2026-03-01",
    } as ChangeOrderRequestData["project"],
    changeOrder: {
      number: "7",
      description: Array.from({ length: descriptionWords }, (_, i) => `word${i}`).join(" ") || "x",
      status: "pending",
      approvedOn: null,
      submittedOn: null,
      scheduleDays: 3,
    },
    date: "2026-12-01",
    lines: Array.from({ length: lines }, (_, i) => ({
      itemNumber: `CO7-${i + 1}`,
      description: `Line ${i + 1}`,
      newLine: true,
      amountCents: 10_000,
    })) as ChangeOrderRequestData["lines"],
    totalCents: lines * 10_000,
    backup: [],
    rfis: Array.from({ length: rfis }, (_, i) => ({
      label: `RFI ${String(i + 1).padStart(3, "0")}`,
      subject: `Subject ${i + 1}`,
      answeredOn: "2026-11-01",
      answeredBy: null,
      answer: "Move it.",
    })) as ChangeOrderRequestData["rfis"],
    contract: {
      originalCents: 1_000_000,
      approvedChangesCents: 0,
      beforeCents: 1_000_000,
      afterCents: 1_000_000 + lines * 10_000,
      otherPendingCents: 0,
      otherPendingCount: 0,
    },
  };
}

describe("change order PDF keeps pieces together", () => {
  it("prints the total on the last line's page and above the footer band, wherever the table ends", () => {
    let pushed = 0;
    for (let n = 1; n <= 70; n++) {
      const pages = pageRuns(changeOrderPdf(data(n, 0)));
      const last = pageOf(pages, `Line ${n}`);
      const total = pageOf(pages, "Total of this change order");
      expect(total, `lines ${n}`).toBe(last);
      const y = pages[total]?.find((r) => r.text === "Total of this change order")?.y ?? 0;
      expect(y, `lines ${n}`).toBeLessThanOrEqual(BODY_END);
      if (last > 0 && pageOf(pages, `Line ${n - 1}`) < last) pushed++;
    }
    // At least one table length moved its last line to the next page to keep the total with it.
    expect(pushed).toBeGreaterThan(0);
  });

  it("prints no body text in the footer band", () => {
    for (let n = 1; n <= 70; n++) {
      for (const run of pageRuns(changeOrderPdf(data(n, 40, 2))).flat()) {
        if (run.y > BODY_END) expect(run.y, `lines ${n}: ${run.text}`).toBeGreaterThan(756);
      }
    }
  });

  it("keeps the Based on RFI heading with the first RFI, wherever it falls", () => {
    let moved = 0;
    // About 12 words a line: 0 to 560 words walks the heading across the whole first page.
    for (let w = 0; w <= 560; w += 4) {
      const pages = pageRuns(changeOrderPdf(data(2, w, 2)));
      const heading = pageOf(pages, "Based on RFIs");
      expect(heading, `words ${w}`).toBe(pageOf(pages, "RFI 001: Subject 1"));
      expect(pageOf(pages, "Answered 2026-11-01."), `words ${w}`).toBe(heading);
      if (heading > 0 && pages[0]?.some((r) => r.text.startsWith("word"))) moved++;
    }
    expect(moved).toBeGreaterThan(0);
  });
});

describe("continuation sheet pages", () => {
  const isSub = (r: string) => r.startsWith("q");
  it("never starts a page with a line's quantity row", () => {
    for (let n = 1; n <= 80; n++) {
      // Every third line is a unit-price line with a quantity row under it.
      const rows: string[] = [];
      for (let i = 0; i < n; i++) {
        rows.push(`L${i}`);
        if (i % 3 === 0) rows.push(`q${i}`);
      }
      const chunks = continuationChunks(rows, 27, isSub);
      expect(chunks.flat(), `lines ${n}`).toEqual(rows);
      for (const c of chunks) {
        expect(c.length).toBeLessThanOrEqual(27);
        expect(isSub(c[0] ?? ""), `lines ${n}`).toBe(false);
      }
    }
  });

  it("keeps one empty page for an empty schedule and fills full pages otherwise", () => {
    expect(continuationChunks([], 27, isSub)).toEqual([[]]);
    const rows = Array.from({ length: 54 }, (_, i) => `L${i}`);
    expect(continuationChunks(rows, 27, isSub).map((c) => c.length)).toEqual([27, 27]);
    // A page that would end between L26 and its quantities ends one row early.
    const withSub = [...rows.slice(0, 27), "q26", ...rows.slice(27)];
    expect(continuationChunks(withSub, 27, isSub).map((c) => c.length)).toEqual([26, 27, 2]);
  });
});
