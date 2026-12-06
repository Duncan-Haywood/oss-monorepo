// @vitest-environment happy-dom
// "Compare a revised takeoff" with a plan kept on the estimate: a plan file is kept (PUT), re-run in
// the browser into the comparison with no CSV chosen, replaced with a revised plan, and removed.
// A file that is not a plan is refused before anything is sent.
import type { EstimateLineInput, EstimateRates } from "@shared/estimate";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TakeoffRevisionPanel } from "../../src/client/components/takeoff-revision";

vi.setConfig({ testTimeout: 15_000 });
afterEach(() => vi.unstubAllGlobals());

const rates: EstimateRates = {
  markupBps: { labor: 0, material: 0, equipment: 0, subcontract: 0, other: 0 },
  materialTaxBps: 0,
};
// The bid: one 2x4 x 8 ft board at $4 (the takeoff buys more than that for any wall).
const bid: EstimateLineInput[] = [
  {
    bidItem: "Framing lumber",
    category: "material",
    description: "2x4 board 2x4 8' 0\"",
    quantityMilli: 1000,
    unit: "pcs",
    unitCostMicros: 4_000_000,
  },
];
const PLAN = JSON.stringify({ walls: [{ id: "Left", length: 288, openings: [] }] });
const PATH = "/api/orgs/o/estimates/est_1/takeoff-plan";

function server(initial: string | null) {
  let kept: { fileName: string; plan: string; updatedAt: string } | null = initial
    ? { fileName: "framing-plan.json", plan: initial, updatedAt: "2026-12-01T12:00:00.000Z" }
    : null;
  const calls: { method: string; body?: unknown }[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    expect(url).toBe(PATH);
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, body });
    if (method === "PUT") kept = { ...body, updatedAt: "2026-12-01T13:00:00.000Z" };
    if (method === "DELETE") {
      kept = null;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return new Response(JSON.stringify(kept), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}

const panel = () => {
  render(
    <TakeoffRevisionPanel
      label="EST-0001"
      bidLines={bid}
      rates={rates}
      alternates={{}}
      onApply={() => {}}
      planPath={PATH}
    />,
  );
  fireEvent.click(screen.getByText("Compare a revised takeoff"));
};

it("re-runs a kept plan into the comparison with no file", async () => {
  server(PLAN);
  panel();
  expect(await screen.findByText("framing-plan.json")).toBeTruthy();
  fireEvent.click(screen.getByText("Re-run the takeoff from the kept plan"));
  expect(await screen.findByText(/lines? moved/)).toBeTruthy();
  expect(screen.getByText("Apply to the estimate's lines")).toBeTruthy();
});

it("keeps a plan file, replaces it, and removes it", async () => {
  const calls = server(null);
  panel();
  const input = await screen.findByLabelText("Takeoff plan to keep");
  fireEvent.change(input, {
    target: { files: [new File([PLAN], "lot-12.json", { type: "application/json" })] },
  });
  expect(await screen.findByText("lot-12.json")).toBeTruthy();
  expect(calls.find((c) => c.method === "PUT")?.body).toEqual({
    fileName: "lot-12.json",
    plan: PLAN,
  });
  const revised = JSON.stringify({ walls: [{ id: "Left", length: 384, openings: [] }] });
  fireEvent.change(screen.getByLabelText("Revised takeoff plan"), {
    target: { files: [new File([revised], "lot-12 rev B.json")] },
  });
  expect(await screen.findByText("lot-12 rev B.json")).toBeTruthy();
  fireEvent.click(screen.getByText("Remove the kept plan"));
  expect(await screen.findByLabelText("Takeoff plan to keep")).toBeTruthy();
  expect(calls.map((c) => c.method)).toEqual(["GET", "PUT", "PUT", "DELETE"]);
});

it("refuses a file that is not a plan before sending it", async () => {
  const calls = server(null);
  panel();
  fireEvent.change(await screen.findByLabelText("Takeoff plan to keep"), {
    target: { files: [new File(["section,item\nWalls,stud"], "list.csv")] },
  });
  expect(await screen.findByText(/not a plan JSON file/)).toBeTruthy();
  await waitFor(() => expect(calls.map((c) => c.method)).toEqual(["GET"]));
});

it("edits the kept plan here, keeps it as edited, and re-runs it into the comparison", async () => {
  const calls = server(PLAN);
  panel();
  fireEvent.click(await screen.findByText("Edit the plan here"));
  const length = await screen.findByLabelText("Left length");
  expect((length as HTMLInputElement).value).toBe("24' 0\"");
  fireEvent.change(length, { target: { value: "32'" } });
  fireEvent.click(screen.getByText("Save the edited plan and re-run"));
  expect(await screen.findByText("framing-plan (edited).json")).toBeTruthy();
  expect(await screen.findByText(/lines? moved/)).toBeTruthy();
  const put = calls.find((c) => c.method === "PUT")?.body as { fileName: string; plan: string };
  expect(put.fileName).toBe("framing-plan (edited).json");
  expect(JSON.parse(put.plan).walls[0].length).toBe(384);
  expect(screen.queryByTestId("plan-editor")).toBeNull();
});

it("refuses an edit that does not read, or that the takeoff refuses, and keeps nothing", async () => {
  const calls = server(PLAN);
  panel();
  fireEvent.click(await screen.findByText("Edit the plan here"));
  fireEvent.change(await screen.findByLabelText("Left length"), { target: { value: "forty" } });
  fireEvent.click(screen.getByText("Save the edited plan and re-run"));
  expect(await screen.findByText('Left, length: "forty" is not a length.')).toBeTruthy();
  // a window past the wall's end reads as lengths, but the takeoff refuses it
  fireEvent.change(screen.getByLabelText("Left length"), { target: { value: "24'" } });
  fireEvent.click(screen.getByText("Add a window"));
  fireEvent.change(screen.getByLabelText("Left window 1 offset"), { target: { value: "30'" } });
  fireEvent.click(screen.getByText("Save the edited plan and re-run"));
  expect(await screen.findByText(/The takeoff refused the kept plan/)).toBeTruthy();
  expect(calls.map((c) => c.method)).toEqual(["GET"]);
});
