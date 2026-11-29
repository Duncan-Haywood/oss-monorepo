// Resellers keep books from a phone between sourcing runs. At an iPhone's width every page of the shop
// must fit without the page itself scrolling sideways, and no table may scroll sideways inside its
// own card either: wide tables of figures stack one block per row (.table-stack in styles.css).
import { devices, expect, test } from "@playwright/test";
import { card, importReport, labelled, nav, signUpWithShop } from "./helpers";

test.use({ viewport: devices["iPhone 13"].viewport, hasTouch: true, isMobile: true });

const PAGES = [
  ["", "Profit & loss"],
  ["/imports", "Imports"],
  ["/sales", "Sales"],
  ["/inventory", "Inventory & cost of goods"],
  ["/stock", "Stock report"],
  ["/mileage", "Mileage log"],
  ["/expenses", null],
  ["/schedule-c", "Schedule C worksheet"],
  ["/estimated-tax", "Quarterly estimated tax"],
  ["/1099k", null],
  ["/members", null],
  ["/billing", "Billing"],
  ["/settings", "Shop settings"],
] as const;

test("every shop page fits a phone's width", async ({ page }) => {
  const { orgPath } = await signUpWithShop(page, { tag: "phone", shop: "Pocket Resale" });
  await importReport(
    page,
    "eBay: Transaction report (Payments > Reports)",
    "ebay-transaction-report.csv",
  );
  await expect(page.getByText(/other charges? imported/)).toBeVisible();
  // A lot with items, so the Inventory page's Lots and Items tables have rows to measure.
  await nav(page, "Inventory");
  const lot = card(page, /Add a lot/);
  await lot.getByPlaceholder("Lot name").fill("Estate sale haul");
  await lot.locator('input[type="date"]').fill("2026-01-02");
  await lot.getByPlaceholder("Total cost, e.g. 120.00").fill("30.00");
  await lot.locator("textarea").fill("Blue glass vase\nCandle holders\nBrass bell");
  await lot.getByRole("button", { name: "Add lot" }).click();
  await expect(card(page, "Items").getByRole("row", { name: /Brass bell/ })).toBeVisible();

  const wide: string[] = [];
  const inner: string[] = [];
  for (const [path, heading] of PAGES) {
    await page.goto(`${orgPath}${path}`);
    if (heading)
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    else await expect(page.locator("main h1").first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (overflow > 1) wide.push(`${path || "/"} scrolls sideways by ${overflow}px`);
    // Tables load after the heading; wait for the page's queries to settle before measuring.
    await page.waitForLoadState("networkidle");
    const boxes = await page.locator("main *").evaluateAll((els) =>
      els
        .filter((el) => {
          const x = getComputedStyle(el).overflowX;
          return (x === "auto" || x === "scroll") && el.scrollWidth - el.clientWidth > 1;
        })
        .map((el) => {
          const h = el.closest("section, form")?.querySelector("h2, h3")?.textContent?.trim();
          return `${h ?? el.tagName.toLowerCase()} scrolls inside by ${el.scrollWidth - el.clientWidth}px`;
        }),
    );
    for (const b of boxes) inner.push(`${path || "/"}: ${b}`);
  }
  expect(wide).toEqual([]);
  expect(inner).toEqual([]);
  // The P&L's figures sit beside their column's name.
  await page.goto(orgPath);
  await expect(card(page, "By platform").locator('td[data-label="Revenue"]').first()).toContainText(
    "$1,250.00",
  );
});

// The stock report's wide tables (lots, sources, days to sell) stack one block per row on a phone
// (.table-stack in styles.css), so they need no sideways scroll inside their own card either.
test("the stock report's tables stack on a phone instead of scrolling", async ({ page }) => {
  const { orgPath } = await signUpWithShop(page, { tag: "phone-stock", shop: "Pocket Stock" });
  await nav(page, "Inventory");
  const lot = card(page, /Add a lot/);
  await lot.getByPlaceholder("Lot name").fill("Estate sale haul");
  await lot.locator('input[type="date"]').fill("2025-12-20");
  await lot.getByPlaceholder("Total cost, e.g. 120.00").fill("30.00");
  await lot.locator("textarea").fill("Blue glass vase\nCandle holders\nBrass bell");
  await lot.getByRole("button", { name: "Add lot" }).click();
  await expect(card(page, "Items").getByRole("row", { name: /Brass bell/ })).toBeVisible();

  await page.goto(`${orgPath}/stock`);
  const lots = card(page, /have they paid for themselves/);
  await expect(lots).toContainText("Estate sale haul");
  // Each figure sits beside its column's name.
  await expect(lots.locator('td[data-label="Sold / items"]')).toContainText("0 / 3");
  const scrolls = await page
    .locator("section.card:has(table.table-stack)")
    .evaluateAll((cards) =>
      cards
        .filter((c) => c.scrollWidth - c.clientWidth > 1)
        .map((c) => `${c.querySelector("h2")?.textContent}: ${c.scrollWidth - c.clientWidth}px`),
    );
  expect(scrolls).toEqual([]);
  expect(await page.locator("table.table-stack").count()).toBeGreaterThanOrEqual(3);
});

// The 1099-K check's results only exist once form figures are typed, so the page-wide pass above
// never measures them. With every month typed, the month table (five columns) ran 46 px past the
// card at 390 px and hid its Difference column; both result tables now stack.
test("the 1099-K check's results fit a phone with every month typed", async ({ page }) => {
  await signUpWithShop(page, { tag: "phone-1099k", shop: "Pocket Posh" });
  await importReport(page, "Poshmark: My Sales Report", "poshmark-my-sales-report.csv");
  await nav(page, "1099-K notes");
  const rec = card(page, "Check a 1099-K against your books");
  await labelled(rec, "Tax year").fill("2026");
  await labelled(rec, "Platform").selectOption({ label: "Poshmark" });
  await labelled(rec, "Box 1a gross amount ($)").fill("12,345.67");
  await rec.getByText("Boxes 5a-5l, by month (optional)").click();
  for (const m of [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ])
    await rec.getByLabel(`Box 5 ${m}`).fill("1028.81");
  await rec.getByRole("button", { name: "Compare" }).click();
  const months = rec.getByTestId("reconcile-months");
  await expect(months.locator('td[data-label="Difference"]').first()).toContainText("$928.81");
  // The Difference figure ends inside the card, not past its edge.
  const [cell, box] = [
    await months.locator('td[data-label="Difference"]').first().boundingBox(),
    await rec.boundingBox(),
  ];
  expect(cell && box && cell.x + cell.width <= box.x + box.width).toBe(true);
  // A box that scrolls sideways (overflow auto or scroll), as in the page-wide pass; the stacked
  // table's visually hidden header row clips by design and is not one.
  const scrolls = await rec.locator("*").evaluateAll((els) =>
    els
      .filter((el) => {
        const x = getComputedStyle(el).overflowX;
        return (x === "auto" || x === "scroll") && el.scrollWidth - el.clientWidth > 1;
      })
      .map((el) => `${el.tagName}: ${el.scrollWidth - el.clientWidth}px`),
  );
  expect(scrolls).toEqual([]);
  // Eleven months with no orders read as one finding, not eleven alike.
  const findings = rec.getByTestId("reconcile-findings").locator("li");
  await expect(findings.filter({ hasText: "February, March" })).toHaveCount(1);
  await expect(findings.filter({ hasText: /Import that month's report/ })).toHaveCount(0);
});
