// A daily report kept with a change order as backup (POST .../change-orders/:coId/daily-report-backup):
// the report with its photos and files as one PDF, or the report alone; listed in the change order's
// files and its history; a copy as of then; viewers cannot attach; another job's report and another
// company's change order are refused.
import type { DailyReportDto, ProjectDetailDto, ProjectDto } from "@shared/api/types";
import { addDays } from "@shared/daily-reports";
import { PdfReader } from "@shared/pdf/reader";
import { describe, expect, it } from "vitest";
import { PdfDocument } from "../../src/worker/services/export/pdf";
import { addToOrg, api, call, createTestUser, setupTenant } from "./helpers";

const yesterday = () => addDays(new Date().toISOString().slice(0, 10), -1);
const latin1 = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join("");

const pdf = (text: string) => {
  const doc = new PdfDocument({ title: text });
  doc.addPage().text(40, 60, text);
  return doc.toBytes();
};

async function job(name = "Mesa Clinic TI") {
  const { orgId, userId: as } = await setupTenant("owner");
  const created = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: { name, gcName: "Copper State Builders", originalContractSumCents: 5_000_000 },
  });
  const base = `/api/orgs/${orgId}/projects/${created.id}`;
  let project = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "Feeders", originalCents: 5_000_000 }] },
  });
  project = await call<ProjectDetailDto>(`${base}/change-orders`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      number: "CO-2",
      description: "Reroute feeders around the new duct",
      items: [{ sovLineId: project.sovLines[0]?.id, amountCents: 240_000 }],
    },
  });
  const report = await call<DailyReportDto>(`${base}/daily-reports`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      reportDate: yesterday(),
      crew: [{ company: null, trade: "Electricians", workers: 4, hoursEach: 8 }],
      workPerformed: "Rerouted feeders around new duct at grid C, per field direction.",
    },
  });
  const coId = project.changeOrders[0]?.id ?? "";
  return {
    orgId,
    as,
    base,
    report,
    coId,
    co: `${base}/change-orders/${coId}`,
    reportPath: `${base}/daily-reports/${report.id}`,
  };
}

function upload(path: string, as: string, name: string, body: Uint8Array, category: string) {
  const form = new FormData();
  form.set("file", new File([body.slice()], name));
  form.set("category", category);
  return api(`${path}/attachments`, { method: "POST", as, body: form });
}

interface Listed {
  items: { id: string; fileName: string; category: string }[];
}

describe("daily report as change order backup", () => {
  it("keeps the report with its files as one backup PDF, listed and in the history", async () => {
    const t = await job();
    const up = await upload(t.reportPath, t.as, "field direction 12.pdf", pdf("FD-12"), "backup");
    expect(up.status).toBe(201);
    const added = await call<{ id: string; fileName: string; category: string }>(
      `${t.co}/daily-report-backup`,
      { method: "POST", as: t.as, expect: 201, json: { reportId: t.report.id } },
    );
    expect(added.fileName).toBe(`daily-report-${yesterday()}-mesa-clinic-ti-with-files.pdf`);
    expect(added.category).toBe("backup");
    const listed = await call<Listed>(`${t.co}/attachments`, { as: t.as });
    expect(listed.items.map((f) => f.fileName)).toContain(added.fileName);
    const res = await api(`${t.co}/attachments/${added.id}`, { as: t.as });
    const bytes = new Uint8Array(await res.arrayBuffer());
    const text = latin1(bytes);
    expect(text).toContain(`(Photos and files for the ${yesterday()} daily report)`);
    expect(text).toContain("(field direction 12.pdf)");
    expect((await PdfReader.open(bytes)).pages().length).toBeGreaterThanOrEqual(3);

    // In the change order's own history, and in its packet's index.
    const history = await call<{ items: { action: string; data: { fileName?: string } }[] }>(
      `${t.co}/history`,
      { as: t.as },
    );
    expect(
      history.items.some(
        (e) => e.action === "change_order_file_added" && e.data.fileName === added.fileName,
      ),
    ).toBe(true);
    const packet = await api(`${t.co}/packet.pdf`, { as: t.as });
    expect(packet.status).toBe(200);
    expect(latin1(new Uint8Array(await packet.arrayBuffer()))).toContain(`(${added.fileName})`);
  });

  it("keeps the report alone when asked, or when it has no files", async () => {
    const t = await job();
    const bare = await call<{ fileName: string }>(`${t.co}/daily-report-backup`, {
      method: "POST",
      as: t.as,
      expect: 201,
      json: { reportId: t.report.id },
    });
    expect(bare.fileName).toBe(`daily-report-${yesterday()}-mesa-clinic-ti.pdf`);
    await upload(t.reportPath, t.as, "photo.pdf", pdf("Photo"), "backup");
    const alone = await call<{ id: string; fileName: string }>(`${t.co}/daily-report-backup`, {
      method: "POST",
      as: t.as,
      expect: 201,
      json: { reportId: t.report.id, withFiles: false },
    });
    // The same name again is kept under its own row (the upload rules number or keep duplicates).
    expect(alone.fileName).toMatch(/^daily-report-.*mesa-clinic-ti.*\.pdf$/);
    const res = await api(`${t.co}/attachments/${alone.id}`, { as: t.as });
    const text = latin1(new Uint8Array(await res.arrayBuffer()));
    expect(text).not.toContain("(photo.pdf)");
  });

  it("refuses viewers, another job's report and another company's change order", async () => {
    const mine = await job("Job A");
    const other = await job("Job B");
    const viewer = await createTestUser();
    await addToOrg(mine.orgId, viewer.id, "viewer");
    expect(
      (
        await api(`${mine.co}/daily-report-backup`, {
          method: "POST",
          as: viewer.id,
          json: { reportId: mine.report.id },
        })
      ).status,
    ).toBe(403);
    // Another company's report on my change order.
    expect(
      (
        await api(`${mine.co}/daily-report-backup`, {
          method: "POST",
          as: mine.as,
          json: { reportId: other.report.id },
        })
      ).status,
    ).toBe(404);
    // Another company's change order.
    expect(
      (
        await api(`${other.co}/daily-report-backup`, {
          method: "POST",
          as: mine.as,
          json: { reportId: mine.report.id },
        })
      ).status,
    ).toBe(404);
    // A change order that is not on this job.
    expect(
      (
        await api(`${mine.base}/change-orders/nope/daily-report-backup`, {
          method: "POST",
          as: mine.as,
          json: { reportId: mine.report.id },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await api(`${mine.co}/daily-report-backup`, {
          method: "POST",
          as: mine.as,
          json: { reportId: mine.report.id, extra: 1 },
        })
      ).status,
    ).toBe(400);
  });
});
