// @vitest-environment happy-dom
// The Illinois section's hours fields: typed one key at a time, "1.5" has to survive the "1." in
// between. They were controlled by the parsed number, so "1." re-rendered as "1" and a decimal could
// never be typed (only pasted): 1.5 double-time hours went on the IDOL CSV as 1 or 15.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { IlCtpSection } from "../../src/client/components/il-ctp-section";
import { weekDays } from "../../src/shared/certified-payroll";

afterEach(cleanup);

type Il = Record<string, unknown>;

function Harness(props: { onIl: (il: Il) => void }) {
  const [il, setIl] = useState<Il>({});
  const worker = {
    uid: "w1",
    lastName: "Doe",
    firstName: "John",
    idNo: "1234",
    rows: [{ classification: "Carpenter", status: "J" as const }],
    il,
  };
  return (
    <IlCtpSection
      job={{ on: true }}
      onJob={() => {}}
      // biome-ignore lint/suspicious/noExplicitAny: the test drives one worker's IL extras
      workers={[worker as any]}
      onWorker={(_wi, next) => {
        setIl(next as Il);
        props.onIl(next as Il);
      }}
      plans={[]}
      days={weekDays("2026-08-01")}
      payroll={null}
      ids={{}}
      onId={() => {}}
    />
  );
}

/** One key at a time, each appended to what the field shows after the last re-render. */
function typeInto(input: HTMLInputElement, text: string) {
  for (const ch of text) fireEvent.change(input, { target: { value: input.value + ch } });
}

it("keeps a decimal typed key by key in the other-projects overtime field", () => {
  let il: Il = {};
  render(<Harness onIl={(next) => (il = next)} />);
  const input = screen.getByLabelText("Of these, overtime") as HTMLInputElement;
  typeInto(input, "1.5");
  expect(input.value).toBe("1.5");
  expect(il.otherOtHundredths).toBe(150);
});

it("keeps a decimal typed key by key in a day's other-project hours", () => {
  let il: Il = {};
  render(<Harness onIl={(next) => (il = next)} />);
  const day = weekDays("2026-08-01")[1]?.label ?? "";
  const input = screen.getByLabelText(day) as HTMLInputElement;
  typeInto(input, "2.25");
  expect(input.value).toBe("2.25");
  expect((il.otherHours as number[])[1]).toBe(225);
});

it("offers a decimal keypad, not a digits-only one, for hours", () => {
  render(<Harness onIl={() => {}} />);
  const input = screen.getByLabelText("Of these, overtime") as HTMLInputElement;
  expect(input.getAttribute("inputmode")).toBe("decimal");
});

it("keeps a decimal typed key by key in a row's double-time hours", () => {
  let il: Il = {};
  render(<Harness onIl={(next) => (il = next)} />);
  const input = screen.getByLabelText("Of the overtime, double-time hours") as HTMLInputElement;
  typeInto(input, "0.5");
  expect(input.value).toBe("0.5");
  expect((il.rows as { dtHundredths?: number }[])[0]?.dtHundredths).toBe(50);
});
