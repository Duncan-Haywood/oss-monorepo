// "Returned to the store" on the Inventory page, in the browser: a $30 estate-sale lot of three items split
// evenly; the bell goes back for $8 (the dealer kept $2). The bell leaves, the lot's total drops to $22 and the
// two left carry $11 each, as test/worker/return-to-store.test.ts checks through the API.
import { expect, test } from "@playwright/test";
import { card, nav, signUpWithShop } from "./helpers";

test("an item taken back leaves and lowers its lot by the refund", async ({ page }) => {
  await signUpWithShop(page, { tag: "returned", shop: "Back Again Goods" });
  await nav(page, "Inventory");
  const lot = card(page, /Add a lot/);
  await lot.getByPlaceholder("Lot name").fill("Estate sale haul");
  await lot.locator('input[type="date"]').fill("2026-01-02");
  await lot.getByPlaceholder("Total cost, e.g. 120.00").fill("30.00");
  await lot.locator("textarea").fill("Blue glass vase\nCandle holders\nBrass bell");
  await lot.getByRole("button", { name: "Add lot" }).click();
  const items = card(page, "Items");
  const bell = items.getByRole("row", { name: /Brass bell/ });
  await expect(bell).toContainText("$10.00");

  const answers = ["2026-01-09", "8.00"];
  page.on("dialog", (d) => d.accept(answers.shift()));
  await bell.getByRole("button", { name: "Returned to the store" }).click();
  await expect(bell).toHaveCount(0);
  await expect(items.getByRole("row", { name: /Blue glass vase/ })).toContainText("$11.00");
  await expect(items.getByRole("row", { name: /Candle holders/ })).toContainText("$11.00");
  await expect(card(page, /Lots/).getByRole("row", { name: /Estate sale haul/ })).toContainText(
    "$22.00",
  );
});
