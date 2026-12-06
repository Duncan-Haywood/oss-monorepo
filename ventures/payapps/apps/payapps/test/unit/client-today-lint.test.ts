// "Today" in the browser is the user's own day (client/lib/local-today.ts), never UTC's. A page that
// took `new Date().toISOString().slice(0, 10)` as today defaulted a change order's "Mark sent today",
// an approval date and a pay app's period to tomorrow for a US user after 4 pm Pacific (red team,
// 2026-12-06: 16 client files). Slicing a Date built from UTC parts (adding days to an ISO date)
// is fine; reading the clock that way is not.
import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("no client file reads today as UTC's date", () => {
  const root = new URL("../../", import.meta.url).pathname;
  const offenders = globSync("src/client/**/*.{ts,tsx}", { cwd: root })
    .filter((f) => !/\.test\.tsx?$/.test(f))
    .flatMap((f) =>
      readFileSync(`${root}${f}`, "utf8")
        .split("\n")
        .map((line, i) => ({ f, i: i + 1, line }))
        .filter(({ line }) => /new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/.test(line)),
    )
    .map(({ f, i }) => `${f}:${i}`);
  expect(offenders, 'use localToday() from "../lib/local-today"').toEqual([]);
});
