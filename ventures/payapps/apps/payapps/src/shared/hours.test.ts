import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as certifiedPayroll from "./certified-payroll";
import { formatHours, parseHours, payFor } from "./hours";
import * as timesheets from "./timesheets";

describe("hours", () => {
  it("formats, parses and prices hundredths of an hour", () => {
    expect(formatHours(850)).toBe("8.5");
    expect(formatHours(800)).toBe("8");
    expect(formatHours(825)).toBe("8.25");
    expect(parseHours(" 7.5 ")).toBe(750);
    expect(parseHours("")).toBe(0);
    expect(parseHours("8.125")).toBeNull();
    expect(parseHours("100")).toBeNull();
    expect(parseHours("8.")).toBe(800); // red team 2026-12-05: a trailing point is 8 hours
    expect(payFor(850, 4_250)).toBe(36_125);
    expect(payFor(1, 50)).toBe(1); // 0.5 cent rounds half up
  });

  it("is the same function certified payroll and timesheets export", () => {
    expect(certifiedPayroll.formatHours).toBe(formatHours);
    expect(certifiedPayroll.parseHours).toBe(parseHours);
    expect(certifiedPayroll.payFor).toBe(payFor);
    expect(timesheets.formatHours).toBe(formatHours);
    expect(timesheets.parseHours).toBe(parseHours);
  });

  it("stays a leaf, so the Timesheets page does not download zod", () => {
    const src = readFileSync(new URL("./hours.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/^\s*import\s/m);
    const ts = readFileSync(new URL("./timesheets.ts", import.meta.url), "utf8");
    expect(ts).not.toMatch(/from "\.\/certified-payroll"/);
  });

  // Red team 2026-12-05: the Illinois CTP section showed `formatHours(state)` in its hours inputs and
  // saved `parseHours(text) ?? 0`, so typing "1.5" gave 15 hours and a typo saved 0. Hours are typed
  // into HoursCell, which keeps the text as typed; no other client input may re-format them live.
  it("enters hours in the browser only through HoursCell", () => {
    const dir = new URL("../client/", import.meta.url);
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
      (f) => f.endsWith(".tsx") && !f.endsWith("hours-cell.tsx"),
    );
    expect(files.length).toBeGreaterThan(20);
    const bad = files.filter((f) => {
      const src = readFileSync(new URL(f, dir), "utf8");
      return /value=\{[^}\n]*formatHours\(/.test(src) || /parseHours\([^)]*\)\s*\?\?/.test(src);
    });
    expect(bad).toEqual([]);
  });
});
