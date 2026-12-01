// The company's mailing address and telephone (migration 0121, src/shared/company-contact.ts):
// read by any member, set by admins only, never across companies, and filled into the address and
// telephone blanks of the state waivers and notices, the Miller Act notice and the Texas affidavit.

import type { CompanyDto, PayAppDetailDto, ProjectDetailDto, ProjectDto } from "@shared/api/types";
import { beforeAll, describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, grantPlan, setupTenant } from "./helpers";

let as: string;
let orgId: string;
let job: string;
let appId: string;
let company: string;

type Prefilled = { prefill: Record<string, string | number> };

beforeAll(async () => {
  const t = await setupTenant("owner");
  as = t.userId;
  orgId = t.orgId;
  company = `/api/orgs/${orgId}/company`;
  await grantPlan(orgId);
  const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: { name: "Harbor Lofts", gcName: "Example Builders", originalContractSumCents: 4_000_000 },
  });
  job = `/api/orgs/${orgId}/projects/${p.id}`;
  const d = await call<ProjectDetailDto>(`${job}/sov-lines`, {
    method: "POST",
    as,
    expect: 201,
    json: { itemNumber: "1", description: "Drywall", originalCents: 4_000_000 },
  });
  const app = await call<PayAppDetailDto>(`${job}/pay-apps`, {
    method: "POST",
    as,
    expect: 201,
    json: { periodFrom: "2026-10-01", periodTo: "2026-10-31", applicationDate: "2026-10-31" },
  });
  appId = app.id;
  await call(`${job}/pay-apps/${app.id}/lines`, {
    method: "PUT",
    as,
    json: {
      lines: [
        {
          sovLineId: d.sovLines[0]?.id,
          workThisPeriodCents: 1_000_000,
          storedMaterialsCents: 0,
          retainageReleasedCents: 0,
        },
      ],
    },
  });
});

describe("the company's mailing address and phone", () => {
  it("start blank, and the forms keep the name alone", async () => {
    expect(await call<CompanyDto>(company, { as })).toEqual({
      name: "Test Mechanical",
      mailingAddress: null,
      phone: null,
    });
    const mi = await call<Prefilled>(`${job}/pay-apps/${appId}/waivers?state=MI`, { as });
    expect(mi.prefill.claimantAddress).toBeUndefined();
    const wy = await call<Prefilled>(`${job}/notices?state=WY`, { as });
    expect(wy.prefill.claimantContact).toBe("Test Mechanical");
  });

  it("save once and fill the waivers', notices', Miller and Texas blanks", async () => {
    const saved = await call<CompanyDto>(company, {
      method: "PATCH",
      as,
      json: { mailingAddress: " 12 Shop Rd \n\n Lansing, MI 48906 ", phone: " 517-555-0100 " },
    });
    const address = "12 Shop Rd\nLansing, MI 48906";
    expect(saved).toMatchObject({ mailingAddress: address, phone: "517-555-0100" });

    const mi = await call<Prefilled>(`${job}/pay-apps/${appId}/waivers?state=MI`, { as });
    expect(mi.prefill).toMatchObject({
      claimantName: "Test Mechanical",
      claimantAddress: address,
      claimantPhone: "517-555-0100",
    });
    const mo = await call<Prefilled>(`${job}/pay-apps/${appId}/waivers?state=MO`, { as });
    expect(mo.prefill).toMatchObject({ signerAddress: address, signerPhone: "517-555-0100" });

    const fl = await call<Prefilled>(`${job}/notices?state=FL`, { as });
    expect(fl.prefill).toMatchObject({ lienorName: "Test Mechanical", lienorAddress: address });
    const wy = await call<Prefilled>(`${job}/notices?state=WY`, { as });
    expect(wy.prefill.claimantContact).toBe(`Test Mechanical\n${address}\nTel. 517-555-0100`);
    const ca = await call<Prefilled>(`${job}/notices?state=CA`, { as });
    expect(ca.prefill.claimant).toBe(`Test Mechanical\n${address}`);
    // The Texas notices of claim keep the name alone in their name blank.
    const txn = await call<Prefilled>(`${job}/notices?state=TX`, { as });
    expect(txn.prefill.claimantName).toBe("Test Mechanical");

    const tx = await call<Prefilled>(`${job}/notices/tx/lien-affidavit`, { as });
    expect(tx.prefill.claimant).toBe(`Test Mechanical\n${address}`);
    const miller = await call<Prefilled>(`${job}/notices/miller`, { as });
    expect(miller.prefill.claimant).toBe(`Test Mechanical\n${address}`);

    // The G702 summary prints it under "From (contractor)" on one line; with the phone this one is
    // wider than the column, so the phone is the part left out.
    const pdf = await api(`${job}/pay-apps/${appId}/application.pdf`, { as });
    expect(pdf.status).toBe(200);
    const g702 = new TextDecoder().decode(await pdf.arrayBuffer());
    expect(g702).toContain("(12 Shop Rd, Lansing, MI 48906) Tj");
    expect(g702).not.toContain("Tel. 517-555-0100");
  });

  it("keep a field left out, clear a blank, refuse an overlong value", async () => {
    const kept = await call<CompanyDto>(company, { method: "PATCH", as, json: { phone: "" } });
    expect(kept).toMatchObject({ mailingAddress: "12 Shop Rd\nLansing, MI 48906", phone: null });
    const long = await api(company, {
      method: "PATCH",
      as,
      json: { mailingAddress: "x".repeat(301) },
    });
    expect(long.status).toBe(400);
    const mi = await call<Prefilled>(`${job}/pay-apps/${appId}/waivers?state=MI`, { as });
    expect(mi.prefill.claimantPhone).toBeUndefined();
  });

  it("are read by any member and set by admins only", async () => {
    const editor = await createTestUser();
    await addToOrg(orgId, editor.id, "editor");
    const read = await call<CompanyDto>(company, { as: editor.id });
    expect(read.mailingAddress).toBe("12 Shop Rd\nLansing, MI 48906");
    const write = await api(company, {
      method: "PATCH",
      as: editor.id,
      json: { mailingAddress: "Elsewhere" },
    });
    expect(write.status).toBe(403);
  });

  it("are never read or set from another company", async () => {
    const other = await setupTenant("owner");
    expect([403, 404]).toContain((await api(company, { as: other.userId })).status);
    const set = await api(company, {
      method: "PATCH",
      as: other.userId,
      json: { mailingAddress: "Elsewhere" },
    });
    expect([403, 404]).toContain(set.status);
    const theirs = await call<CompanyDto>(`/api/orgs/${other.orgId}/company`, {
      as: other.userId,
    });
    expect(theirs.mailingAddress).toBeNull();
    expect((await call<CompanyDto>(company, { as })).mailingAddress).toBe(
      "12 Shop Rd\nLansing, MI 48906",
    );
  });
});
