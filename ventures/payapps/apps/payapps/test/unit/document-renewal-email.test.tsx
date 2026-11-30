// @vitest-environment happy-dom
// "Email GCs" on a company document: one draft a GC, copy or open, then record it as sent.
import type { CompanyDocumentDto, ProjectDto } from "@shared/api/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DocumentEmailsPanel } from "../../src/client/components/document-renewal-email";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const doc = (over: Partial<CompanyDocumentDto> = {}): CompanyDocumentDto => ({
  id: "new",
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

const old = doc({
  id: "old",
  expiresOn: "2026-11-30",
  archived: true,
  status: "expired",
  holders: [
    { projectId: "p1", projectName: "School", gcName: "Peak GC", sentOn: "2024-12-02" },
    { projectId: "p2", projectName: "Clinic TI", gcName: "Sierra Builders", sentOn: null },
  ],
});

const project = (id: string, name: string, gcName: string, pmEmail: string | null) =>
  ({ id, name, number: null, gcName, gcPmName: null, gcPmEmail: pmEmail }) as unknown as ProjectDto;

function mountPanel(d: CompanyDocumentDto, all: CompanyDocumentDto[], canEdit = true) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith("/holders")) return Response.json({ holders: [] });
      return Response.json({
        items: [
          project("p1", "School", "Peak GC", "pm@peakgc.example"),
          project("p2", "Clinic TI", "Sierra Builders", null),
        ],
      });
    }),
  );
  const saved = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DocumentEmailsPanel
        orgId="org_1"
        doc={d}
        all={all}
        from={{ name: "Sam", company: "Ortiz Electric" }}
        today="2026-12-02"
        canEdit={canEdit}
        onSaved={saved}
      />
    </QueryClientProvider>,
  );
  return { calls, saved };
}

it("drafts one email a GC that held the license it renews, addressed from the job's PM", async () => {
  const d = doc();
  mountPanel(d, [d, old]);
  const drafts = await screen.findAllByTestId("renewal-email");
  expect(drafts.map((x) => x.querySelector("h3")?.textContent)).toEqual([
    "Peak GC",
    "Sierra Builders",
  ]);
  const to = screen.getAllByLabelText("To") as HTMLInputElement[];
  expect(to.map((i) => i.value)).toEqual(["pm@peakgc.example", ""]);
  const body = (screen.getAllByLabelText("Message")[0] as HTMLTextAreaElement).value;
  expect(body).toContain("Our Contractor's license (CA) has been renewed.");
  expect(body).toContain("License number: 1048213");
  const link = screen.getAllByRole("link", { name: "Open in my email" })[0] as HTMLAnchorElement;
  expect(link.getAttribute("href")).toMatch(
    /^mailto:pm@peakgc\.example\?subject=Renewed%20Contractor/,
  );
  expect(screen.getByTestId("document-emails").textContent).toContain(
    "does not check a license with the state board",
  );
});

it("records the GC's jobs as sent today on this document after the draft is used", async () => {
  const d = doc();
  const { calls, saved } = mountPanel(d, [d, old]);
  const link = (await screen.findAllByRole("link", { name: "Open in my email" }))[1] as HTMLElement;
  link.addEventListener("click", (e) => e.preventDefault());
  fireEvent.click(link);
  expect(screen.getByText(/show the Contractor's license \(CA\) as on file/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Record as sent today" }));
  await waitFor(() => expect(saved).toHaveBeenCalled());
  const put = calls.find((x) => x.url.endsWith("/holders"));
  expect(put?.url).toBe("/api/orgs/org_1/documents/new/holders");
  expect(put?.init?.method).toBe("PUT");
  expect(JSON.parse(String(put?.init?.body))).toEqual({
    holders: [{ projectId: "p2", sentOn: "2026-12-02" }],
  });
});

it("does not offer recording to a viewer, and warns about the tax ID on a W-9", async () => {
  const w9 = doc({
    kind: "w9",
    jurisdiction: null,
    number: null,
    classification: null,
    expiresOn: null,
    name: "W-9",
    status: "no_expiry",
    holders: old.holders,
  });
  mountPanel(w9, [w9], false);
  const link = (await screen.findAllByRole("link", { name: "Open in my email" }))[0] as HTMLElement;
  link.addEventListener("click", (e) => e.preventDefault());
  fireEvent.click(link);
  expect(screen.queryByRole("button", { name: "Record as sent today" })).toBeNull();
  expect(screen.getByTestId("document-emails").textContent).toContain(
    "shows your taxpayer identification number",
  );
});

it("says to record the jobs first when nobody holds it", async () => {
  const d = doc();
  mountPanel(d, [d]);
  expect(await screen.findByText(/No GC to email/)).toBeTruthy();
});
