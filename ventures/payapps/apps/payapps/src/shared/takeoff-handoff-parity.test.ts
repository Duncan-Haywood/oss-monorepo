// The takeoff's supplier material list (ventures/residential-takeoff/apps/wall-framing-takeoff,
// `materialListCsv`) is the estimating hand-off into this suite (bets.md, bet #6 "hand-off to
// estimating in #1"): the CSV the takeoff page downloads is what "Import from a spreadsheet" on an
// estimate reads. This runs the real thing end to end on the takeoff's worked house (the framing
// bid guide's: walls and one floor platform, example prices), rather than a hand-typed copy of the
// CSV, so a change on either side that breaks the hand-off fails here.
//
// Found 2026-12-01 (takeoff-to-estimate page): the list's "Members cut from those boards" section
// (the studs, plates and headers the boards are cut into, a check on the order) came in as 15 $0
// lines under a $0 bid item, and the import asked for them to be priced, which would bill the
// lumber twice; the won estimate's schedule of values carried a $0 line for them.
//
// Every figure below is also quoted on the takeoff's page how-to-turn-a-takeoff-into-an-estimate.html.
// The prices are the bid guide's example inputs, not market prices.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { computeEstimate, type EstimateLineInput, jobFromEstimate } from "./estimate";
import { type EstimateImportResult, readEstimatePaste } from "./estimate-import";

const APP = new URL(
  "../../../../../residential-takeoff/apps/wall-framing-takeoff/",
  import.meta.url,
);
const BENCH = new URL("bid-guide-bench.mjs", APP);
const LIST = new URL("materiallist.mjs", APP);
const PAGE = new URL("how-to-turn-a-takeoff-into-an-estimate.html", APP);

// The takeoff is plain JavaScript with no types; this is the slice of it the test reads.
interface Bench {
  bidAt(spacing: number): { r: unknown };
  PRICES: Record<string, number>;
}
interface List {
  materialList(r: unknown, o: { priced: boolean; prices: Record<string, number> }): unknown;
  materialListCsv(m: unknown): string;
}
// Same rule as lien-deadline-parity.test.ts: the deploy workflow checks out ventures/payapps alone,
// so the takeoff is absent there and only there is that a skip, not an error.
const inDeploy = (process.env.GITHUB_WORKFLOW ?? "").endsWith("-deploy");
const present = existsSync(fileURLToPath(BENCH));
if (!present && !inDeploy) throw new Error(`takeoff hand-off: ${fileURLToPath(BENCH)} not found`);
const bench = present ? ((await import(/* @vite-ignore */ BENCH.href)) as Bench) : null;
const list = present ? ((await import(/* @vite-ignore */ LIST.href)) as List) : null;

const ok = (r: EstimateImportResult) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};

function run() {
  if (!bench || !list) throw new Error("unreachable");
  const { r } = bench.bidAt(16);
  const csv = list.materialListCsv(list.materialList(r, { priced: true, prices: bench.PRICES }));
  const imported = ok(readEstimatePaste(csv));
  // The estimator adds labor at the bid guide's example rates, under one bid item of its own.
  const labor: EstimateLineInput[] = [
    ["Wall framing", 220_000, "ft", 9_000_000],
    ["Floor framing and subfloor", 884_000, "sq ft", 2_250_000],
    ["Door and window setting", 18_000, "ea", 40_000_000],
  ].map(([description, quantityMilli, unit, unitCostMicros]) => ({
    bidItem: "Framing labor",
    category: "labor",
    description: description as string,
    quantityMilli: quantityMilli as number,
    unit: unit as string,
    unitCostMicros: unitCostMicros as number,
  }));
  const lines: EstimateLineInput[] = [
    ...imported.lines.map(({ source: _s, flags: _f, ...l }) => l),
    ...labor,
  ];
  // 8% sales tax on materials (the bid guide's), and 21% markup on material and labor: the bid
  // guide's 10% overhead then 10% profit, as one markup.
  const est = computeEstimate(lines, {
    materialTaxBps: 800,
    markupBps: { material: 2100, labor: 2100, equipment: 0, subcontract: 0, other: 0 },
  });
  return { csv, imported, est, job: jobFromEstimate(est) };
}

describe.skipIf(!present)(
  "the takeoff's material list into an estimate and a schedule of values",
  () => {
    const { csv, imported, est, job } = present ? run() : ({} as ReturnType<typeof run>);

    it("imports the boards and the subfloor, and leaves out the member check", () => {
      expect(csv.split("\n")[0]).toBe("section,item,size,length,qty,unit,note,cost");
      expect(imported.lines).toHaveLength(19);
      expect(new Set(imported.lines.map((l) => l.bidItem))).toEqual(
        new Set(["Framing lumber", "Subfloor"]),
      );
      expect(imported.lines.every((l) => l.unitCostMicros > 0)).toBe(true);
      expect(
        imported.skipped.filter((s) => /member cut from the boards/.test(s.reason)),
      ).toHaveLength(15);
      expect(imported.skipped.at(-1)?.reason).toBe("a total row (the estimate adds its own)");
      expect(imported.notes).not.toContain(expect.stringMatching(/no unit cost in the file/));
      expect(imported.notes).toContain(
        "Read as the takeoff's material list: 15 member rows (the pieces the boards are cut into, already paid for in the boards) left out.",
      );
    });

    it("costs the same materials the takeoff priced, and the tax the bid guide added", () => {
      expect(est.totals.costByCategory.material).toBe(505_180);
      expect(est.totals.costByCategory.labor).toBe(468_900);
      expect(est.totals.taxCents).toBe(40_414);
      expect(est.totals.markupCents).toBe(213_044);
      expect(est.totals.priceCents).toBe(1_227_538);
      expect(est.totals.marginBps).toBe(1736);
    });

    it("wins into a three-line schedule of values that adds up to the contract sum", () => {
      expect(
        job.lines.map((l) => [l.itemNumber, l.description, l.originalCents, l.budgetCents]),
      ).toEqual([
        ["1", "Framing lumber", 509_103, 420_746],
        ["2", "Subfloor", 151_066, 124_848],
        ["3", "Framing labor", 567_369, 468_900],
      ]);
      expect(job.contractSumCents).toBe(1_227_538);
    });

    // The page lands in a follow-up PR (its nav block churns with every takeoff page another run
    // adds); until then there is nothing to read.
    it.skipIf(!existsSync(fileURLToPath(PAGE)))("the takeoff's page quotes these figures", () => {
      const html = readFileSync(fileURLToPath(PAGE), "utf8");
      for (const s of [
        "$5,051.80",
        "$4,689.00",
        "$404.14",
        "$9,740.80",
        "$2,130.44",
        "$12,275.38",
        "17.36%",
        "$5,091.03",
        "$1,510.66",
        "$5,673.69",
        "$4,207.46",
        "$1,248.48",
        "15 member rows",
        "19 lines",
      ])
        expect(html, s).toContain(s);
    });
  },
);

// A dormer piece longer than every board in the plan's stock list is written as a "cut length:" row
// with no board counted (materiallist.mjs). It is still something to buy, so the import keeps it as a
// line and flags it as a special order, rather than a bare $0 line (2026-12-03, import-cut-lengths).
// The same worked dormer and short stock list as materiallist.test.mjs ("a dormer's pieces...").
const ENGINE = new URL("engine.mjs", APP);
const DORMER = new URL("dormer.mjs", APP);
describe.skipIf(!present)("takeoff hand-off: a dormer piece with no board long enough", () => {
  it("comes in as one special-order line per cut length, and is not asked for twice", async () => {
    const engine = await import(/* @vite-ignore */ ENGINE.href);
    const { layoutDormer } = await import(/* @vite-ignore */ DORMER.href);
    const full = list as unknown as {
      materialList(t: unknown, o: { stock: unknown }): { rows: { note: string }[] };
      materialListCsv(m: unknown): string;
    };
    const p = engine.samplePlan();
    const t = engine.takeoff(p);
    t.dormer = layoutDormer({
      width: 72,
      eaveHeight: 84,
      pitch: 8,
      mainPitch: 8,
      window: { width: 36 },
      roofOpening: true,
    });
    const short = p.stock.filter(
      (s: { size: string; length: number }) => !(s.size === "2x8" && s.length >= 160),
    );
    const ml = full.materialList(t, { stock: short });
    const cutRows = ml.rows.filter((x) => x.note.startsWith("cut length:")).length;
    expect(cutRows).toBeGreaterThan(0);
    const imported = ok(readEstimatePaste(full.materialListCsv(ml)));
    const special = imported.lines.filter((l) =>
      l.flags.some((f) => f.startsWith("special order:")),
    );
    expect(special).toHaveLength(cutRows);
    expect(special.every((l) => l.bidItem === "Dormer" && l.unitCostMicros === 0)).toBe(true);
    expect(imported.notes.some((n) => n.startsWith(`${cutRows} dormer piece`))).toBe(true);
  });
});
