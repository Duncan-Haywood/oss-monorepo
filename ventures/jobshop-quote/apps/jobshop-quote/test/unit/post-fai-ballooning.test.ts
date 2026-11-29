// The customer post docs/posts/2026-11-29-balloon-a-drawing-for-as9102-first-article.md quotes what
// the app drafts, balloons and judges on the test bracket drawing (test/fixtures/pdf/
// bracket-drawing-chrome.pdf). This test runs the same code on the same file and checks every figure
// the post prints, so the post cannot drift from what the app does. Change the post with the test.
import { readFileSync } from "node:fs";
import { balloonDrawing } from "@shared/fai-balloons";
import { draftCharacteristics } from "@shared/fai-characteristics";
import { judge } from "@shared/fai-results";
import { extractPdfText } from "@shared/pdf-text";
import { describe, expect, it } from "vitest";

const pdf = new Uint8Array(
  readFileSync(new URL("../fixtures/pdf/bracket-drawing-chrome.pdf", import.meta.url)),
);

describe("the ballooning post's bracket drawing", () => {
  it("drafts the 13 rows the post's table lists, under 10 balloons, none unplaced", async () => {
    const text = (await extractPdfText(pdf)) ?? "";
    const draft = draftCharacteristics(text);
    expect(
      draft.characteristics.map((c) => [c.no, c.kind, c.requirement, c.lower, c.upper, c.record]),
    ).toEqual([
      ["1", "dimension", "4.000 ±.005", 3.995, 4.005, "value"],
      ["2", "dimension", "2.200 ±.005", 2.195, 2.205, "value"],
      ["3.1", "dimension", "4X Ø.201 +.003/-.000", 0.201, 0.204, "value"],
      ["3.2", "dimension", "4X Ø.201 +.003/-.000", 0.201, 0.204, "value"],
      ["3.3", "dimension", "4X Ø.201 +.003/-.000", 0.201, 0.204, "value"],
      ["3.4", "dimension", "4X Ø.201 +.003/-.000", 0.201, 0.204, "value"],
      ["4", "gdt", "POSITION Ø.010 A B C", 0, 0.01, "value"],
      ["5", "surface", "Ra 63", null, 63, "value"],
      ["6", "thread", "1/4-20 UNC-2B", null, null, "accept/reject"],
      ["7", "note", "Note 1: BREAK SHARP EDGES .010 MAX", null, null, "accept/reject"],
      ["8", "note", "Note 2: DEBURR ALL HOLES", null, null, "accept/reject"],
      ["9", "material", "MATERIAL: 6061-T6 ALUMINUM", null, null, "accept/reject"],
      ["10", "material", "FINISH: CLEAR ANODIZE", null, null, "accept/reject"],
    ]);
    // The title block's general tolerance is shown, never listed as a row.
    expect(draft.general.map((g) => g.text)).toEqual(["UNLESS OTHERWISE SPECIFIED: .XXX ±.005"]);
    const res = await balloonDrawing(pdf, text);
    expect(res?.placements.map((p) => p.label)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
    ]);
    expect(res?.unplaced).toEqual([]);
    // Two balloons had to step clear of the text around them and got a leader back: 8 and 10.
    expect(res?.placements.filter((p) => p.leader).map((p) => p.label)).toEqual(["8", "10"]);
  });

  it("judges the post's example readings with the reasons it quotes", () => {
    const dim = { lower: 3.995, upper: 4.005, record: "value" as const, unit: "in" };
    const hole = { lower: 0.201, upper: 0.204, record: "value" as const, unit: "in" };
    const thread = { lower: null, upper: null, record: "accept/reject" as const, unit: null };
    expect(judge(dim, { result: "4.0021" } as never)).toEqual({ verdict: "accept", reason: null });
    expect(judge(dim, { result: "4.001, 4.003, 4.007" } as never)).toEqual({
      verdict: "reject",
      reason: "4.007 is over the upper limit 4.005 in; enter a nonconformance number",
    });
    expect(judge(hole, { result: ".2045" } as never)).toEqual({
      verdict: "reject",
      reason: "0.2045 is over the upper limit 0.204 in; enter a nonconformance number",
    });
    expect(judge(hole, { result: ".2045", ncr: "NCR-0412" } as never).reason).toBe(
      "0.2045 is over the upper limit 0.204 in",
    );
    expect(judge(dim, { result: "ok" } as never).reason).toBe(
      "accepted by the inspector; the limits were not checked",
    );
    expect(judge(thread, { result: "4.003" } as never).reason).toBe(
      "write accept or reject (this row is checked, not measured)",
    );
    expect(judge(thread, { result: "go" } as never).verdict).toBe("accept");
  });
});
