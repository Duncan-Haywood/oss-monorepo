// The org dashboard's three compliance notes (own certificates, company documents, subs'
// certificates), with the queries and status wording they share with their pages. They live here,
// not in pages/insurance.tsx, pages/documents.tsx and pages/sub-insurance.tsx, so the dashboard a
// new subscriber lands on after signing in downloads these few lines instead of all three pages
// (docs/history/payapps-org-page-alerts-perf-2026-11-30.md). The pages import and re-export them.

import type {
  CompanyDocumentDto,
  CompanyDocumentListDto,
  InsuranceCertificateDto,
  InsuranceListDto,
  SubCertificateListDto,
} from "@shared/api/types";
import { dayWord } from "@shared/day-word";
import { vendorKey } from "@shared/sub-certificates";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { api, orgPath } from "../lib/api";

export const insuranceQuery = (orgId: string) => ({
  queryKey: ["insurance", orgId],
  queryFn: () => api<InsuranceListDto>(orgPath(orgId, "/insurance")),
});

export const documentsQuery = (orgId: string) => ({
  queryKey: ["company-documents", orgId],
  queryFn: () => api<CompanyDocumentListDto>(orgPath(orgId, "/documents")),
});

export const subCertificatesQuery = (orgId: string) => ({
  queryKey: ["sub-certificates", orgId],
  queryFn: () => api<SubCertificateListDto>(orgPath(orgId, "/sub-certificates")),
});

export function statusText(c: Pick<InsuranceCertificateDto, "status" | "daysLeft">): string {
  if (c.status === "expired") {
    return c.daysLeft === 0 ? "Expires today" : `Expired ${dayWord(-c.daysLeft)} ago`;
  }
  if (c.status === "expiring") return `Expires in ${c.daysLeft} day${c.daysLeft === 1 ? "" : "s"}`;
  return "Current";
}

export function documentStatusText(d: Pick<CompanyDocumentDto, "status" | "daysLeft">): string {
  const n = d.daysLeft ?? 0;
  if (d.status === "no_expiry") return "No expiry date";
  if (d.status === "expired") return n === 0 ? "Expires today" : `Expired ${dayWord(-n)} ago`;
  if (d.status === "expiring") return `Expires in ${n} day${n === 1 ? "" : "s"}`;
  return "Current";
}

/** On the Projects page: a one-line note while an active certificate is expired or expiring. */
export function InsuranceAlert({ orgId }: { orgId: string }) {
  const list = useQuery(insuranceQuery(orgId));
  const due = (list.data?.items ?? []).filter((c) => !c.archived && c.status !== "current");
  if (due.length === 0) return null;
  const expired = due.filter((c) => c.status === "expired");
  return (
    <div
      role="status"
      className={`mb-4 rounded border p-3 text-sm ${expired.length ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`}
    >
      {due.map((c) => `${c.name}: ${statusText(c).toLowerCase()} (${c.expiresOn})`).join("; ")}.{" "}
      <Link to="/orgs/$orgId/insurance" params={{ orgId }} className="underline">
        Insurance certificates
      </Link>
    </div>
  );
}

/** On the Projects page: a one-line note while an active document is expired or expiring. */
export function DocumentsAlert({ orgId }: { orgId: string }) {
  const list = useQuery(documentsQuery(orgId));
  const due = (list.data?.items ?? []).filter(
    (d) => !d.archived && (d.status === "expired" || d.status === "expiring"),
  );
  if (due.length === 0) return null;
  const expired = due.some((d) => d.status === "expired");
  return (
    <div
      role="status"
      className={`mb-4 rounded border p-3 text-sm ${expired ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`}
    >
      {due
        .map((d) => `${d.name}: ${documentStatusText(d).toLowerCase()} (${d.expiresOn})`)
        .join("; ")}
      .{" "}
      <Link to="/orgs/$orgId/documents" params={{ orgId }} className="underline">
        Licenses and documents
      </Link>
    </div>
  );
}

/** On the Projects page: a one-line note while a sub on an open job lacks a current certificate. */
export function SubInsuranceAlert({ orgId }: { orgId: string }) {
  const list = useQuery(subCertificatesQuery(orgId));
  const gaps = list.data?.gaps ?? [];
  if (gaps.length === 0) return null;
  const subs = new Set(gaps.map((g) => vendorKey(g.vendor))).size;
  const urgent = gaps.some((g) => g.problem !== "expiring");
  return (
    <div
      role="status"
      className={`mb-4 rounded border p-3 text-sm ${urgent ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`}
    >
      {subs} sub{subs === 1 ? "" : "s"} on open jobs without a current insurance certificate on
      file.{" "}
      <Link to="/orgs/$orgId/sub-insurance" params={{ orgId }} className="underline">
        Subcontractors' insurance
      </Link>
    </div>
  );
}
