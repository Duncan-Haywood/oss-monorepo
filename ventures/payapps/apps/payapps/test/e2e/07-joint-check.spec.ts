// A joint check, in the browser: the GC pays the application with one check made out to the sub and
// its supplier. The whole check is recorded with the supplier's share, the payments table says what
// went to the supplier and what was kept, the panel names the supplier's unconditional waiver as
// next (on the Free plan, with the line saying the list comes with Crew), and the cash page counts
// the share apart from the cash kept.
import { expect, test } from "@playwright/test";
import { addSovLines, createJob, signUpWithCompany } from "./helpers";

test("a joint check is recorded whole, with the supplier's share counted apart", async ({
  page,
}) => {
  page.on("dialog", (d) => d.accept());
  await signUpWithCompany(page, { tag: "joint", company: "Harbor Roofing LLC" });
  await createJob(page, {
    name: "Bayview Warehouse",
    number: "3105",
    gc: "Granite Builders",
    owner: "Bayview Logistics",
    contractSum: "80,000",
  });
  await addSovLines(page, [["1", "Roofing", "80,000"]]);
  await page.getByRole("button", { name: "New pay application" }).click();
  await page.waitForURL(/\/pay-apps\/[^/]+$/);
  // $20,000 of work, 10% retainage: line 8 is $18,000.
  await page.getByRole("textbox", { name: "Work this period, item 1" }).fill("20,000");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: /Pay application #1 submitted/ }),
  ).toBeVisible();

  const payments = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Payments received", level: 2 }),
  });
  await payments.getByRole("textbox", { name: "Amount ($)" }).fill("18,000");
  await payments.getByRole("textbox", { name: "Check # or reference" }).fill("5521");
  await payments.getByRole("checkbox", { name: /Joint check/ }).check();
  // A share above the check is refused before it is sent.
  await payments
    .getByRole("textbox", { name: "Supplier on the check" })
    .fill("Coastal Roof Supply");
  await payments.getByRole("textbox", { name: "Supplier's share ($)" }).fill("18,500");
  await payments.getByRole("button", { name: "Record payment" }).click();
  await expect(payments).toContainText(
    "Coastal Roof Supply's share cannot be more than the $18,000.00 check",
  );
  await payments.getByRole("textbox", { name: "Supplier's share ($)" }).fill("6,500");
  await payments.getByRole("button", { name: "Record payment" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: /Pay application #1 paid/ }),
  ).toBeVisible();
  await expect(payments).toContainText(
    "Joint check with Coastal Roof Supply: $6,500.00 to them, $11,500.00 kept",
  );
  await expect(payments).toContainText("Coastal Roof Supply, $6,500.00");
  await expect(payments).toContainText(
    "Tracking lower-tier waivers comes with lien waivers on the Crew plan and up.",
  );

  await page.getByRole("link", { name: "← Bayview Warehouse" }).click();
  await page.getByRole("link", { name: "← Projects" }).click();
  await page.getByRole("link", { name: "Cash and retainage" }).click();
  await expect(page.getByRole("main")).toContainText(
    "$6,500.00 of it went to suppliers on joint checks",
  );
});
