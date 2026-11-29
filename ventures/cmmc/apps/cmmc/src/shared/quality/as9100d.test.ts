// The AS9100D additions: numbers pinned to the IAQG documents they came from (excerpts saved in
// test/fixtures/as9100d-sources.txt), no ISO 9001 overlap, and their own readiness figure.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AS9100D_ADDITIONS,
  AS9100D_TERMS,
  AS9100D_VERIFICATION,
  aerospaceClauseById,
  type ClauseState,
  ISO9001_CLAUSES,
  qualityClauseById,
  qualityReadiness,
} from ".";

const fixture = readFileSync(
  resolve(__dirname, "../../../test/fixtures/as9100d-sources.txt"),
  "utf8",
);
const block = (name: string) => {
  const start = fixture.indexOf(`== ${name}`);
  expect(start, name).toBeGreaterThanOrEqual(0);
  const end = fixture.indexOf("\n== ", start + 3);
  return fixture.slice(start, end === -1 ? undefined : end);
};

describe("AS9100D aerospace additions", () => {
  it("lists the eight numbered sub-clauses, none of them an ISO 9001 row", () => {
    expect(AS9100D_ADDITIONS.map((c) => c.number)).toEqual([
      "8.1.1",
      "8.1.2",
      "8.1.3",
      "8.1.4",
      "8.4.1.1",
      "8.5.1.1",
      "8.5.1.2",
      "8.5.1.3",
    ]);
    const iso = new Set(ISO9001_CLAUSES.map((c) => c.number));
    for (const c of AS9100D_ADDITIONS) {
      expect(iso.has(c.number), c.number).toBe(false);
      expect(c.id).toBe(`as9100d-${c.number}`);
      expect(aerospaceClauseById(c.id)).toBe(c);
      // Kept apart from the ISO lookup, so internal audits and the dashboard stay ISO only.
      expect(qualityClauseById(c.id)).toBeUndefined();
      expect(c.prompt.length).toBeGreaterThan(40);
      expect(c.relatedControls).toEqual([]);
    }
  });

  it("takes every number, and every checked heading, from the IAQG source it names", () => {
    const sources = {
      "iaqg-key-changes-2023": block("IAQG IA9100 Key Change Summary, November 2023"),
      "iaqg-clarifications-2024": block("IAQG 9100:2016-Series Clarifications, February 2024"),
    };
    const flat = (s: string) => s.toLowerCase().replace(/\s+/g, " ");
    // 8.1.1: the summary prints "Operation risk management"; the clarification table's wording,
    // "operational risk management", is used, so a heading may come from either IAQG document.
    const both = flat(Object.values(sources).join(" "));
    for (const c of AS9100D_ADDITIONS) {
      expect(sources[c.source], c.number).toContain(c.number);
      if (c.headingChecked) expect(both, c.title).toContain(flat(c.title));
    }
    // Headings no source prints are marked, so the page can say they are ours.
    expect(AS9100D_ADDITIONS.filter((c) => !c.headingChecked).map((c) => c.number)).toEqual([
      "8.4.1.1",
      "8.5.1.1",
      "8.5.1.2",
    ]);
  });

  it("names the five aerospace terms as the licensed EN 9100 preview prints them", () => {
    const preview = block("SIST EN 9100:2018 licensed preview, clause 3");
    for (const [n, term] of AS9100D_TERMS) {
      expect(preview, n).toContain(`${n}\n${term}`);
    }
  });

  it("says it was not checked against a copy and reproduces no requirement text", () => {
    expect(AS9100D_VERIFICATION.checkedAgainstCopy).toBe(false);
    expect(AS9100D_VERIFICATION.note).toContain("not checked against a full copy");
    for (const c of AS9100D_ADDITIONS) expect(c.prompt).not.toMatch(/\bshall\b/i);
  });

  it("gets its own readiness, leaving the ISO 9001 figure alone", () => {
    const states = new Map<string, ClauseState>([
      ["as9100d-8.1.4", { status: "gap", notes: "", evidenceCount: 0 }],
      ["as9100d-8.5.1.3", { status: "in_place", notes: "", evidenceCount: 2 }],
    ]);
    const aero = qualityReadiness(states, AS9100D_ADDITIONS);
    expect(aero.total).toBe(8);
    expect(aero.gaps).toBe(1);
    expect(aero.openItems).toEqual(["8.1.4"]);
    expect(aero.percentInPlace).toBe(12); // 1 of 8 applicable, floored
    const iso = qualityReadiness(states);
    expect(iso.total).toBe(47);
    expect(iso.percentInPlace).toBeNull();
  });
});
