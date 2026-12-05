// The org dashboard (the first page after sign-in) takes its compliance alerts from
// components/compliance-alerts.tsx, not from the pages they link to: importing a page for its alert
// box makes the dashboard download that whole page (docs/history/payapps-org-page-alerts-perf-2026-11-30.md).
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import * as alerts from "../../src/client/components/compliance-alerts";
import * as documents from "../../src/client/pages/documents";
import * as insurance from "../../src/client/pages/insurance";
import * as subInsurance from "../../src/client/pages/sub-insurance";

it("the org page imports no other page module", () => {
  const src = readFileSync(new URL("../../src/client/pages/org.tsx", import.meta.url), "utf8");
  const pageImports = [...src.matchAll(/from\s+"(\.\/[^"]+)"/g)].map((m) => m[1]);
  expect(pageImports).toEqual([]);
});

it("the pages re-export the moved alerts, queries and wording unchanged", () => {
  expect(insurance.InsuranceAlert).toBe(alerts.InsuranceAlert);
  expect(insurance.insuranceQuery).toBe(alerts.insuranceQuery);
  expect(insurance.statusText).toBe(alerts.statusText);
  expect(documents.DocumentsAlert).toBe(alerts.DocumentsAlert);
  expect(documents.documentsQuery).toBe(alerts.documentsQuery);
  expect(documents.documentStatusText).toBe(alerts.documentStatusText);
  expect(subInsurance.SubInsuranceAlert).toBe(alerts.SubInsuranceAlert);
  expect(subInsurance.subCertificatesQuery).toBe(alerts.subCertificatesQuery);
});
