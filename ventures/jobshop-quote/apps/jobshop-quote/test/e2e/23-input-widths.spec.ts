// A sized field (`<Input className="w-20">`) renders at the width its utility asks for. The field
// classes in components/ui.tsx used to carry `w-full` as well, and Tailwind orders `w-full` after
// `w-<n>` in the same layer, so every sized field ran the width of its cell: shop load's "Hours a day"
// box was 358 to 511 px wide at 1280 for a two-digit number (53 px, squeezed, on a phone), and
// Win/loss's range picker took a third of the header and pushed "Download CSV" onto a line of its own.
import { devices, expect, type Page, test } from "@playwright/test";
import { addBasicRateCard, signUpWithShop } from "./helpers";

async function sizedFields(page: Page) {
  return page.locator("main :is(input, select, textarea)").evaluateAll((els) =>
    els.flatMap((el) => {
      const m = /(?:^|\s)w-(\d+)(?:\s|$)/.exec(el.className);
      if (!m || el.getClientRects().length === 0) return [];
      const want = Number(m[1]) * 4; // Tailwind's spacing step is 0.25rem = 4px
      const got = Math.round(el.getBoundingClientRect().width);
      const name = el.getAttribute("aria-label") ?? el.getAttribute("placeholder") ?? el.id;
      return [{ name, want, got }];
    }),
  );
}

async function check(page: Page) {
  const { orgPath } = await signUpWithShop(page, { tag: "widths", shop: "Width Machining" });
  await addBasicRateCard(page);

  await page.goto(`${orgPath}/shop-load`);
  await expect(page.getByLabel("Hours per day").first()).toBeVisible();
  await page.waitForLoadState("networkidle");
  const fields = await sizedFields(page);
  expect(fields.length).toBeGreaterThan(0);
  expect(fields.filter((f) => Math.abs(f.got - f.want) > 1)).toEqual([]);

  // `w-auto`: the range picker is as wide as its longest option, not a third of the header.
  await page.goto(`${orgPath}/win-loss`);
  const range = page.getByLabel("Decided within");
  await expect(range).toBeVisible();
  const box = await range.boundingBox();
  expect(box?.width).toBeLessThan(200);
}

test.describe("on a laptop", () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  test("sized fields keep their width", async ({ page }) => {
    await check(page);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: devices["iPhone 13"].viewport, hasTouch: true, isMobile: true });
  test("sized fields keep their width", async ({ page }) => {
    await check(page);
  });
});
