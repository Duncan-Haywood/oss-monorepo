// A T&M ticket started from the day's daily report: the report's "T&M ticket" link opens a new
// ticket with the report's date and the contractor's own crew as labor lines; another company's
// crew is named and left off (docs/TM-TICKETS.md, "Started from a daily report").
import { expect, test } from "@playwright/test";
import { box, createJob, signUpWithCompany } from "./helpers";

test("a daily report's own crew starts a T&M ticket", async ({ page }) => {
  await signUpWithCompany(page, { tag: "tm-daily", company: "Sparks Electric" });
  await createJob(page, {
    name: "Riverside Clinic",
    number: "2207",
    gc: "Acme Builders",
    owner: "Riverside Health",
    contractSum: "250000",
  });
  const jobUrl = page.url();
  await page.goto(`${jobUrl}/daily-reports`);
  await page.getByRole("button", { name: "New daily report" }).click();
  await box(page, "Company").first().fill("");
  await box(page, "Trade").first().fill("Electricians");
  await box(page, "Workers").first().fill("3");
  await page.getByRole("button", { name: "Add a crew line" }).click();
  await box(page, "Company").nth(1).fill("Acme Builders");
  await box(page, "Trade").nth(1).fill("Laborers");
  await box(page, "Workers").nth(1).fill("2");
  await page.getByRole("button", { name: "Save report" }).click();

  await page.getByRole("link", { name: "T&M ticket" }).click();
  await page.waitForURL(/\/tm-tickets\?fromReport=/);
  await expect(page.getByRole("heading", { name: "New T&M ticket" })).toBeVisible();
  const banner = page.getByRole("status").filter({ hasText: "Crew copied from the daily report" });
  await expect(banner).toContainText("24 man-hours");
  await expect(banner).toContainText("Left off: Acme Builders");
  await expect(page.getByRole("textbox", { name: "Trade" }).first()).toHaveValue("Electricians");

  // Cut the hours to the extra work, describe it and save.
  await page.getByRole("textbox", { name: "Hours each" }).first().fill("2");
  await page
    .getByRole("textbox", { name: "Extra work performed" })
    .fill("Relocate two receptacles");
  await page.getByRole("button", { name: "Save ticket" }).click();
  await expect(page.getByText("Relocate two receptacles").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "New T&M ticket" })).toHaveCount(0);
});
