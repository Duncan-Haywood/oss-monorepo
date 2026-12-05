// Form 8995 lines 2, 3, 4 and 16 under the Schedule C worksheet (services/books/qbi-carryforward.ts,
// `form8995Figures`). Each expected figure is worked by hand in the comment beside it.
import { form8995Figures } from "@worker/services/books/qbi-carryforward";
import { describe, expect, it } from "vitest";

const byLine = (f: ReturnType<typeof form8995Figures>) =>
  Object.fromEntries(f.lines.map((l) => [l.line, l]));

describe("form8995Figures", () => {
  it("takes a loss carried in off this year's QBI", () => {
    // QBI $18,587 less $3,000 carried in = $15,587 on line 4; nothing left for line 16.
    const l = byLine(
      form8995Figures({
        year: 2026,
        qbiCents: 1_858_700,
        carryInCents: 300_000,
        source: "books",
        savedFigures: true,
        carryNote: "A qualified business loss of $3,000.00 carries into 2026",
      }),
    );
    expect(l["2"]?.amountCents).toBe(1_858_700);
    expect(l["3"]?.amountCents).toBe(-300_000);
    expect(l["3"]?.note).toMatch(/carries into 2026/);
    expect(l["4"]?.amountCents).toBe(1_558_700);
    expect(l["16"]?.amountCents).toBe(0);
    expect(l["16"]?.note).toBeUndefined();
  });

  it("carries a loss year's loss, plus what came in, to next year", () => {
    // -$2,000 this year and $1,000 carried in: line 4 is 0, line 16 is ($3,000).
    const l = byLine(
      form8995Figures({
        year: 2026,
        qbiCents: -200_000,
        carryInCents: 100_000,
        source: "typed",
        savedFigures: true,
      }),
    );
    expect(l["4"]?.amountCents).toBe(0);
    expect(l["16"]?.amountCents).toBe(-300_000);
    expect(l["16"]?.label).toMatch(/into 2027/);
    expect(l["16"]?.note).toMatch(/this year's loss plus the loss carried in/);
    expect(l["3"]?.note).toMatch(/saved with 2026's estimated-tax figures/);
  });

  it("carries the part of a large carry-in this year's income did not absorb", () => {
    // $5,000 of QBI against $8,000 carried in: line 16 is ($3,000).
    const l = byLine(
      form8995Figures({
        year: 2026,
        qbiCents: 500_000,
        carryInCents: 800_000,
        source: "typed",
        savedFigures: true,
      }),
    );
    expect(l["4"]?.amountCents).toBe(0);
    expect(l["16"]?.amountCents).toBe(-300_000);
    expect(l["16"]?.note).toMatch(/did not absorb/);
  });

  it("says when the saved figures were left out", () => {
    const f = form8995Figures({
      year: 2026,
      qbiCents: 100_000,
      carryInCents: 0,
      source: "books",
      savedFigures: false,
    });
    expect(f.savedFigures).toBe(false);
    expect(byLine(f)["3"]?.note).toMatch(/seen only by owners and admins/);
  });
});
