// @vitest-environment happy-dom
// The subs' certificate form (src/client/pages/sub-insurance.tsx): a typed spelling of a sub on an
// open subcontract is offered the subcontract's own spelling with one click; nothing is rewritten
// without it (known-vendor-waivers).
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CertificateForm } from "../../src/client/pages/sub-insurance";

const EMPTY = {
  vendor: "",
  email: "",
  kind: "general_liability" as const,
  label: "",
  carrier: "",
  policyNumber: "",
  projectId: "",
  effectiveOn: "",
  expiresOn: "2027-06-30",
  additionalInsured: false,
  waiverOfSubrogation: false,
  primaryNoncontributory: false,
  each: "",
  aggregate: "",
  notes: "",
};

it("offers the subcontract's spelling of a typed sub and submits a name as typed without the click", async () => {
  const onSubmit = vi.fn();
  render(
    <CertificateForm
      initial={EMPTY}
      submitLabel="Add certificate"
      pending={false}
      vendors={["Valley Insulation, Inc.", "Valley Insulation"]}
      subcontractVendors={["Valley Insulation"]}
      jobs={[]}
      onSubmit={onSubmit}
    />,
  );
  const box = screen.getByLabelText("Subcontractor") as HTMLInputElement;
  fireEvent.change(box, { target: { value: "Valley Insulation" } });
  expect(screen.queryByText(/On your subcontracts as/)).toBeNull();
  fireEvent.change(box, { target: { value: "Desert Steel" } });
  expect(screen.queryByText(/On your subcontracts as/)).toBeNull();
  fireEvent.change(box, { target: { value: "valley insulation, inc." } });
  expect(screen.getByText(/On your subcontracts as Valley Insulation\./)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Use Valley Insulation" }));
  expect(box.value).toBe("Valley Insulation");

  fireEvent.change(box, { target: { value: "Valley Insulation LLC" } });
  fireEvent.submit(box.closest("form") as HTMLFormElement);
  expect(onSubmit).toHaveBeenCalledWith(
    expect.objectContaining({ vendor: "Valley Insulation LLC" }),
  );
});
