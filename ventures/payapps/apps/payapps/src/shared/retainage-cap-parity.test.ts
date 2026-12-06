// The paid product's retainage caps (RETAINAGE_CAPS in public-jobs.ts) were taken from the free
// guide's table (ventures/pay-app-guides/retainage-explained.html, "Retainage caps on public
// construction"), which is what each row was read against on the legislature's own site. A
// red-team run on 2026-11-30 seeded twelve faults into public-jobs.ts: nine escaped, every one a
// rate (capBps, lowerBps, exceptionBps) or a flowsDown flag that no test read, so a typo'd 501 bps
// or a dropped flow-down would have reached the job page's panel unseen. This checks every state
// against the page row, so the next drift of either copy fails here.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { RETAINAGE_CAPS } from "./public-jobs";

const PAGE = new URL("../../../../../pay-app-guides/retainage-explained.html", import.meta.url);
// As lien-deadline-parity.test.ts: payapps-deploy checks out ventures/payapps alone, so the page is
// absent there and only there may the grid skip.
const inDeploy = (process.env.GITHUB_WORKFLOW ?? "").endsWith("-deploy");
const present = existsSync(fileURLToPath(PAGE));
if (!present && !inDeploy) throw new Error(`retainage parity: ${fileURLToPath(PAGE)} not found`);

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** State name -> { cap, notes } from the page's table rows. */
function pageRows(): Map<string, { cap: string; notes: string }> {
  const html = readFileSync(PAGE, "utf8");
  const rows = new Map<string, { cap: string; notes: string }>();
  for (const tr of html.match(/<tr role="row">[\s\S]*?<\/tr>/g) ?? []) {
    const cell = (label: string) =>
      text(tr.match(new RegExp(`data-label="${label}">([\\s\\S]*?)</td>`))?.[1] ?? "");
    const state = cell("State");
    if (state) rows.set(state, { cap: cell("Cap on public work"), notes: cell("Notes") });
  }
  return rows;
}

/** Every percentage written in the text, as basis points ("3.5%" -> 350). */
const percents = (s: string) =>
  new Set([...s.matchAll(/(\d+(?:\.\d+)?)%/g)].map((m) => Math.round(Number(m[1]) * 100)));

// States whose statute, as the page words it, holds the prime to the same limit toward its subs.
const FLOWS_DOWN = [
  "CA",
  "IA",
  "ID",
  "KS",
  "MD",
  "MO",
  "MT",
  "NE",
  "NY",
  "OH",
  "SC",
  "TX",
  "UT",
  "VA",
  "WA",
];

describe.skipIf(!present)("retainage caps agree with the free guide's table", () => {
  const rows = present ? pageRows() : new Map();

  it("lists the same 33 states", () => {
    expect([...rows.keys()].sort()).toEqual(
      Object.values(RETAINAGE_CAPS)
        .map((r) => r.name)
        .sort(),
    );
  });

  for (const [code, r] of Object.entries(RETAINAGE_CAPS)) {
    it(`${code}: every rate the checker uses is one the page states`, () => {
      const row = rows.get(r.name);
      expect(row, `${r.name} has no row on the page`).toBeDefined();
      const stated = percents(`${row?.cap} ${row?.notes}`);
      // A rate may be written as what is paid rather than what is held (Ohio's "92% of invoice").
      const says = (bps: number) => stated.has(bps) || stated.has(10_000 - bps);
      expect(says(r.capBps), `${code} capBps ${r.capBps} not in "${row?.cap}"`).toBe(true);
      if (r.lowerBps) expect(says(r.lowerBps), `${code} lowerBps ${r.lowerBps}`).toBe(true);
      if (r.exceptionBps !== undefined) {
        expect(says(r.exceptionBps), `${code} exceptionBps ${r.exceptionBps}`).toBe(true);
        expect(r.exceptionBps).toBeGreaterThan(r.capBps);
        expect(r.exception).toBeTruthy();
      }
      if (r.lowerBps !== undefined) {
        expect(r.lowerBps).toBeLessThan(r.capBps);
        expect(r.lowerWhen).toBeTruthy();
      }
      // The first rate the page's cap cell names is the general cap (Ohio: "96% ... (4% held)").
      const first = Math.round(Number(row?.cap.match(/(\d+(?:\.\d+)?)%/)?.[1]) * 100);
      expect([r.capBps, 10_000 - r.capBps]).toContain(first);
    });
  }

  it("flows down to subs in exactly the states whose row says so", () => {
    const flagged = Object.entries(RETAINAGE_CAPS)
      .filter(([, r]) => r.flowsDown)
      .map(([c]) => c)
      .sort();
    expect(flagged).toEqual(FLOWS_DOWN);
    for (const c of FLOWS_DOWN) {
      const row = rows.get(RETAINAGE_CAPS[c]?.name ?? "");
      expect(`${row?.cap} ${row?.notes}`, c).toMatch(/\bsub(contract|contractor)?s?\b/i);
    }
  });
});
