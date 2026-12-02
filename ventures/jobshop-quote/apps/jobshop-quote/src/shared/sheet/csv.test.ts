import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";

describe("parseCsv", () => {
  it("reads an inch mark inside a cell as text, not as the start of a quoted cell", () => {
    // Before 2026-12-02 the quote in `1/2"` opened a quoted cell that ran to the next quote, so the
    // rows between merged into one cell and their rates were lost.
    expect(
      parseCsv('Material,Size,Rate\n6061 bar,1/2" dia,4.10\n1018 plate,3/8",2.25\nBrass,1",9.00'),
    ).toEqual([
      ["Material", "Size", "Rate"],
      ["6061 bar", '1/2" dia', "4.10"],
      ["1018 plate", '3/8"', "2.25"],
      ["Brass", '1"', "9.00"],
    ]);
  });
  it("still reads quoted cells, escaped quotes and a space before the quote", () => {
    expect(parseCsv('a,"Haas VF-2, left bay","2"" bore"\nb, "x, y",1')).toEqual([
      ["a", "Haas VF-2, left bay", '2" bore'],
      ["b", " x, y", "1"],
    ]);
  });
});
