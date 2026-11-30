// "Add to cost" on the Inventory page, in the browser: a table bought for $25, hauled home ($40, line 39) and
// stained ($18.60, line 38). The item's cost rises to $83.60, and the Schedule C worksheet's Part III keeps $25
// on line 36 with the additions on lines 38 and 39, as test/worker/added-cost.test.ts checks through the API.
import { expect, test } from "@playwright/test";
import { card, labelled, nav, signUpWithShop } from "./helpers";

test("materials and hauling added to an item land on Part III lines 38 and 39", async ({
  page,
}) => {
  await signUpWithShop(page, { tag: "addcost", shop: "Refinish Row" });
  await nav(page, "Inventory");
  const single = card(page, "Add a single item");
  await single.getByPlaceholder("Title").fill("Coffee table");
  await single.locator('input[type="date"]').fill("2026-11-01");
  await single.getByPlaceholder("Cost, e.g. 4.99").fill("25.00");
  await single.getByRole("button", { name: "Add item" }).click();
  const row = card(page, "Items").getByRole("row", { name: /Coffee table/ });
  await expect(row).toContainText("$25.00");

  await row.getByRole("button", { name: "Add to cost" }).click();
  const panel = page.getByTestId("added-cost");
  await expect(panel).toContainText("Bought for $25.00.");
  for (const [amount, date, kind, note] of [
    ["40.00", "2026-11-01", "other", "hauler"],
    ["18.60", "2026-11-20", "materials", "stain"],
  ] as const) {
    await panel.getByLabel("Amount").fill(amount);
    await panel.getByLabel("Date").fill(date);
    await panel.getByLabel("What").selectOption(kind);
    await panel.getByLabel("Note").fill(note);
    await panel.getByRole("button", { name: "Add to cost" }).click();
    await expect(panel.getByRole("listitem").filter({ hasText: note })).toBeVisible();
  }
  await expect(row).toContainText("$83.60");
  await expect(row).toContainText("incl. $18.60 materials, $40.00 other costs");

  await nav(page, "Schedule C worksheet");
  await labelled(page, "Tax year").fill("2026");
  const part3 = card(page, "Part III: cost of goods sold (inventory at cost)");
  await expect(part3.getByRole("row", { name: /Purchases less cost/ })).toContainText("$25.00");
  await expect(part3.getByRole("row", { name: /Materials and supplies/ })).toContainText("$18.60");
  await expect(part3.getByRole("row", { name: /Other costs/ })).toContainText("$40.00");
  await expect(part3.getByRole("row", { name: /Inventory at end of year/ })).toContainText(
    "$83.60",
  );
});
