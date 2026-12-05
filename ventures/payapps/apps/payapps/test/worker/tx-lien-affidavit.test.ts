// The Texas lien affidavit (§ 53.054, services/payapps/tx-lien-affidavit.ts) through the HTTP API on
// a real local D1: the prefill from the job (the company, the unpaid amount, the owner, the GC, the
// months of unpaid work and only the notices of claim recorded as sent to the owner), the plan gate,
// the PDF with and without the homestead notice, field errors, and tenant isolation.
import type {
  PayAppDetailDto,
  ProjectDetailDto,
  ProjectDto,
  TxLienAffidavitDto,
} from "@shared/api/types";
import { formatCents } from "@shared/money";
import { txMonthName } from "@shared/tx-notices";
import { describe, expect, it } from "vitest";
import { api, call, grantPlan, setupTenant } from "./helpers";

const today = () => new Date().toISOString().slice(0, 10);
const lastMonth = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
};

async function billedTexasJob(orgId: string, as: string, month: string) {
  const created = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Mueller Clinic Fit-Out",
      location: "1900 Aldrich St, Austin TX 78723",
      gcName: "Capitol Builders Inc.",
      gcAddress: "500 W 2nd St, Austin TX 78701",
      ownerName: "Mueller Clinic Holdings LLC",
      originalContractSumCents: 1_000_000,
      retainagePctBps: 1000,
      storedRetainagePctBps: 1000,
    },
  });
  const base = `/api/orgs/${orgId}/projects/${created.id}`;
  const project = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "Electrical", originalCents: 1_000_000 }] },
  });
  const app = await call<PayAppDetailDto>(`${base}/pay-apps`, {
    method: "POST",
    as,
    expect: 201,
    json: { periodFrom: `${month}-01`, periodTo: `${month}-28`, applicationDate: `${month}-28` },
  });
  await call(`${base}/pay-apps/${app.id}/lines`, {
    method: "PUT",
    as,
    json: {
      lines: [
        {
          sovLineId: project.sovLines[0]?.id ?? "",
          workThisPeriodCents: 500_000,
          storedMaterialsCents: 0,
          retainageReleasedCents: 0,
        },
      ],
    },
  });
  await call(`${base}/pay-apps/${app.id}/submit`, { method: "POST", as });
  return base;
}

const FIELDS = {
  county: "Travis",
  affiant: "Maria Lopez, President",
  amountClaimed: "$4,500.00",
  owner: "Mueller Clinic Holdings LLC\n1900 Aldrich St, Austin TX 78723",
  workDescription: "Electrical labor and materials",
  employedBy: "Capitol Builders Inc.\n500 W 2nd St, Austin TX 78701",
  originalContractor: "Capitol Builders Inc.\n500 W 2nd St, Austin TX 78701",
  propertyDescription: "Lot 4, Block B, Mueller Section 12, Travis County, Texas",
  claimant: "Test Mechanical\n9 Oak St, Round Rock TX 78664",
};

describe("Texas lien affidavit", () => {
  it("prefills from the job and its owner notices, needs Crew to print, and prints the PDF", async () => {
    const { orgId, userId: as } = await setupTenant("owner");
    const month = lastMonth();
    const base = await billedTexasJob(orgId, as, month);
    const draft = () => call<TxLienAffidavitDto>(`${base}/notices/tx/lien-affidavit`, { as });

    let o = await draft();
    expect(o.enabled).toBe(false);
    expect(o.notice.citation).toBe("Tex. Prop. Code § 53.054");
    expect(o.outstandingCents).toBeGreaterThan(0);
    expect(o.location).toBe("1900 Aldrich St, Austin TX 78723");
    expect(o.prefill).toMatchObject({
      claimant: "Test Mechanical",
      amountClaimed: formatCents(o.outstandingCents),
      owner: "Mueller Clinic Holdings LLC",
      employedBy: "Capitol Builders Inc.\n500 W 2nd St, Austin TX 78701",
      originalContractor: "Capitol Builders Inc.\n500 W 2nd St, Austin TX 78701",
      workMonths: txMonthName(month),
    });
    // The county and the legal description are the user's; no notice is recorded yet.
    expect(o.prefill).not.toHaveProperty("county");
    expect(o.prefill).not.toHaveProperty("propertyDescription");
    expect(o.prefill).not.toHaveProperty("noticesSent");
    expect(o.unpaidMonthCount).toBe(1);
    expect(o.ownerNoticeCount).toBe(0);
    const free = await api(`${base}/notices/tx/lien-affidavit.pdf`, {
      method: "POST",
      as,
      json: { fields: FIELDS },
    });
    expect(free.status).toBe(402);

    await grantPlan(orgId, "crew", "active");
    const send = (recipient: string, kind: string, tracking: string | null) =>
      call(`${base}/notices/tx/sends`, {
        method: "POST",
        as,
        expect: 201,
        json: {
          kind,
          workMonth: kind === "labor-materials" ? month : null,
          recipient,
          recipientNameAddress: "Someone\n1 Main St, Austin TX",
          method: "certified-mail",
          sentOn: today(),
          tracking,
        },
      });
    await send("owner", "labor-materials", "9589 0710 5270 1111 2222 33");
    await send("original-contractor", "labor-materials", "9589 0710 5270 4444 5555 66");
    o = await draft();
    expect(o.enabled).toBe(true);
    expect(o.ownerNoticeCount).toBe(1);
    expect(o.prefill.noticesSent).toBe(
      `${today()}: notice of claim for unpaid labor or materials, ${txMonthName(month)} work, sent by certified mail (9589 0710 5270 1111 2222 33)`,
    );

    const res = await api(`${base}/notices/tx/lien-affidavit.pdf`, {
      method: "POST",
      as,
      json: { homestead: true, fields: { ...FIELDS, noticesSent: o.prefill.noticesSent } },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Content-Disposition")).toContain("texas-lien-affidavit.pdf");
    const body = await res.text();
    expect(body.startsWith("%PDF-")).toBe(true);
    expect(body).toContain("THIS IS ONLY AN AFFIDAVIT CLAIMING A LIEN");
    expect(body).toContain("Lot 4, Block B, Mueller Section 12");
    expect(body).toContain("sent by certified mail \\(9589 0710");

    const plain = await api(`${base}/notices/tx/lien-affidavit.pdf`, {
      method: "POST",
      as,
      json: { fields: FIELDS },
    });
    expect(plain.status).toBe(200);
    expect(await plain.text()).not.toContain("THIS IS NOT A LIEN");

    // No legal description, or an amount of nothing, is a field error.
    for (const fields of [
      { ...FIELDS, propertyDescription: "" },
      { ...FIELDS, amountClaimed: "$0.00" },
    ]) {
      const bad = await api(`${base}/notices/tx/lien-affidavit.pdf`, {
        method: "POST",
        as,
        json: { fields },
      });
      expect(bad.status).toBe(400);
    }

    // Another company sees nothing.
    const other = await setupTenant("owner");
    const crossed = base.replace(orgId, other.orgId);
    expect((await api(`${crossed}/notices/tx/lien-affidavit`, { as: other.userId })).status).toBe(
      404,
    );
    expect((await api(`${base}/notices/tx/lien-affidavit`, { as: other.userId })).status).toBe(404);
    const steal = await api(`${base}/notices/tx/lien-affidavit.pdf`, {
      method: "POST",
      as: other.userId,
      json: { fields: FIELDS },
    });
    expect(steal.status).toBe(404);
  });

  it("drafts the retainage version from the held retainage, billed months and the original contract's end", async () => {
    const { orgId, userId: as } = await setupTenant("owner");
    const month = lastMonth();
    const base = await billedTexasJob(orgId, as, month);
    const url = `${base}/notices/tx/lien-affidavit?kind=retainage`;
    let o = await call<TxLienAffidavitDto>(url, { as });
    expect(o.kind).toBe("retainage");
    expect(o.notice.id).toBe("TX/lien-affidavit/53.054/retainage");
    // 10% of $5,000 billed is held on the one sent pay app.
    expect(o.retainageHeldCents).toBe(50_000);
    expect(o.prefill.amountClaimed).toBe("$500.00");
    expect(o.prefill.workMonths).toBe(txMonthName(month));
    expect(o.prefill).not.toHaveProperty("originalContractEnded");
    expect(o.originalEndedOn).toBeNull();
    expect(o.notice.fields.map((f) => f.key)).toContain("originalContractEnded");
    // The work version of the same job still claims what is unpaid.
    const work = await call<TxLienAffidavitDto>(`${base}/notices/tx/lien-affidavit`, { as });
    expect(work.kind).toBe("work");
    expect(work.prefill.amountClaimed).toBe(formatCents(work.outstandingCents));

    await grantPlan(orgId, "crew", "active");
    await call(`${base}/notices/tx/retainage-dates`, {
      method: "PUT",
      as,
      json: { contractEndedOn: today(), originalEndedOn: today(), originalEndedHow: "completed" },
    });
    await call(`${base}/notices/tx/sends`, {
      method: "POST",
      as,
      expect: 201,
      json: {
        kind: "retainage",
        workMonth: null,
        recipient: "owner",
        recipientNameAddress: "Mueller Clinic Holdings LLC\n1900 Aldrich St, Austin TX",
        method: "certified-mail",
        sentOn: today(),
        tracking: null,
      },
    });
    o = await call<TxLienAffidavitDto>(url, { as });
    expect(o.prefill.originalContractEnded).toBe(`completed on ${today()}`);
    expect(o.prefill.noticesSent).toBe(
      `${today()}: notice of claim for unpaid retainage, sent by certified mail`,
    );

    const fields = {
      ...FIELDS,
      amountClaimed: o.prefill.amountClaimed ?? "",
      workMonths: o.prefill.workMonths ?? "",
      originalContractEnded: o.prefill.originalContractEnded ?? "",
      noticesSent: o.prefill.noticesSent ?? "",
    };
    const res = await api(`${base}/notices/tx/lien-affidavit.pdf`, {
      method: "POST",
      as,
      json: { retainage: true, fields },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition")).toContain("texas-retainage-lien-affidavit.pdf");
    const body = await res.text();
    expect(body).toContain("LIEN FOR RETAINAGE");
    expect(body).toContain(`was completed on ${today()}`);

    // Without the contract's end or the notices, the retainage version will not print.
    const { originalContractEnded: _e, noticesSent: _n, ...short } = fields;
    const bad = await api(`${base}/notices/tx/lien-affidavit.pdf`, {
      method: "POST",
      as,
      json: { retainage: true, fields: short },
    });
    expect(bad.status).toBe(400);
  });
});
