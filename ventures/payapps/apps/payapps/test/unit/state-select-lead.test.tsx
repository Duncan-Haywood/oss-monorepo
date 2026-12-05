// @vitest-environment happy-dom
// The waiver and notice panels' state picker (src/client/components/state-select.tsx with `lead`):
// it leads with the states the panel covers, keeps an unlisted saved code, and hands back the code.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StateSelect } from "../../src/client/components/state-select";

afterEach(cleanup);

const lead = {
  codes: ["WY", "AZ"],
  label: "Statutory notice in PayApps",
  otherLabel: "No statutory notice in PayApps",
};

it("leads with the panel's states under its own labels", () => {
  render(<StateSelect value="" onChange={() => {}} ariaLabel="Job's state" lead={lead} />);
  const select = screen.getByLabelText("Job's state") as unknown as HTMLSelectElement;
  const groups = [...select.querySelectorAll("optgroup")].map((g) => g.label);
  expect(groups).toEqual(["Statutory notice in PayApps", "No statutory notice in PayApps"]);
  const first = [...select.querySelectorAll("optgroup:first-of-type option")].map((o) =>
    o.getAttribute("value"),
  );
  expect(first).toEqual(["AZ", "WY"]);
  expect(select.querySelectorAll("optgroup option")).toHaveLength(51);
});

it("keeps an unlisted saved code and returns the chosen code", () => {
  const onChange = vi.fn();
  render(
    <StateSelect value="PR" saved="PR" onChange={onChange} ariaLabel="Job's state" lead={lead} />,
  );
  const select = screen.getByLabelText("Job's state") as unknown as HTMLSelectElement;
  expect(select.value).toBe("PR");
  fireEvent.change(select, { target: { value: "AZ" } });
  expect(onChange).toHaveBeenCalledWith("AZ");
});
