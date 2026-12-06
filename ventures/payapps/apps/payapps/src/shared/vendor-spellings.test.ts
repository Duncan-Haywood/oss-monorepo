import { describe, expect, it } from "vitest";
import { MAX_VENDOR_LENGTH } from "./estimate";
import {
  MAX_MERGE_SPELLINGS,
  MAX_VENDOR_NAME,
  planMerge,
  tidyName,
  type VendorSpellingUse,
  vendorGroups,
} from "./vendor-spellings";

const use = (name: string, p: Partial<VendorSpellingUse> = {}): VendorSpellingUse => ({
  name,
  commitments: 0,
  costs: 0,
  certificates: 0,
  bidLines: 0,
  committedCents: 0,
  latest: null,
  ...p,
});

describe("vendorGroups", () => {
  it("groups spellings of one company and keeps the most used one", () => {
    const g = vendorGroups([
      use("ABC Supply", { commitments: 3, committedCents: 300_00, latest: "2026-09-01" }),
      use("abc supply, inc.", { commitments: 1, committedCents: 50_00, latest: "2026-11-01" }),
      use("A.B.C. Supply Co", { certificates: 1 }),
      use("Graybar", { commitments: 1, committedCents: 900_00 }),
    ]);
    expect(g.map((x) => x.preferred)).toEqual(["ABC Supply", "Graybar"]);
    expect(g[0]?.spellings.map((s) => s.name)).toEqual([
      "ABC Supply",
      "abc supply, inc.",
      "A.B.C. Supply Co",
    ]);
    expect(g[0]).toMatchObject({ commitments: 4, certificates: 1, committedCents: 350_00 });
  });

  it("counts open bid lines and lists a supplier saved only on a bid", () => {
    const g = vendorGroups([
      use("ABC Supply", { commitments: 1, committedCents: 100_00 }),
      use("abc supply, inc.", { bidLines: 2 }),
      use("abc supply, inc.", { bidLines: 1, costs: 1 }),
      use("Graybar", { bidLines: 3 }),
    ]);
    expect(g[0]).toMatchObject({ preferred: "ABC Supply", bidLines: 3, costs: 1 });
    expect(g[0]?.spellings[1]).toMatchObject({ name: "abc supply, inc.", bidLines: 3 });
    expect(g[1]).toMatchObject({ preferred: "Graybar", bidLines: 3, commitments: 0 });
    // A spelling on the most orders wins over one on more bid lines (as a won bid's orders take it).
    expect(
      vendorGroups([use("Ferguson", { commitments: 1 }), use("FERGUSON", { bidLines: 9 })])[0]
        ?.preferred,
    ).toBe("Ferguson");
    // A row with no bid-line count (the field is optional) counts 0.
    const { bidLines: _, ...noCount } = use("Rexel");
    expect(vendorGroups([noCount])[0]?.bidLines).toBe(0);
  });

  it("never joins a different company", () => {
    const g = vendorGroups([
      use("ABC Supply", { commitments: 1 }),
      use("ABC Supply West", { commitments: 1 }),
    ]);
    expect(g).toHaveLength(2);
    expect(g.every((x) => x.spellings.length === 1)).toBe(true);
  });

  it("adds rows of one spelling from different tables, spaces ignored", () => {
    const g = vendorGroups([
      use("Desert Insulation LLC", { commitments: 2, committedCents: 10, latest: "2026-01-01" }),
      use(" Desert  Insulation LLC ", { costs: 5, latest: "2026-02-01" }),
      use("Desert Insulation LLC", { certificates: 1 }),
      use("   ", { costs: 9 }),
    ]);
    expect(g).toHaveLength(1);
    expect(g[0]?.spellings).toEqual([
      use("Desert Insulation LLC", {
        commitments: 2,
        costs: 5,
        certificates: 1,
        committedCents: 10,
        latest: "2026-02-01",
      }),
    ]);
  });

  it("breaks a tie in uses by the most recent, then A to Z", () => {
    const g = vendorGroups([
      use("Ferguson Inc", { commitments: 1, latest: "2026-03-01" }),
      use("FERGUSON", { commitments: 1, latest: "2026-05-01" }),
      use("ferguson", { commitments: 1, latest: "2026-05-01" }),
    ]);
    expect(g[0]?.spellings.map((s) => s.name)).toEqual(["ferguson", "FERGUSON", "Ferguson Inc"]);
  });

  it("lists companies saved two ways first, then by committed amount", () => {
    const g = vendorGroups([
      use("Big Sub", { commitments: 1, committedCents: 1_000_000 }),
      use("Small Co", { commitments: 1, committedCents: 10 }),
      use("small co.", { costs: 1 }),
      use("Mid Sub", { commitments: 1, committedCents: 5_000 }),
    ]);
    expect(g.map((x) => x.preferred)).toEqual(["Small Co", "Big Sub", "Mid Sub"]);
  });

  it("keeps a suffix-only name as its own company", () => {
    const g = vendorGroups([use("LLC", { costs: 1 }), use("Inc.", { costs: 1 })]);
    expect(g).toHaveLength(2);
  });

  it("totals stay the same however a company is spelled (random spellings)", () => {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    const forms = [
      "ABC Supply",
      "abc supply",
      "ABC Supply, Inc.",
      "A.B.C. Supply Co",
      "abc  SUPPLY llc",
    ];
    const rows = Array.from({ length: 100 }, () =>
      use(forms[Math.floor(rnd() * forms.length)] ?? "ABC Supply", {
        commitments: 1,
        committedCents: Math.floor(rnd() * 100_000),
      }),
    );
    const g = vendorGroups(rows);
    expect(g).toHaveLength(1);
    expect(g[0]?.committedCents).toBe(rows.reduce((n, r) => n + r.committedCents, 0));
    expect(g[0]?.commitments).toBe(100);
  });
});

describe("planMerge", () => {
  it("drops the kept name, blanks and repeats", () => {
    expect(
      planMerge(["abc supply, inc.", " ABC Supply ", "", "abc supply, inc."], "ABC Supply"),
    ).toEqual({
      from: ["abc supply, inc."],
      into: "ABC Supply",
      crossesCompanies: false,
    });
  });

  it("refuses nothing to do, a blank target, a long name and too many spellings", () => {
    expect(planMerge(["ABC Supply"], "ABC Supply")).toHaveProperty("error");
    expect(planMerge(["x"], "  ")).toHaveProperty("error");
    expect(planMerge(["x"], "a".repeat(201))).toHaveProperty("error");
    // 200 is the cap on every vendor field a merge rewrites (schemas.ts, estimate bid lines), so a
    // merge must refuse exactly what those fields would.
    expect(MAX_VENDOR_NAME).toBe(MAX_VENDOR_LENGTH);
    expect(planMerge(["x"], "a".repeat(200), true)).not.toHaveProperty("error");
    expect(planMerge(["x"], `${"a".repeat(200)}b`, true)).toHaveProperty("error");
    const many = Array.from(
      { length: MAX_MERGE_SPELLINGS + 1 },
      (_, i) => `ABC Supply ${"#".repeat(i + 1)}`,
    );
    expect(planMerge(many, "ABC Supply")).toHaveProperty("error");
  });

  it("asks before joining names that read as different companies", () => {
    expect(planMerge(["ABC Supply West"], "ABC Supply")).toHaveProperty("error");
    expect(planMerge(["Fergusen"], "Ferguson", true)).toEqual({
      from: ["Fergusen"],
      into: "Ferguson",
      crossesCompanies: true,
    });
  });
});

describe("tidyName", () => {
  it("trims and folds inner spaces", () => {
    expect(tidyName("  ABC   Supply ")).toBe("ABC Supply");
  });
});

describe("the spelling kept", () => {
  it("prefers the one on the most orders and subcontracts over costs and certificates", () => {
    const g = vendorGroups([
      use("abc supply, inc.", { commitments: 1, costs: 4, latest: "2026-11-01" }),
      use("ABC Supply", { commitments: 2, latest: "2026-01-01" }),
    ]);
    expect(g[0]?.preferred).toBe("ABC Supply");
  });
});
