import { describe, expect, it } from "vitest";
import {
  type BooksCustomer,
  countBooksMatches,
  looseCompanyKey,
  matchBooksName,
} from "./qbo-customer";

const books: BooksCustomer[] = [
  { name: "Example Robotics, LLC", company: "Example Robotics", job: false },
  { name: "Example Robotics, LLC:Line 4 retrofit", company: null, job: true },
  { name: "The Acme Tool Co.", company: null, job: false },
  { name: "B&W Aerospace", company: null, job: false },
  { name: "Zed Machine", company: "Zed Machine Works Inc", job: false },
];

describe("looseCompanyKey", () => {
  it("ignores case, punctuation, a leading The and trailing legal forms", () => {
    expect(looseCompanyKey("The Acme Tool Co.")).toBe("acme tool");
    expect(looseCompanyKey("ACME TOOL, L.L.C.")).toBe("acme tool");
    expect(looseCompanyKey("B & W Aerospace Inc")).toBe("b and w aerospace");
    expect(looseCompanyKey("B&W Aerospace")).toBe("b and w aerospace");
  });

  it("keeps a name that is only a legal form or only The", () => {
    expect(looseCompanyKey("Co")).toBe("co");
    expect(looseCompanyKey("The")).toBe("the");
    expect(looseCompanyKey("  ")).toBe("");
  });
});

describe("matchBooksName", () => {
  it("is exact only for the books' own spelling, spaces collapsed", () => {
    expect(matchBooksName("Example Robotics, LLC", books)).toEqual({ kind: "exact" });
    expect(matchBooksName("  Example   Robotics, LLC ", books)).toEqual({ kind: "exact" });
    expect(matchBooksName("Example Robotics, LLC:Line 4 retrofit", books)).toEqual({
      kind: "exact",
    });
  });

  it("suggests the books' name for the same company spelled another way, customers first", () => {
    expect(matchBooksName("Example Robotics LLC", books)).toEqual({
      kind: "close",
      names: ["Example Robotics, LLC"],
    });
    expect(matchBooksName("acme tool company", books)).toEqual({
      kind: "close",
      names: ["The Acme Tool Co."],
    });
    expect(matchBooksName("B and W Aerospace", books)).toEqual({
      kind: "close",
      names: ["B&W Aerospace"],
    });
    // By the customer's company name in the books.
    expect(matchBooksName("Zed Machine Works", books)).toEqual({
      kind: "close",
      names: ["Zed Machine"],
    });
    // A different case of the same name is not what QuickBooks will match on the file import.
    expect(matchBooksName("example robotics, llc", books)).toEqual({
      kind: "close",
      names: ["Example Robotics, LLC"],
    });
  });

  it("points a job under another spelling of its customer at the books' job", () => {
    expect(matchBooksName("Example Robotics:Line 4 Retrofit", books)).toEqual({
      kind: "close",
      names: ["Example Robotics, LLC:Line 4 retrofit"],
    });
    expect(matchBooksName("Example Robotics:Line 9", books)).toEqual({ kind: "missing-job" });
  });

  it("calls anything else new, and never suggests from a blank key", () => {
    expect(matchBooksName("Northwind Fixtures", books)).toEqual({ kind: "new" });
    expect(matchBooksName("", books)).toEqual({ kind: "new" });
    expect(matchBooksName("...", books)).toEqual({ kind: "new" });
    expect(matchBooksName("Anything", [])).toEqual({ kind: "new" });
  });
});

describe("countBooksMatches", () => {
  it("counts a batch's names by how each stands against the books", () => {
    const counts = countBooksMatches(
      [
        "Example Robotics, LLC",
        "Example Robotics, LLC:Line 4 retrofit",
        "EXAMPLE ROBOTICS INC",
        "Example Robotics, LLC:Line 9",
        "",
        "Beta Tools",
      ],
      books,
    );
    expect(counts).toEqual({ exact: 2, close: 1, "missing-job": 1, new: 2 });
  });

  it("is all new against empty books", () => {
    expect(countBooksMatches(["A", "B"], [])).toEqual({
      exact: 0,
      close: 0,
      "missing-job": 0,
      new: 2,
    });
  });
});
