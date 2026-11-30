// @vitest-environment happy-dom
// The waiver panel's job question (src/client/components/waivers.tsx, FormFactQuestion): Missouri asks
// whether the job is residential real property (§ 429.016), Massachusetts whether a notice of contract was
// filed; the job's saved answer shows pressed, and a click saves the new one under the state's key.
// Other states ask nothing.
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FORM_FACT, FormFactQuestion } from "../../src/client/components/waivers";

const none = { moResidentialProperty: null, maNoticeOfContract: null };

it("Missouri: asks whether the job is residential real property and saves a yes", () => {
  const onSave = vi.fn();
  render(<FormFactQuestion state="MO" facts={none} pending={false} onSave={onSave} />);
  expect(screen.getByText(/residential real property under Mo. Rev. Stat. § 429.016/)).toBeTruthy();
  const notKnown = screen.getByRole("button", { name: "Not known" });
  expect(notKnown.getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Yes" }));
  expect(onSave).toHaveBeenCalledWith({ moResidentialProperty: true });
});

it("Massachusetts: shows the saved yes and saves a no", () => {
  const onSave = vi.fn();
  render(
    <FormFactQuestion
      state="MA"
      facts={{ ...none, maNoticeOfContract: true }}
      pending={false}
      onSave={onSave}
    />,
  );
  expect(screen.getAllByText(/notice of contract/).length).toBeGreaterThan(0);
  const yes = screen.getAllByRole("button", { name: "Yes" }).at(-1);
  expect(yes?.getAttribute("aria-pressed")).toBe("true");
  const no = screen.getAllByRole("button", { name: "No" }).at(-1);
  if (no) fireEvent.click(no);
  expect(onSave).toHaveBeenCalledWith({ maNoticeOfContract: false });
});

it("asks nothing in a state with no job-specific form", () => {
  const { container } = render(
    <FormFactQuestion state="AZ" facts={none} pending={false} onSave={vi.fn()} />,
  );
  expect(container.textContent).toBe("");
  expect(Object.keys(FORM_FACT).sort()).toEqual(["MA", "MO"]);
});
