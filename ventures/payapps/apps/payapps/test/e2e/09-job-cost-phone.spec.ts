// The job cost page on a 390 px phone: a project manager checks a line's budget, cost and what is left
// from the truck. The line, cost-type, purchase-order and cost tables stack each row as a block (no box
// scrolls sideways inside its card), and a line's other figures open with "More".
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { addSovLines, createJob, signUpWithCompany } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const APP_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * Job costing is a Crew feature and the offline e2e server has no billing provider, so the company is
 * put on Crew with the row a paid checkout's webhook writes (the same step as test/stills). Never a real
 * account.
 */
function crewPlan(orgId: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(orgId)) throw new Error(`unexpected org id ${orgId}`);
  const now = Date.now();
  execFileSync(
    "pnpm",
    [
      "exec",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--persist-to",
      ".wrangler/e2e",
      "--command",
      `INSERT INTO subscriptions (org_id, plan_key, status, created_at, updated_at) VALUES ('${orgId}', 'crew', 'active', ${now}, ${now})`,
    ],
    { cwd: APP_ROOT, stdio: "pipe", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
  );
}

/** Boxes inside these cards that scroll sideways (overflow auto or scroll with wider content). */
async function sidewaysBoxes(page: Page, ids: string[]) {
  return page.evaluate(
    (ids) =>
      ids.flatMap((id) => {
        const card = document.getElementById(id);
        if (!card) return [`#${id}: missing`];
        return [card, ...card.querySelectorAll("*")]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .filter((el) => ["auto", "scroll"].includes(getComputedStyle(el).overflowX))
          .map((el) => `#${id}: ${el.scrollWidth}px of content in a ${el.clientWidth}px box`);
      }),
    ids,
  );
}

test("the job cost page's tables fit a phone", async ({ page }) => {
  const { orgId } = await signUpWithCompany(page, { tag: "jcphone", company: "Phone Cost Co" });
  await createJob(page, {
    name: "Maple Clinic TI",
    number: "JC-1",
    gc: "Northline",
    owner: "Maple LLC",
    contractSum: "185,000",
  });
  await addSovLines(page, [
    ["1", "Rough electrical", "120,000"],
    ["2", "Lighting fixtures and trim", "65,000"],
  ]);
  crewPlan(orgId);
  await page.goto(`${new URL(page.url()).pathname}/job-cost`);
  await expect(page.getByRole("heading", { level: 1, name: "Job cost" })).toBeVisible();

  // Budgets, a cost-type split, a purchase order and a cost, so every table has rows to measure.
  await page.getByRole("button", { name: "Edit budgets and estimates" }).click();
  await page.getByLabel("Budget for 1").fill("96,000");
  await page.getByLabel("Budget for 2").fill("52,000");
  await page.getByLabel("Cost to complete for 2").fill("41,500");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#lines")).toContainText("$96,000.00");

  await page.getByLabel("Line to split by cost type").selectOption({ label: "1 Rough electrical" });
  await page.getByLabel("Labor budget for 1").fill("61,000");
  await page.getByLabel("Material budget for 1").fill("35,000");
  await page.locator("#cost-types").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#cost-types")).toContainText("Split total $96,000.00");

  const pos = page.locator("#commitments");
  await pos.getByLabel("Number").fill("PO-1042");
  await pos.getByLabel("Vendor or subcontractor").fill("Graybar Supply");
  await pos.getByLabel("Amount").fill("18,500");
  await pos.getByLabel("Line").selectOption({ label: "1 Rough electrical" });
  await pos.getByRole("button", { name: "Add", exact: true }).click();
  await expect(pos).toContainText("PO PO-1042 Graybar Supply");

  const costs = page.locator("#costs");
  await costs.getByLabel("Amount").fill("7,240.50");
  await costs.getByLabel("Line").selectOption({ label: "1 Rough electrical" });
  await costs.getByLabel("Against").selectOption({ label: "PO PO-1042 Graybar Supply" });
  await costs.getByLabel("Description").fill("Wire and boxes, first delivery");
  await costs.getByRole("button", { name: "Add cost" }).click();
  await expect(costs).toContainText("Wire and boxes, first delivery");
  await page.waitForLoadState("networkidle");

  // Before-and-after stills for the polish note (E2E_SHOTS=<dir>); not part of the assertion.
  const shots = process.env.E2E_SHOTS;
  if (shots) {
    mkdirSync(shots, { recursive: true });
    for (const id of ["lines", "cost-types", "commitments", "costs"]) {
      await page.locator(`#${id}`).screenshot({ path: join(shots, `job-cost-${id}.png`) });
    }
  }

  const wide = await sidewaysBoxes(page, ["lines", "cost-types", "commitments", "costs"]);
  expect(wide, wide.join("\n")).toEqual([]);

  // A line shows budget, cost and remaining; the rest opens with "More" and closes with "Less".
  const lines = page.locator("#lines");
  // Line 1: the phone cell reads "Remaining" over the amount (the desktop column is hidden).
  await expect(lines.locator("div", { hasText: /^Remaining\$88,759\.50$/ })).toBeVisible();
  await expect(lines.getByTitle(/^Typed /)).toBeHidden(); // line 2's cost to complete
  await lines.getByRole("button", { name: "More for line 2" }).click();
  await expect(lines.getByTitle(/^Typed /)).toBeVisible();
  await lines.getByRole("button", { name: "Less for line 2" }).click();
  await expect(lines.getByTitle(/^Typed /)).toBeHidden();

  if (shots) {
    // The opened line, and desktop (the table as it was) for the note.
    await lines.getByRole("button", { name: "More for line 2" }).click();
    await lines.screenshot({ path: join(shots, "job-cost-lines-more.png") });
    await page.setViewportSize({ width: 1280, height: 900 });
    await lines.screenshot({ path: join(shots, "job-cost-lines-desktop.png") });
  }
});
