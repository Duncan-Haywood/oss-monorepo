import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as certifiedPayroll from "./certified-payroll";
import { formatHours, parseHours, payFor } from "./hours";
import * as timesheets from "./timesheets";

describe("hours", () => {
  it("formats, parses and prices hundredths of an hour", () => {
    expect(formatHours(850)).toBe("8.5");
    expect(formatHours(800)).toBe("8");
    expect(formatHours(825)).toBe("8.25");
    // At most two decimals on the certified payroll forms, even for a fractional hundredth.
    expect(formatHours(833.4)).toBe("8.33");
    expect(formatHours(1)).toBe("0.01");
    expect(parseHours(" 7.5 ")).toBe(750);
    expect(parseHours("")).toBe(0);
    expect(parseHours("8.125")).toBeNull();
    expect(parseHours("100")).toBeNull();
    // A trailing point is mid-typing "8.5" in HoursCell: it must parse, or the cell turns red.
    expect(parseHours("8.")).toBe(800);
    expect(parseHours("8.0")).toBe(800);
    // Never more than two decimals on a form, even for a share of hours that is not whole hundredths.
    expect(formatHours(2500 / 3)).toBe("8.33");
    expect(formatHours(850.4)).toBe("8.5");
    // A half hour typed the short way, as foremen do on a phone keypad.
    expect(parseHours(".5")).toBe(50);
    expect(parseHours(".25")).toBe(25);
    expect(parseHours(".")).toBeNull();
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
});
