// The free corrective action log template on the machine-shop guides site
// (ventures/machine-shop-guides/corrective-action-log-template.xlsx, built by ca-log-template.mjs)
// says CMMC Workspace reads it as it is. This holds it to that: the blank template and a copy with
// invented rows (fixtures/ca-log/filled.xlsx, the same builder) go through the import exactly as the
// browser sends them (readXlsx, gridToCsv, planCaImport).
//
// The production deploy (priv-cmmc-deploy.yml) checks out ventures/cmmc alone, so the guides'
// files are absent there: the suite is skipped then, as level1-parity.test.ts is, and runs in
// every full checkout (PR CI, local runs), where the template and the app meet.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CA_COLUMN_KINDS, planCaImport } from "./ca-import";
import { gridToCsv } from "./controls/sheet-import";
import { readXlsx } from "./xlsx";

const GUIDES = new URL("../../../../../machine-shop-guides/", import.meta.url);
const TODAY = "2026-11-30";
const present = existsSync(fileURLToPath(new URL("corrective-action-log-template.xlsx", GUIDES)));

async function sheets(path: string) {
  return (await readXlsx(readFileSync(new URL(path, GUIDES)))).map((s) => ({
    name: s.name,
    csv: gridToCsv(s.grid),
  }));
}

describe.skipIf(!present)("the free corrective action log template", () => {
  it("is an empty log with every column the import reads", async () => {
    const [log, ...rest] = await sheets("corrective-action-log-template.xlsx");
    expect(log?.name).toBe("Corrective action log");
    const plan = planCaImport(log?.csv ?? "", TODAY);
    for (const k of CA_COLUMN_KINDS) expect(plan.columns[k], k).not.toBeNull();
    expect(plan.rows).toHaveLength(0);
    // Only "no rows", never a formula left uncalculated or a missing column.
    expect(plan.issues.map((i) => i.message)).toEqual([
      "No corrective-action rows were found under the header.",
    ]);
    // The other sheets never read as a log, so the import's sheet choice cannot land on them.
    for (const s of rest) expect(planCaImport(s.csv, TODAY).rows, s.name).toHaveLength(0);
  });

  it("brings typed rows in, formulas' saved results included, by the log's rules", async () => {
    const [log] = await sheets("fixtures/ca-log/filled.xlsx");
    const plan = planCaImport(log?.csv ?? "", TODAY);
    expect(plan.rows.map((r) => r.line)).toEqual([5, 6, 7, 8]);
    const at = (line: number) => plan.rows.find((r) => r.line === line);
    expect(at(5)?.ref).toBe("CAR-001");
    expect(at(5)?.ownerCell).toBe("Sam Ortiz");
    expect(at(5)?.fields).toMatchObject({
      source: "customer_return",
      clauseId: "iso9001-8.7",
      raisedOn: "2026-06-02",
      completedOn: "2026-06-20",
      verifyDueOn: "2026-09-18",
      verifiedOn: "2026-09-20",
      verifiedByName: "Lee Park",
      effective: true,
      closedOn: "2026-09-21",
    });
    expect(at(6)?.fields).toMatchObject({
      source: "internal_audit",
      clauseId: "iso9001-7.1.5",
      completedOn: "2026-11-10",
      verifyDueOn: "2027-02-08",
      verifiedOn: null,
      closedOn: null,
    });
    expect(at(7)?.ref).toBe("");
    expect(at(7)?.fields).toMatchObject({ source: "supplier", dueOn: "2026-12-20" });
    // A check dated before the action was done is held back, and the preview says so.
    expect(at(8)?.fields).toMatchObject({ completedOn: "2026-08-15", verifiedOn: null });
    expect(plan.issues.map((i) => i.line)).toEqual([8]);
  });
});
