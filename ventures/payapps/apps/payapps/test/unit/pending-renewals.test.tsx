// @vitest-environment happy-dom
// "Renewals to send": one combined draft a GC naming every renewed document it still needs.
import type { CompanyDocumentDto, ProjectDto } from "@shared/api/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PendingRenewalsPanel } from "../../src/client/components/document-renewal-email";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const doc = (over: Partial<CompanyDocumentDto> = {}): CompanyDocumentDto => ({
  id: "lic",
  kind: "contractor_license",
  label: null,
  issuer: "CSLB",
  jurisdiction: "CA",
  classification: "C-10 Electrical",
  number: "1048213",
  effectiveOn: "2026-12-01",
  expiresOn: "2028-11-30",
  notes: null,
  archived: false,
  name: "Contractor's license (CA)",
  status: "current",
  daysLeft: 729,
  files: [],
  holders: [],
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...over,
});

const peak = { projectId: "p1", projectName: "School", gcName: "Peak GC", sentOn: null };
const oldLic = doc({ id: "lic-old", expiresOn: "2026-11-30", archived: true, holders: [peak] });
const bond = doc({
  id: "bond",
  kind: "bonding_letter",
  jurisdiction: null,
  classification: null,
  number: "$2M / $5M",
  issuer: "Granite Surety",
  expiresOn: "2027-11-15",
  name: "Bonding letter",
});
const oldBond = {
  ...bond,
  id: "bond-old",
  expiresOn: "2026-11-15",
  archived: true,
  holders: [peak],
};

function mount(all: CompanyDocumentDto[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith("/holders")) return Response.json({ holders: [] });
      return Response.json({
        items: [
          {
            id: "p1",
            name: "School",
            number: null,
            gcName: "Peak GC",
            gcPmName: null,
            gcPmEmail: "pm@peakgc.example",
          } as unknown as ProjectDto,
        ],
      });
    }),
  );
  const saved = vi.fn();
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <PendingRenewalsPanel
        orgId="org_1"
        all={all}
        from={{ name: "Sam", company: "Ortiz Electric" }}
        today="2026-12-02"
        canEdit
        onSaved={saved}
      />
    </QueryClientProvider>,
  );
  return { calls, saved, view };
}

it("puts both renewed documents in one email to the GC and records each as sent", async () => {
  const lic = doc();
  const { calls, saved } = mount([lic, oldLic, bond, oldBond]);
  const panel = await screen.findByTestId("pending-renewals");
  expect(panel.textContent).toContain("Renewals to send: 1 GC, 2 documents");
  const drafts = screen.getAllByTestId("renewal-email");
  expect(drafts).toHaveLength(1);
  const body = (screen.getByLabelText("Message") as HTMLTextAreaElement).value;
  expect(body).toContain("Document: Bonding letter");
  expect(body).toContain("Document: Contractor's license (CA)");
  const link = screen.getByRole("link", { name: "Open in my email" }) as HTMLElement;
  link.addEventListener("click", (e) => e.preventDefault());
  fireEvent.click(link);
  fireEvent.click(screen.getByRole("button", { name: "Record as sent today" }));
  await waitFor(() => expect(saved).toHaveBeenCalled());
  const puts = calls.filter((x) => x.url.endsWith("/holders"));
  expect(puts.map((p) => p.url)).toEqual([
    "/api/orgs/org_1/documents/bond/holders",
    "/api/orgs/org_1/documents/lic/holders",
  ]);
  for (const p of puts) {
    expect(JSON.parse(String(p.init?.body))).toEqual({
      holders: [{ projectId: "p1", sentOn: "2026-12-02" }],
    });
  }
});

it("shows nothing when every renewal has been recorded as sent", async () => {
  const lic = doc({ holders: [peak] });
  const { view, calls } = mount([lic, oldLic]);
  await waitFor(() => expect(calls.length).toBeGreaterThan(0));
  await new Promise((r) => setTimeout(r, 20));
  expect(view.container.textContent).toBe("");
});
