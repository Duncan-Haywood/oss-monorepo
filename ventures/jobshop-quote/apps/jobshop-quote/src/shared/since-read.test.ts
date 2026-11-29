import { describe, expect, it } from "vitest";
import { sinceLastRead } from "./since-read";

const READ = new Date("2026-11-29T10:00:00Z");
const BEFORE = new Date("2026-11-29T09:00:00Z");
const AFTER = new Date("2026-11-29T11:00:00Z");
const BODY = "Please quote BRK-1001, 100 pcs.";
const LATER = `${BODY}\n\n--- Later email in this thread from sam@acme.test ---\nMake that 200 pcs.`;
const parts = [
  { partNumber: "BRK-1001", origin: "llm", confirmed: true },
  { partNumber: "SPC-2002", origin: "llm", confirmed: false },
  { partNumber: null, origin: "manual", confirmed: false },
];

describe("sinceLastRead", () => {
  it("is null for an RFQ never read, or with nothing new", () => {
    const base = { readBodyChars: BODY.length, bodyText: LATER, files: [], parts };
    expect(sinceLastRead({ ...base, extractedAt: null })).toBeNull();
    expect(
      sinceLastRead({
        ...base,
        extractedAt: READ,
        bodyText: BODY,
        files: [{ fileName: "a.pdf", createdAt: BEFORE }],
      }),
    ).toBeNull();
  });

  it("returns the appended text and names the parts a re-read keeps", () => {
    expect(
      sinceLastRead({
        extractedAt: READ,
        readBodyChars: BODY.length,
        bodyText: LATER,
        files: [],
        parts,
      }),
    ).toEqual({
      text: "--- Later email in this thread from sam@acme.test ---\nMake that 200 pcs.",
      fileNames: [],
      keptParts: ["BRK-1001", "Part 3"],
    });
  });

  it("lists files stored after the read; text only when the read length is known", () => {
    const r = sinceLastRead({
      extractedAt: READ,
      readBodyChars: null,
      bodyText: LATER,
      files: [
        { fileName: "BRK-1001.pdf", createdAt: BEFORE },
        { fileName: "BRK-1001-revC.step", createdAt: AFTER },
      ],
      parts: [],
    });
    expect(r).toEqual({ text: "", fileNames: ["BRK-1001-revC.step"], keptParts: [] });
  });

  it("reads everything after a cleared text (mark 0) as new", () => {
    const r = sinceLastRead({
      extractedAt: READ,
      readBodyChars: 0,
      bodyText: "Rev C now.",
      files: [],
      parts: [],
    });
    expect(r?.text).toBe("Rev C now.");
  });
});
