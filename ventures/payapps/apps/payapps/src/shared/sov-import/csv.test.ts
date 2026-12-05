import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";
import { findSov } from "./index";

const ok = <T extends { ok: boolean }>(r: T) => {
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r as Extract<T, { ok: true }>;
};

describe("CSV reader", () => {
  it("keeps the last line when the file has no newline at the end", () => {
    expect(parseCsv("Item,Amount\n1,500")).toEqual([
      ["Item", "Amount"],
      ["1", "500"],
    ]);
    expect(parseCsv("Item\nDrywall")).toEqual([["Item"], ["Drywall"]]);
  });
  it("adds no row for a trailing newline", () => {
    expect(parseCsv("Item,Amount\n1,500\n")).toEqual([
      ["Item", "Amount"],
      ["1", "500"],
    ]);
  });
  it("reads an inch mark inside a cell as text, not as the start of a quoted cell", () => {
    // Before 2026-12-02 the quote in `2"` opened a quoted cell that ran to the next quote, three lines
    // later: the import said ok with one $700 line instead of three lines totalling $2,200.
    const csv =
      'Item,Description,Amount\n1,Install 2" conduit,1000\n2,Pull wire,500\n3,4" CMU wall,700';
    expect(parseCsv(csv)).toEqual([
      ["Item", "Description", "Amount"],
      ["1", 'Install 2" conduit', "1000"],
      ["2", "Pull wire", "500"],
      ["3", '4" CMU wall', "700"],
    ]);
    const r = ok(findSov(parseCsv(csv)));
    expect(r.lines.map((l) => l.originalCents)).toEqual([100_000, 50_000, 70_000]);
    expect(r.totalCents).toBe(220_000);
  });
  it("still reads quoted cells, including escaped quotes and a space before the quote", () => {
    expect(parseCsv('1,"Install 2"" conduit, EMT","$1,000.00"\n2, "a, b",5')).toEqual([
      ["1", 'Install 2" conduit, EMT', "$1,000.00"],
      ["2", " a, b", "5"],
    ]);
  });
  it("picks the delimiter past an inch mark in the header line", () => {
    // The mid-cell quote used to hide every comma after it, so a tab file with two quotes won on a tie.
    expect(parseCsv('Pipe 2" dia,Size,Note "x\ta",Amount\n1,2,3,4')[1]).toEqual([
      "1",
      "2",
      "3",
      "4",
    ]);
    expect(parseCsv('Item;"a;b";Amount\n1;2;3')[0]).toEqual(["Item", "a;b", "Amount"]);
  });
  it("counts the most frequent delimiter, comma on a tie", () => {
    expect(parseCsv("a,b;c\n1,2;3")[0]).toEqual(["a", "b;c"]);
    expect(parseCsv("a;b;c,d\n1")[0]).toEqual(["a", "b", "c,d"]);
    expect(parseCsv("a\tb,c\n1")[0]).toEqual(["a\tb", "c"]);
  });
});
