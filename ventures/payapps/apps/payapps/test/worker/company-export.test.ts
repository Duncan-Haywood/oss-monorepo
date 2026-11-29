// "Download all your data" (services/export/company-export.ts): the ZIP through the HTTP API on a
// local D1 and R2, read back with the app's own unzip. Checks what is in it, what is left out
// (credentials, other companies), the attached files with and without ?files=1, and the admin gate.
import type { PayAppDetailDto, ProjectDto } from "@shared/api/types";
import { unzip } from "@shared/sov-import/xlsx";
import { getTableColumns } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  csvCell,
  EXCLUDED_TABLES,
  exportedTables,
  isSecretColumn,
  SPECIAL_TABLES,
  schemaTables,
  zipSafeName,
} from "../../src/worker/services/export/company-export";
import { addToOrg, api, call, createTestUser, setupTenant } from "./helpers";

async function company(name: string) {
  const { orgId, userId: as } = await setupTenant("owner");
  const project = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name,
      gcName: "Harbor Builders",
      originalContractSumCents: 10_000_000,
      retainagePctBps: 1000,
      storedRetainagePctBps: 1000,
    },
  });
  const base = `/api/orgs/${orgId}/projects/${project.id}`;
  await call(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "=Rough-in", originalCents: 10_000_000 }] },
  });
  const app = await call<PayAppDetailDto>(`${base}/pay-apps`, {
    method: "POST",
    as,
    expect: 201,
    json: { periodFrom: "2026-01-01", periodTo: "2026-01-31", applicationDate: "2026-01-31" },
  });
  const form = new FormData();
  form.set("file", new File(["%PDF-1.4 invoice 1042"], "Invoice 1042.pdf"));
  form.set("category", "backup");
  const up = await api(`${base}/pay-apps/${app.id}/attachments`, {
    method: "POST",
    as,
    body: form,
  });
  expect(up.status).toBe(201);
  return { orgId, as, projectId: project.id, payAppId: app.id };
}

async function download(orgId: string, as: string, query = "") {
  const res = await api(`/api/orgs/${orgId}/export${query}`, { as });
  expect(res.status).toBe(200);
  expect(res.headers.get("Content-Type")).toBe("application/zip");
  expect(res.headers.get("Content-Disposition")).toMatch(
    /^attachment; filename=".+-payapps-export-\d{4}-\d{2}-\d{2}\.zip"$/,
  );
  const entries = unzip(await res.arrayBuffer());
  const text = async (name: string) => {
    const get = entries.get(name);
    if (!get) throw new Error(`no ${name} in the ZIP: ${[...entries.keys()].join(", ")}`);
    return new TextDecoder().decode(await get());
  };
  return { entries, text };
}

describe("company data export", () => {
  it("has every record of the company and none of another's", async () => {
    const a = await company("Elm St clinic");
    const b = await company("Other company job");
    const { entries, text } = await download(a.orgId, a.as);
    const data = JSON.parse(await text("data.json")) as {
      tables: Record<string, Record<string, unknown>[]>;
    };
    expect(data.tables.projects?.map((p) => p.name)).toEqual(["Elm St clinic"]);
    expect(data.tables.pay_apps?.map((p) => p.id)).toEqual([a.payAppId]);
    expect(data.tables.sov_lines).toHaveLength(1);
    expect(data.tables.organization?.[0]?.id).toBe(a.orgId);
    expect(data.tables.member?.[0]).toMatchObject({ userId: a.as, role: "owner" });
    expect(String(data.tables.member?.[0]?.email)).toContain("@");
    // Nothing of company B, anywhere in the file.
    const all = JSON.stringify(data);
    expect(all).not.toContain(b.orgId);
    expect(all).not.toContain("Other company job");
    // Excluded tables and secret columns are not there.
    for (const t of Object.keys(EXCLUDED_TABLES)) expect(data.tables[t]).toBeUndefined();
    expect(all).not.toMatch(/tokensEnc|tokenHash|stateHash|r2Key|password/);
    // One CSV per table, the README and the file list.
    expect(entries.has("README.txt")).toBe(true);
    expect(entries.has("csv/projects.csv")).toBe(true);
    expect(entries.has("csv/pay_apps.csv")).toBe(true);
    // A formula-looking description is defused in the CSV, kept as typed in the JSON.
    expect(await text("csv/sov_lines.csv")).toContain("'=Rough-in");
    expect(data.tables.sov_lines?.[0]?.description).toBe("=Rough-in");
    // Without ?files=1 the attachment is listed but not included.
    const files = await text("files.csv");
    expect(files).toContain("Invoice 1042.pdf");
    expect(files).toMatch(/,no,\r\n$/);
    expect([...entries.keys()].some((k) => k.startsWith("files/"))).toBe(false);
  });

  it("includes the attached files with ?files=1", async () => {
    const a = await company("Elm St clinic");
    const { entries, text } = await download(a.orgId, a.as, "?files=1");
    const path = [...entries.keys()].find((k) => k.startsWith("files/pay_app_attachments/"));
    expect(path).toMatch(/Invoice 1042\.pdf$/);
    expect(await text(path ?? "")).toBe("%PDF-1.4 invoice 1042");
    expect(await text("files.csv")).toContain(`,yes,${path}`);
    const data = JSON.parse(await text("data.json")) as {
      tables: Record<string, Record<string, unknown>[]>;
    };
    expect(data.tables.pay_app_attachments?.[0]?.fileInExport).toBe(path);
    expect(await text("README.txt")).toContain("1 of 1 included");
  });

  it("is for admins only", async () => {
    const a = await company("Elm St clinic");
    const editor = await createTestUser();
    await addToOrg(a.orgId, editor.id, "editor");
    expect((await api(`/api/orgs/${a.orgId}/export`, { as: editor.id })).status).toBe(403);
    const admin = await createTestUser();
    await addToOrg(a.orgId, admin.id, "admin");
    expect((await api(`/api/orgs/${a.orgId}/export`, { as: admin.id })).status).toBe(200);
    const stranger = await createTestUser();
    expect((await api(`/api/orgs/${a.orgId}/export`, { as: stranger.id })).status).toBe(404);
  });
});

describe("export table list", () => {
  it("classifies every table in the schema: exported by org_id, special, or excluded with a reason", () => {
    const exported = new Set(exportedTables().map((t) => t.name));
    const unclassified = [...schemaTables().keys()].filter(
      (n) =>
        !exported.has(n) &&
        !(n in EXCLUDED_TABLES) &&
        !(SPECIAL_TABLES as readonly string[]).includes(n),
    );
    expect(unclassified).toEqual([]);
    expect(exported.has("pay_apps")).toBe(true);
    expect(exported.has("lien_waivers")).toBe(true);
  });

  it("never writes a credential column", () => {
    for (const spec of exportedTables()) {
      for (const [key, col] of Object.entries(getTableColumns(spec.table))) {
        if (isSecretColumn(col.name)) expect(spec.omit.has(key)).toBe(true);
      }
    }
    expect(isSecretColumn("tokens_enc")).toBe(true);
    expect(isSecretColumn("token_hash")).toBe(true);
    expect(isSecretColumn("state_hash")).toBe(true);
    expect(isSecretColumn("facts_key")).toBe(false);
    expect(isSecretColumn("plan_key")).toBe(false);
  });

  it("writes safe CSV cells and ZIP names", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-1250")).toBe("-1250");
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
    expect(zipSafeName("../..\\evil:name?.pdf")).toBe("__.._evil_name_.pdf");
  });
});
