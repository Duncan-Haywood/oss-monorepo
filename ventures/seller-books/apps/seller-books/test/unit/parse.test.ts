import { readdirSync, readFileSync } from "node:fs";
import { csvCell, parseCsv, toCsv } from "@shared/csv";
import {
  normHeader,
  parseDate,
  parseMoney,
  parseQuantity,
  readTable,
  rowKey,
} from "@worker/services/importers/parse";
import { describe, expect, it } from "vitest";

describe("parseCsv", () => {
  it("handles quotes, embedded commas/newlines, CRLF and a BOM", () => {
    expect(parseCsv('\uFEFFa,"b,1","c ""q"""\r\n1,"line\nbreak",3\n')).toEqual([
      ["a", "b,1", 'c "q"'],
      ["1", "line\nbreak", "3"],
    ]);
  });
  it("keeps a last line without a newline and empty trailing fields", () => {
    expect(parseCsv("a,b,\n1,,")).toEqual([
      ["a", "b", ""],
      ["1", "", ""],
    ]);
  });
  it("round-trips through toCsv and neutralises formulas", () => {
    expect(parseCsv(toCsv([["x,y", 'q"', 12]]))).toEqual([["x,y", 'q"', "12"]]);
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-12.50")).toBe("-12.50");
  });
});

describe("parseMoney", () => {
  it.each([
    ["$1,234.56", 123456],
    ["-$1.00", -100],
    ["($2.50)", -250],
    ["−3.10", -310],
    ["USD 12", 1200],
    ["12.00 USD", 1200],
    ["US $3.5", 350],
    ["0.005", 1],
    [".5", 50],
    ["4.50-", -450],
    // Half away from zero on the digits as written, not on a binary float (red team 2026-11-30:
    // Number("0.285") * 100 is 28.4999..., which rounded to 128 cents).
    ["1.285", 129],
    ["0.145", 15],
    ["-1.285", -129],
    ["2.675", 268],
    ["1.2849", 128],
    ["0.995", 100],
  ])("%s -> %i", (raw, cents) => expect(parseMoney(raw)).toBe(cents));
  it.each(["", "--", "-", "N/A", undefined])("%s -> null", (raw) =>
    expect(parseMoney(raw)).toBeNull(),
  );
  it("rounds every three-decimal amount from 0.000 to 9.999 half away from zero", () => {
    for (let mils = 0; mils < 10000; mils++) {
      const raw = `${Math.floor(mils / 1000)}.${String(mils % 1000).padStart(3, "0")}`;
      const want = Math.floor(mils / 10) + (mils % 10 >= 5 ? 1 : 0);
      if (parseMoney(raw) !== want || parseMoney(`-${raw}`) !== -want) {
        expect(`${raw} -> ${parseMoney(raw)}`).toBe(`${raw} -> ${want}`);
      }
    }
  });
  it("refuses text instead of guessing", () =>
    expect(() => parseMoney("twelve")).toThrow(/Not an amount/));
  it.each(["(-5.00)", "-5.00-", "($5.00-)", "12,50", "1,00", "1234,567", "12,34,567.00", ",100"])(
    "refuses %s: a doubled sign or a comma that is not a thousands separator",
    (raw) => expect(() => parseMoney(raw)).toThrow(/Not an amount/),
  );
  it.each([
    ["1,234,567.89", 123456789],
    ["-1,000", -100000],
    ["(1,000.00)", -100000],
  ])("still reads thousands commas: %s -> %i", (raw, cents) => expect(parseMoney(raw)).toBe(cents));
});

describe("parseQuantity", () => {
  it("reads thousands separators instead of stopping at the comma", () => {
    expect(parseQuantity("1,200")).toBe(1200);
    expect(parseQuantity(" 12,000,000 ")).toBe(12000000);
    expect(parseQuantity("3")).toBe(3);
    expect(parseQuantity("2.0")).toBe(2);
  });
  it("returns null for a blank or unreadable cell", () => {
    expect(parseQuantity(undefined)).toBeNull();
    expect(parseQuantity("")).toBeNull();
    expect(parseQuantity("--")).toBeNull();
  });
});

describe("importers read counts through parseQuantity", () => {
  // Number.parseInt on a report cell stops at "1,200"'s comma; every importer once did this (red team,
  // 2026-12-05). A new importer that parses a cell inline fails here instead of in a seller's books.
  it("no importer calls Number.parseInt or parseFloat on a row cell", () => {
    const dir = new URL("../../src/worker/services/importers/", import.meta.url);
    const offenders = readdirSync(dir)
      .filter((f) => f.endsWith(".ts"))
      .flatMap((f) =>
        readFileSync(new URL(f, dir), "utf8")
          .split("\n")
          .map((line, i) => ({ at: `${f}:${i + 1}`, line }))
          .filter(({ line }) => /(parseInt|parseFloat|Number)\(\s*row\.get\(/.test(line))
          .map(({ at }) => at),
      );
    expect(offenders).toEqual([]);
  });
});

describe("parseDate", () => {
  it.each([
    ["2026-01-05", "2026-01-05"],
    ["2026-03-02 19:04:11", "2026-03-02"],
    ["2026-03-02T19:04:11Z", "2026-03-02"],
    ["1/5/2026", "2026-01-05"],
    ["05/02/26", "2026-05-02"],
    ["Jan 5, 2026", "2026-01-05"],
    ["January 5 2026", "2026-01-05"],
    ["Sept 9, 2026", "2026-09-09"],
    ["Jan-05-26", "2026-01-05"],
    ["05-Jan-2026", "2026-01-05"],
    ["5 Jan 2026", "2026-01-05"],
    ["Jan 5, 2026 10:01:02 PM PST", "2026-01-05"],
    ["2026/03/14", "2026-03-14"],
    ["2026/03/14 09:12:00", "2026-03-14"],
  ])("%s -> %s", (raw, iso) => expect(parseDate(raw)).toBe(iso));
  it.each(["Feb 30 2026", "13/01/2026", "2026/03-14", "yesterday", "", "1/1/1980"])(
    "%s -> null",
    (raw) => expect(parseDate(raw)).toBeNull(),
  );
});

describe("readTable", () => {
  const spec = {
    a: { names: ["Order ID"], required: true },
    b: { names: ["Net amount", "Net"] },
  } as const;
  it("matches headers ignoring case/punctuation and finds the header below a preamble", () => {
    const t = readTable("Report\n\nORDER_ID,NET\n1,2\n\nfooter only\n", spec, "test");
    expect(t.matched).toEqual({ a: "ORDER_ID", b: "NET" });
    expect(t.rows.map((r) => [r.line, r.get("a"), r.get("b")])).toEqual([[4, "1", "2"]]);
  });
  it("names the missing columns", () => {
    try {
      readTable("x,y\n1,2", spec, "test file");
      expect.unreachable();
    } catch (e) {
      expect((e as Error).message).toMatch(/test file/);
      expect((e as { details: unknown }).details).toEqual([
        { field: "a", expectedOneOf: ["Order ID"] },
      ]);
    }
  });
  it("normalises headers", () =>
    expect(normHeader("Final Value Fee - variable")).toBe("finalvaluefeevariable"));
});

describe("rowKey", () => {
  it("is deterministic and separates fields", () => {
    expect(rowKey("a", "b")).toBe(rowKey("a", "b"));
    expect(rowKey("ab", "")).not.toBe(rowKey("a", "b"));
    expect(rowKey(null, 1)).toMatch(/^k[0-9a-f]{16}$/);
  });
});
