// Every hours field goes through HoursCell. A field whose value is formatHours(parsed number)
// re-renders "1." as "1" on the next keystroke, so "1.5" typed key by key became 15 hours on the
// Illinois CSV (red team, 2026-12-03). HoursCell keeps the text as typed.
import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("no client input is controlled by formatHours of the parsed value", () => {
  const root = new URL("../../", import.meta.url).pathname;
  const offenders = globSync("src/client/**/*.tsx", { cwd: root })
    .filter((f) => !f.endsWith("hours-cell.tsx") && !f.endsWith(".test.tsx"))
    .flatMap((f) =>
      readFileSync(`${root}${f}`, "utf8")
        .split("\n")
        .map((line, i) => ({ f, i: i + 1, line }))
        .filter(({ line }) => /value=\{[^}]*formatHours\(/.test(line)),
    )
    .map(({ f, i }) => `${f}:${i}`);
  expect(offenders, "use HoursCell for an editable hours field").toEqual([]);
});
