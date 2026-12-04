// parseCsv and detectDelimiter on their own: the edges a file a contractor saves can hit.
import { describe, expect, it } from "vitest";
import { detectDelimiter, parseCsv } from "./csv";

describe("parseCsv", () => {
  it("keeps a last line with one field and no newline after it", () => {
    expect(parseCsv("Description\nDrywall")).toEqual([["Description"], ["Drywall"]]);
  });

  it("adds no row for a trailing newline, and keeps blank lines as empty rows", () => {
    expect(parseCsv("a,b\n")).toEqual([["a", "b"]]);
    expect(parseCsv("a,b\r\n\r\nc,d")).toEqual([["a", "b"], [], ["c", "d"]]);
  });

  it("reads quotes, doubled quotes and a delimiter inside quotes", () => {
    expect(parseCsv('"1,200","say ""hi"""')).toEqual([["1,200", 'say "hi"']]);
  });
});

describe("detectDelimiter", () => {
  it("picks the most frequent of comma, tab and semicolon outside quotes, comma on a tie", () => {
    expect(detectDelimiter("a;b;c")).toBe(";");
    expect(detectDelimiter("a\tb")).toBe("\t");
    expect(detectDelimiter('"x;y;z",b')).toBe(",");
    expect(detectDelimiter("a,b;c")).toBe(",");
  });
});
