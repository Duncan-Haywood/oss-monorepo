// @vitest-environment happy-dom
import { EMPTY_PLAN, IR_PHASES } from "@shared/incident-response";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrgInfo } from "../lib/types";
import { IncidentResponsePanel, type IrResponse } from "./IncidentResponse";

const info = (role: OrgInfo["role"] = "owner"): OrgInfo =>
  ({
    org: { id: "org_1", name: "Acme" },
    role,
    profile: { targetLevel: 2 },
    plan: { key: "free", name: "Level 1", level2: false, quality: false },
  }) as unknown as OrgInfo;

const response = (over: Partial<IrResponse> = {}): IrResponse => ({
  today: "2026-11-28",
  plan: null,
  approvalProblems: ["Name the incident response lead."],
  tests: [],
  objectives: [
    {
      objective: "3.6.1[a]",
      text: "an operational incident-handling capability is established.",
      met: false,
      note: "Approve the plan.",
    },
    {
      objective: "3.6.3[a]",
      text: "the incident response capability is tested.",
      met: false,
      note: "Record a first test.",
    },
  ],
  attention: {
    timing: "never",
    lastTest: null,
    nextDue: null,
    certificate: "unnamed",
    certificateExpires: null,
    planApproved: false,
    openActions: 0,
    overdueActions: 0,
  },
  phases: IR_PHASES.map((p) => ({ ...p })),
  kindOptions: [
    { key: "tabletop", label: "Tabletop exercise" },
    { key: "walkthrough", label: "Checklist walkthrough" },
  ],
  intervals: [6, 12, 24],
  defaultExternalAuthorities: "DoD, through the cyber incident report at https://dibnet.dod.mil",
  quotes: { certificate: "", certificateWhere: "" },
  ...over,
});

function setup(data: IrResponse, role: OrgInfo["role"] = "owner") {
  const sent: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      if (init?.method && init.method !== "GET") {
        sent.push({ method: init.method, url, body: JSON.parse(String(init.body ?? "null")) });
        return ok({});
      }
      if (url.endsWith("/incident-response")) return ok(data);
      return new Response("{}", { status: 404 });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <IncidentResponsePanel orgId="org_1" info={info(role)} />
    </QueryClientProvider>,
  );
  return { sent };
}

afterEach(() => vi.unstubAllGlobals());

describe("incident response panel", () => {
  it("writes a plan with the 7012 authorities prefilled", async () => {
    const { sent } = setup(response());
    fireEvent.click(await screen.findByRole("button", { name: "Write the plan" }));
    expect(
      (screen.getByLabelText(/Told outside the company/) as HTMLTextAreaElement).value,
    ).toContain("dibnet.dod.mil");
    fireEvent.change(screen.getByLabelText("Incident response lead"), {
      target: { value: "Dana" },
    });
    fireEvent.change(screen.getByLabelText(/Containment \(3\.6\.1\[e\]\)/), {
      target: { value: "Unplug it" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.method).toBe("PUT");
    expect(sent[0]?.body).toMatchObject({
      lead: "Dana",
      phases: { containment: "Unplug it" },
      certificateExpires: null,
      testIntervalMonths: 12,
    });
  });

  it("lets an admin approve a complete plan and lists problems otherwise", async () => {
    const plan = { ...EMPTY_PLAN, lead: "Dana" };
    const { sent } = setup(response({ plan, approvalProblems: [] }));
    fireEvent.change(await screen.findByLabelText(/Approved by/), { target: { value: "Pat" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve the plan" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ method: "POST", body: { approvedBy: "Pat" } });
  });

  it("records a tabletop test with its phases", async () => {
    const { sent } = setup(response());
    fireEvent.click(await screen.findByRole("button", { name: "Record a test" }));
    fireEvent.change(screen.getByLabelText("Scenario"), { target: { value: "Ransomware" } });
    fireEvent.click(screen.getByLabelText("Detection"));
    fireEvent.click(screen.getByRole("button", { name: "Save test" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.url).toContain("/incident-response/tests");
    expect(sent[0]?.body).toMatchObject({
      heldOn: "2026-11-28",
      kind: "tabletop",
      scenario: "Ransomware",
      phases: ["detection"],
    });
  });

  it("hides editing from viewers", async () => {
    setup(response(), "viewer");
    await screen.findByText(/Plan not approved yet/);
    expect(screen.queryByRole("button", { name: "Write the plan" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Record a test" })).toBeNull();
  });
});
