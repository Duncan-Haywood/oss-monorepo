// @vitest-environment happy-dom
// Missouri's job question on the waiver panel (src/client/components/waivers.tsx): unanswered, it
// asks with Residential / Not residential; answered, it says which form is preselected and offers a
// change, where "Not known" clears the answer.
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MoResidentialQuestion } from "../../src/client/components/waivers";

const noop = () => {};

it("unanswered: asks, and saves either answer", () => {
  const onSave = vi.fn();
  render(
    <MoResidentialQuestion
      answer={null}
      editing={false}
      pending={false}
      onEdit={noop}
      onCancel={noop}
      onSave={onSave}
    />,
  );
  expect(screen.getByText(/residential real property in Missouri/)).toBeTruthy();
  expect(screen.queryByText("Not known")).toBeNull();
  fireEvent.click(screen.getByText("Residential"));
  fireEvent.click(screen.getByText("Not residential"));
  expect(onSave.mock.calls).toEqual([[true], [false]]);
});

it("answered: names the preselected form; changing offers Not known", () => {
  const onEdit = vi.fn();
  const onSave = vi.fn();
  const { rerender } = render(
    <MoResidentialQuestion
      answer={true}
      editing={false}
      pending={false}
      onEdit={onEdit}
      onCancel={noop}
      onSave={onSave}
    />,
  );
  expect(screen.getByText(/residential form is preselected/)).toBeTruthy();
  fireEvent.click(screen.getByText("Change the job's answer"));
  expect(onEdit).toHaveBeenCalled();
  rerender(
    <MoResidentialQuestion
      answer={true}
      editing={true}
      pending={false}
      onEdit={onEdit}
      onCancel={noop}
      onSave={onSave}
    />,
  );
  fireEvent.click(screen.getByText("Not known"));
  expect(onSave).toHaveBeenCalledWith(null);
});
