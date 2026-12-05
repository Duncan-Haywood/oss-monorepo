// @vitest-environment happy-dom
// Hours typed into a form keystroke by keystroke. An input whose value is formatHours(the parsed
// hours) re-renders "7." as "7", so the next key makes "75": the Illinois certified transcript's
// double-time, other-project and other-overtime fields recorded 75 hours for "7.5" (red team,
// 2026-12-05). HoursCell keeps the typed text; the guard below keeps every hours field on it.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { HoursCell } from "../../src/client/components/hours-cell";

afterEach(cleanup);

function Holder(props: { max?: number; seen: number[] }) {
  const [h, setH] = useState(0);
  return (
    <HoursCell
      label="hours"
      max={props.max}
      value={h}
      onChange={(v) => {
        props.seen.push(v);
        setH(v);
      }}
    />
  );
}

const typeKeys = (input: HTMLInputElement, text: string) => {
  let t = "";
  for (const ch of text) {
    t = input.value + ch;
    fireEvent.change(input, { target: { value: t } });
  }
};

describe("HoursCell", () => {
  it("keeps the decimal point while typing, so 7.5 lands as 7.5 hours", () => {
    const seen: number[] = [];
    const { getByLabelText } = render(<Holder seen={seen} />);
    const input = getByLabelText("hours") as HTMLInputElement;
    typeKeys(input, "7.5");
    expect(input.value).toBe("7.5");
    expect(seen.at(-1)).toBe(750);
  });

  it("reads a leading point and holds a week's total above 24 when max allows it", () => {
    const seen: number[] = [];
    const { getByLabelText } = render(<Holder max={9999} seen={seen} />);
    const input = getByLabelText("hours") as HTMLInputElement;
    typeKeys(input, ".5");
    expect(seen.at(-1)).toBe(50);
    fireEvent.change(input, { target: { value: "41.25" } });
    expect(seen.at(-1)).toBe(4_125);
  });

  it("refuses more than a day by default", () => {
    const seen: number[] = [];
    const { getByLabelText } = render(<Holder seen={seen} />);
    const input = getByLabelText("hours") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "25" } });
    expect(seen).toEqual([]);
    expect(input.className).toContain("border-red-500");
  });
});

describe("every hours field keeps its typed text", () => {
  const root = `${process.cwd()}/src/client`;
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
    });

  it("no input's value is formatHours(...) of the stored hours (use HoursCell)", () => {
    const offenders = files(root).flatMap((p) => {
      const src = readFileSync(p, "utf8");
      return [...src.matchAll(/value=\{[^}\n]*formatHours\(/g)].map(
        (m) => `${p.slice(root.length + 1)}:${src.slice(0, m.index).split("\n").length}`,
      );
    });
    expect(offenders).toEqual([]);
  });
});
