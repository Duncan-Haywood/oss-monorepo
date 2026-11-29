// "Download all your company's data": every record a company keeps in PayApps, as one ZIP an admin
// downloads from the Billing page (GET /api/orgs/:orgId/export). Inside:
//
//   README.txt            what each file is, what was left out and why
//   data.json             every table as an array of rows (the same keys the API uses)
//   csv/<table>.csv       the same rows, one spreadsheet per table
//   files.csv             every attached file: which record it belongs to, its size, its path here
//   files/<table>/<id>-<name>   the attached files themselves, when asked for (?files=1), up to
//                         EXPORT_FILE_BYTES_CAP in all; the rest are listed in files.csv as not included
//
// The table list is read from the Drizzle schema itself, so a table added later is exported without
// touching this file as long as it carries `org_id`. A table without one must be listed in
// EXCLUDED_TABLES or SPECIAL_TABLES (company-export.test.ts fails otherwise), so nothing is dropped
// silently. Columns that hold credentials (an encrypted QuickBooks token, a signing link's hash, an
// OAuth state) are never written, whatever table they are in (`isSecretColumn`).

import { zipStored } from "@shared/gc-export/xlsx-write";
import { eq, getTableColumns, getTableName, is } from "drizzle-orm";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import type { AppContext } from "../../context";
import { schema } from "../../db/client";
import { notFound } from "../../lib/errors";

/** Attached files are put in the ZIP up to this many bytes in all; the Worker builds it in memory. */
export const EXPORT_FILE_BYTES_CAP = 25 * 1024 * 1024;

/** Tables that hold no company records, or only credentials and platform bookkeeping. */
export const EXCLUDED_TABLES: Record<string, string> = {
  user: "accounts are people, not company records; each member's name and email are in members",
  session: "sign-in sessions (credentials)",
  account: "password hashes and sign-in providers (credentials)",
  verification: "email verification and password reset codes (credentials)",
  legal_acceptance: "each person's own acceptance of the terms, not a company record",
  signup_source: "where a person's sign-up link came from (our own bookkeeping)",
  admin_audit_log: "the operator's audit trail, not company data",
  billing_events: "raw payment-provider webhook bookkeeping; the plan is in subscriptions",
  pending_checkouts: "short-lived checkout links",
  qbo_oauth_states: "short-lived QuickBooks sign-in states (credentials)",
  onboarding_emails: "which getting-started emails we sent (our own bookkeeping)",
  file_blobs: "the stored bytes of attached files: the files themselves go under files/",
};

/** Company tables keyed by something other than `org_id`, read by `specialRows`. */
export const SPECIAL_TABLES = ["organization", "member", "invitation"] as const;

/** A column is never exported when its name says it holds a credential. */
export function isSecretColumn(sqlName: string): boolean {
  return /(^|_)(token|tokens|secret|password|state_hash|token_hash)(_|$)|_enc$/.test(sqlName);
}

/** Internal storage keys are replaced by the file's path inside the ZIP. */
const STORAGE_KEY_COLUMN = "r2_key";

type Row = Record<string, unknown>;

interface TableSpec {
  name: string;
  table: SQLiteTable;
  /** JS key of the `org_id` column. */
  orgKey: string;
  /** JS keys to leave out. */
  omit: Set<string>;
  /** JS key of `r2_key`, when the table lists attached files. */
  fileKey: string | null;
}

/** Every SQLite table in the schema, by SQL name. */
export function schemaTables(): Map<string, SQLiteTable> {
  const out = new Map<string, SQLiteTable>();
  for (const v of Object.values(schema)) {
    if (is(v, SQLiteTable)) out.set(getTableName(v), v);
  }
  return out;
}

/** The tables read by `org_id`, with the columns each leaves out. */
export function exportedTables(): TableSpec[] {
  const specs: TableSpec[] = [];
  for (const [name, table] of schemaTables()) {
    if (name in EXCLUDED_TABLES || (SPECIAL_TABLES as readonly string[]).includes(name)) continue;
    const cols = getTableColumns(table);
    let orgKey: string | null = null;
    let fileKey: string | null = null;
    const omit = new Set<string>();
    for (const [key, col] of Object.entries(cols)) {
      if (col.name === "org_id") orgKey = key;
      if (col.name === STORAGE_KEY_COLUMN) {
        fileKey = key;
        omit.add(key);
      }
      if (isSecretColumn(col.name)) omit.add(key);
    }
    // Unclassified tables without org_id are caught by the test; at run time they are skipped.
    if (!orgKey) continue;
    specs.push({ name, table, orgKey, omit, fileKey });
  }
  return specs.sort((a, b) => a.name.localeCompare(b.name));
}

/** Plain JSON for a cell: dates as ISO strings, binary never (no exported table has any). */
function plain(v: unknown): unknown {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return null;
  return v;
}

/** One CSV cell, RFC 4180. A leading = + - @ is prefixed with ' so a spreadsheet never runs it. */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = typeof v === "object" ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(columns: string[], rows: Row[]): string {
  const lines = [columns.map(csvCell).join(",")];
  for (const r of rows) lines.push(columns.map((c) => csvCell(r[c])).join(","));
  return `${lines.join("\r\n")}\r\n`;
}

/** A file name safe inside a ZIP on every system: no folders, no control or reserved characters. */
export function zipSafeName(name: string): string {
  const cleaned = name
    // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping them is the point
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, "_")
    .replace(/^\.+/, "_")
    .trim();
  return (cleaned || "file").slice(0, 120);
}

interface FileRef {
  table: string;
  recordId: string;
  fileName: string;
  sizeBytes: number | null;
  storageKey: string;
  path: string;
}

export interface CompanyExport {
  fileName: string;
  zip: Uint8Array;
  tables: { name: string; rows: number }[];
  files: { listed: number; included: number; includedBytes: number };
}

async function specialRows(ctx: AppContext, orgId: string): Promise<Record<string, Row[]>> {
  const { organization, member, invitation, user } = schema;
  const org = await ctx.db.select().from(organization).where(eq(organization.id, orgId)).all();
  const members = await ctx.db
    .select({
      id: member.id,
      userId: member.userId,
      name: user.name,
      email: user.email,
      role: member.role,
      createdAt: member.createdAt,
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, orgId))
    .all();
  const invitations = await ctx.db
    .select()
    .from(invitation)
    .where(eq(invitation.organizationId, orgId))
    .all();
  return { organization: org, member: members, invitation: invitations };
}

const README = (opts: {
  company: string;
  at: string;
  tables: { name: string; rows: number }[];
  withFiles: boolean;
  listed: number;
  included: number;
  skipped: number;
}) =>
  [
    `PayApps export for ${opts.company}`,
    `Made ${opts.at} (UTC).`,
    "",
    "This is every record your company keeps in PayApps, so you have your own copy or can move to",
    "other software. Money is in whole US cents (12345 = $123.45) and percentages in basis points",
    "(1000 = 10%), as PayApps stores them. Dates are ISO 8601.",
    "",
    "  data.json        every table below, as arrays of rows",
    "  csv/<table>.csv  the same rows, one file per table, for Excel or Google Sheets",
    "  files.csv        every attached file, the record it belongs to and its path in this ZIP",
    opts.withFiles
      ? `  files/           the attached files (${opts.included} of ${opts.listed} included${
          opts.skipped
            ? `; the other ${opts.skipped} did not fit in one download and are marked in files.csv: download them from their records`
            : ""
        })`
      : '  files/           not included in this download: choose "with attached files" to include them',
    "",
    "Pay applications, waivers and reports as PDFs are not in this file: download them from each",
    "record, as before. They are rebuilt from the data here.",
    "",
    "Tables (rows):",
    ...opts.tables.map((t) => `  ${t.name} (${t.rows})`),
    "",
    "Left out on purpose:",
    ...Object.entries(EXCLUDED_TABLES).map(([t, why]) => `  ${t}: ${why}`),
    "  any column holding a credential (QuickBooks tokens, signing-link hashes) and internal storage keys",
    "",
  ].join("\n");

/** Builds the export ZIP for one company (the caller has checked the admin role). */
export async function buildCompanyExport(
  ctx: AppContext,
  orgId: string,
  opts: { withFiles: boolean },
): Promise<CompanyExport> {
  const special = await specialRows(ctx, orgId);
  const org = special.organization?.[0] as { name?: string; slug?: string } | undefined;
  if (!org) throw notFound("Organization");

  const data: Record<string, Row[]> = {};
  const columns: Record<string, string[]> = {};
  const fileRefs: FileRef[] = [];

  for (const [name, rows] of Object.entries(special)) {
    data[name] = rows.map((r) =>
      Object.fromEntries(Object.entries(r).map(([k, v]) => [k, plain(v)])),
    );
    columns[name] = rows[0] ? Object.keys(rows[0]) : [];
  }

  for (const spec of exportedTables()) {
    const cols = getTableColumns(spec.table);
    const orgCol = cols[spec.orgKey];
    if (!orgCol) continue;
    // One table at a time: D1 is one database, so parallel statements only queue.
    const raw = (await ctx.db.select().from(spec.table).where(eq(orgCol, orgId)).all()) as Row[];
    const keys = Object.keys(cols).filter((k) => !spec.omit.has(k));
    if (spec.fileKey) keys.push("fileInExport");
    data[spec.name] = raw.map((r) => {
      const out: Row = {};
      for (const k of keys) out[k] = plain(r[k]);
      if (spec.fileKey) {
        const id = String(r.id ?? "");
        const fileName = String(r.fileName ?? "file");
        const path = `files/${spec.name}/${zipSafeName(`${id}-${fileName}`)}`;
        out.fileInExport = path;
        fileRefs.push({
          table: spec.name,
          recordId: id,
          fileName,
          sizeBytes: typeof r.sizeBytes === "number" ? r.sizeBytes : null,
          storageKey: String(r[spec.fileKey] ?? ""),
          path,
        });
      }
      return out;
    });
    columns[spec.name] = keys;
  }

  // Attached files in table order, each one that still fits under the cap (a large file is skipped,
  // smaller ones after it still go in).
  const included = new Set<string>();
  const fileEntries: { name: string; data: Uint8Array }[] = [];
  let includedBytes = 0;
  if (opts.withFiles && ctx.env.FILES) {
    for (const f of fileRefs) {
      if (f.sizeBytes !== null && includedBytes + f.sizeBytes > EXPORT_FILE_BYTES_CAP) continue;
      const obj = await ctx.env.FILES.get(f.storageKey);
      if (!obj) continue;
      const bytes = new Uint8Array(await obj.arrayBuffer());
      if (includedBytes + bytes.byteLength > EXPORT_FILE_BYTES_CAP) continue;
      includedBytes += bytes.byteLength;
      included.add(f.path);
      fileEntries.push({ name: f.path, data: bytes });
    }
  }
  // Every exported file row says whether its file is in this ZIP.
  for (const rows of Object.values(data)) {
    for (const r of rows) {
      if (typeof r.fileInExport === "string" && !included.has(r.fileInExport)) {
        r.fileInExport = opts.withFiles ? "not included (too large for one download)" : "";
      }
    }
  }

  const at = ctx.now().toISOString().slice(0, 19).replace("T", " ");
  const tables = Object.keys(data)
    .sort()
    .map((name) => ({ name, rows: data[name]?.length ?? 0 }));
  const enc = new TextEncoder();
  const filesCsv = toCsv(
    ["table", "recordId", "fileName", "sizeBytes", "inThisZip", "path"],
    fileRefs.map((f) => ({
      table: f.table,
      recordId: f.recordId,
      fileName: f.fileName,
      sizeBytes: f.sizeBytes,
      inThisZip: included.has(f.path) ? "yes" : "no",
      path: included.has(f.path) ? f.path : "",
    })),
  );
  const ordered: Record<string, Row[]> = {};
  for (const t of tables) ordered[t.name] = data[t.name] ?? [];
  const entries = [
    {
      name: "README.txt",
      data: enc.encode(
        README({
          company: org.name ?? "your company",
          at,
          tables,
          withFiles: opts.withFiles,
          listed: fileRefs.length,
          included: included.size,
          skipped: opts.withFiles ? fileRefs.length - included.size : 0,
        }),
      ),
    },
    {
      name: "data.json",
      data: enc.encode(
        JSON.stringify(
          { exportedAt: ctx.now().toISOString(), company: org.name, tables: ordered },
          null,
          1,
        ),
      ),
    },
    ...tables.map((t) => ({
      name: `csv/${t.name}.csv`,
      data: enc.encode(toCsv(columns[t.name] ?? [], data[t.name] ?? [])),
    })),
    { name: "files.csv", data: enc.encode(filesCsv) },
    ...fileEntries,
  ];
  const day = ctx.now().toISOString().slice(0, 10);
  return {
    fileName: `${zipSafeName(org.slug ?? "company")}-payapps-export-${day}.zip`,
    zip: zipStored(entries),
    tables,
    files: { listed: fileRefs.length, included: included.size, includedBytes },
  };
}
