// @vitest-environment happy-dom
// Hours inputs: "8." must stay on screen on the way to "8.5". The Illinois payroll section once
// rendered value={formatHours(parseHours(text))}, which snapped "8." back to "8", so decimal hours
// could not be typed there at all (red team, 2026-12-03).
import { globSync, readFileSync } from "node:fs";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { HoursCell } from "./hours-cell";

afterEach(cleanup);

function Controlled(props: { max?: number; spy: (h: number) => void }) {
  const [h, setH] = useState(0);
  return (
    <HoursCell
      label="Hours"
      max={props.max}
      value={h}
      onChange={(v) => {
        props.spy(v);
        setH(v);
      }}
    />
  );
}

it("keeps a trailing decimal point while typing 8.5", () => {
  const spy = vi.fn();
  const view = render(<Controlled spy={spy} />);
  const input = view.getByLabelText("Hours") as HTMLInputElement;
  for (const t of ["8", "8.", "8.5"]) fireEvent.change(input, { target: { value: t } });
  expect(input.value).toBe("8.5");
  expect(spy).toHaveBeenLastCalledWith(850);
});

it("caps a day at 24 hours and lets a weekly field go higher", () => {
  const day = vi.fn();
  const view = render(<Controlled spy={day} />);
  const input = view.getByLabelText("Hours") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "30" } });
  expect(day).not.toHaveBeenCalled();
  expect(input.className).toContain("border-red-500");
  cleanup();
  const week = vi.fn();
  const v2 = render(<Controlled spy={week} max={9999} />);
  fireEvent.change(v2.getByLabelText("Hours"), { target: { value: "30" } });
  expect(week).toHaveBeenLastCalledWith(3000);
});

it("no client input parses hours straight back into its own value (use HoursCell)", () => {
  const offenders = globSync("src/client/**/*.tsx")
    .filter((f) => !f.endsWith("hours-cell.tsx") && !f.endsWith(".test.tsx"))
    .filter((f) => /onChange=\{[^}]*parseHours\(/s.test(readFileSync(f, "utf8")));
  expect(offenders).toEqual([]);
});
