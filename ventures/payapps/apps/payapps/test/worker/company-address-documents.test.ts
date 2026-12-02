// The company's saved address and phone (company-address-prefill) on the documents a sub sends the
// GC beyond the G702 and the change order request (company-address-estimate-pdfs): the proposal, the
// RFI, the submittal transmittal, the daily report, the T&M ticket and the close-out transmittal.
// Each prints one small line under the company's name, through the real download route; nothing
// extra while the company has saved neither.
import type { EstimateDetailDto, ProjectDto } from "@shared/api/types";
import { beforeAll, describe, expect, it } from "vitest";
import { api, call, grantPlan, setupTenant } from "./helpers";

const LINE = "(4 Mill St, Lansing, MI 48906 - Tel. 517-555-0100) Tj";
const today = () => new Date().toISOString().slice(0, 10);

let as: string;
let org: string;
let job: string;
const docs: Record<string, string> = {};

async function text(path: string): Promise<string> {
  const res = await api(path, { as });
  expect(res.status, path).toBe(200);
  return new TextDecoder("latin1").decode(new Uint8Array(await res.arrayBuffer()));
}

beforeAll(async () => {
  const t = await setupTenant("owner");
  as = t.userId;
  org = `/api/orgs/${t.orgId}`;
  await grantPlan(t.orgId);
  const p = await call<ProjectDto>(`${org}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: { name: "Harbor Lofts", gcName: "Example Builders", originalContractSumCents: 4_000_000 },
  });
  job = `${org}/projects/${p.id}`;

  const est = await call<EstimateDetailDto>(`${org}/estimates`, {
    method: "POST",
    as,
    expect: 201,
    json: { name: "Harbor Lofts drywall", gcName: "Example Builders" },
  });
  docs.proposal = `${org}/estimates/${est.id}/proposal.pdf`;

  const rfi = await call<{ id: string }>(`${job}/rfis`, {
    method: "POST",
    as,
    expect: 201,
    json: { subject: "Soffit height", question: "Is the corridor soffit at 8 ft or 8 ft 6 in?" },
  });
  docs.rfi = `${job}/rfis/${rfi.id}/rfi.pdf`;

  const sub = await call<{ id: string }>(`${job}/submittals`, {
    method: "POST",
    as,
    expect: 201,
    json: { specSection: "09 21 16", title: "Gypsum board product data", type: "product_data" },
  });
  docs.submittal = `${job}/submittals/${sub.id}/transmittal.pdf`;

  const dr = await call<{ id: string }>(`${job}/daily-reports`, {
    method: "POST",
    as,
    expect: 201,
    json: { reportDate: today(), weather: "Clear" },
  });
  docs.daily = `${job}/daily-reports/${dr.id}/report.pdf`;

  const tm = await call<{ id: string }>(`${job}/tm-tickets`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      workDate: today(),
      description: "Patch two openings left by the plumber",
      labor: [{ trade: "Drywall finisher", workers: 1, hoursEach: 2, rateCents: 7500 }],
      material: [],
      equipment: [],
    },
  });
  docs.tm = `${job}/tm-tickets/${tm.id}/ticket.pdf`;

  await call(`${job}/closeout`, {
    method: "POST",
    as,
    expect: 201,
    json: { kind: "warranty", title: "One-year warranty letter" },
  });
  docs.closeout = `${job}/closeout/binder.pdf`;
});

describe("the company's address and phone on the GC's documents", () => {
  const names = ["proposal", "rfi", "submittal", "daily", "tm", "closeout"] as const;

  it("print nothing extra while the company has saved neither", async () => {
    for (const n of names) expect(await text(docs[n] as string), n).not.toContain("Tel. ");
  });

  it("print one line under the company's name once saved", async () => {
    await call(`${org}/company`, {
      method: "PATCH",
      as,
      json: { mailingAddress: "4 Mill St\nLansing, MI 48906", phone: "517-555-0100" },
    });
    for (const n of names) {
      const pdf = await text(docs[n] as string);
      expect(pdf, n).toContain(LINE);
      // Under the name: the company's name is shown before the line in the page's text ops.
      expect(pdf.indexOf("(Test Mechanical) Tj"), n).toBeGreaterThan(-1);
      expect(pdf.indexOf("(Test Mechanical) Tj"), n).toBeLessThan(pdf.indexOf(LINE));
    }
  });
});
