// Subcontractors check a pay app from the truck. At a 390 px phone width, no page on the first-pay-app
// path may scroll sideways as a whole (wide tables scroll inside their own box, which is fine).
import { expect, type Page, test } from "@playwright/test";
import { addSovLines, createJob, signUpWithCompany } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

async function expectNoSidewaysScroll(page: Page, label: string) {
  await page.waitForLoadState("networkidle");
  const { scroll, client, culprits } = await page.evaluate(() => {
    const client = document.documentElement.clientWidth;
    // The outermost elements that stick out past the window while their parent fits: what to fix.
    const culprits = [...document.querySelectorAll("main *")]
      .filter((el) => {
        const parent = el.parentElement?.getBoundingClientRect();
        return (
          el.getBoundingClientRect().right > client + 1 && parent && parent.right <= client + 1
        );
      })
      .map(
        (el) =>
          `<${el.tagName.toLowerCase()} class="${el.className}"> "${(el.textContent ?? "").trim().slice(0, 50)}"`,
      );
    return { scroll: document.documentElement.scrollWidth, client, culprits };
  });
  expect(
    scroll,
    `${label}: page is ${scroll}px wide in a ${client}px window; sticking out:\n${culprits.join("\n")}`,
  ).toBeLessThanOrEqual(client);
}

// A box that scrolls inside its card is allowed for wide reports, but on the job page a row's money
// or actions sitting off to the right reads as cut off. Lists that cards on a phone stack instead
// (schedule of values, RFIs, punch list, change orders) must fit their card.
async function expectCardsFit(page: Page, ids: string[]) {
  await page.waitForLoadState("networkidle");
  const wide = await page.evaluate(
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
  expect(wide, wide.join("\n")).toEqual([]);
  // Jump links and these checks find a card by its id, so each id is on the page once (wrappers
  // once repeated #rfis, #schedule, #punch-list and #closeout).
  const dupes = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
    return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  });
  expect(dupes, "ids used more than once").toEqual([]);
}

test("the first-pay-app path fits a phone", async ({ page }) => {
  await page.goto("/?signup");
  await expectNoSidewaysScroll(page, "sign-up");
  const { orgPath } = await signUpWithCompany(page, { tag: "phone", company: "Phone Framing Co" });
  await expectNoSidewaysScroll(page, "company page");
  await createJob(page, {
    name: "Oak Street Duplex",
    number: "P-1",
    gc: "Northline",
    owner: "Oak LLC",
    contractSum: "60,000",
  });
  await addSovLines(page, [
    ["1", "Walls", "40,000"],
    ["2", "Roof framing", "20,000"],
  ]);
  await expectNoSidewaysScroll(page, "job page");
  // One RFI, one punch item and one change order, so their lists have a row to measure.
  await page.getByRole("button", { name: "Log an RFI" }).click();
  await page.getByLabel("RFI subject").fill("Ceiling height at corridor 2");
  await page.getByLabel("RFI question").fill("Drawings show 9 ft, the specs 8 ft 6 in. Which?");
  await page.getByRole("button", { name: "Add RFI" }).click();
  await expect(page.locator("#rfis")).toContainText("Answer / edit");
  await page.getByRole("button", { name: "Start the punch list" }).click();
  await page.getByLabel("Punch item location").fill("Room 104");
  await page.getByRole("textbox", { name: "Punch item", exact: true }).fill("Missing blocking");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.locator("#punch-list")).toContainText("Missing blocking");
  const cos = page.locator("#change-orders");
  await cos.getByRole("textbox", { name: "CO #" }).fill("1");
  await cos.getByRole("textbox", { name: "Description", exact: true }).fill("Soffit framing");
  await cos.getByRole("combobox", { name: "Line adjusted" }).selectOption("new");
  await cos.getByRole("textbox", { name: "Item", exact: true }).fill("3");
  await cos.getByRole("textbox", { name: "Amount ($)" }).fill("8,000");
  await cos.getByRole("button", { name: "Add change order" }).click();
  await expect(cos).toContainText("$8,000.00");
  await expectNoSidewaysScroll(page, "job page with rows");
  await expectCardsFit(page, ["sov", "rfis", "punch-list", "change-orders"]);
  // Each schedule line takes two lines on a phone: the remove button shares the pricing and
  // retainage line (a "Remove" link once sat alone on a third, 95 px a row).
  const offLine = await page.evaluate(() =>
    [...document.querySelectorAll("#sov tbody tr")].flatMap((tr) => {
      const ret = tr.querySelector('input[aria-label^="Retainage %"]');
      if (!ret) return [];
      const rm = [...tr.querySelectorAll("button")].find((b) =>
        /^Remove/.test(b.getAttribute("aria-label") ?? b.textContent ?? ""),
      );
      if (!rm) return [`no remove button by ${ret.getAttribute("aria-label")}`];
      const a = rm.getBoundingClientRect();
      const b = ret.getBoundingClientRect();
      const mid = a.top + a.height / 2;
      return mid >= b.top && mid <= b.bottom
        ? []
        : [rm.getAttribute("aria-label") ?? rm.textContent];
    }),
  );
  expect(offLine, "remove buttons off the retainage line").toEqual([]);
  await page.getByRole("button", { name: "New pay application" }).click();
  await page.waitForURL(/\/pay-apps\/[^/]+$/);
  await expectNoSidewaysScroll(page, "pay application");
  // The job's own logs: the submittal log's "Transmittals ask the GC" select once pushed it to 417px.
  const jobPath = new URL(page.url()).pathname.replace(/\/pay-apps\/[^/]+$/, "");
  // Back on the job, the applications come first once there is one (they were six screens down, under
  // the RFIs, schedule, punch list and close-out), and the change order form stacks instead of
  // squeezing seven boxes into one row.
  await page.goto(jobPath);
  const top = async (name: string) =>
    (await page.getByRole("heading", { level: 2, name, exact: true }).boundingBox())?.y ?? 0;
  expect(await top("Pay applications")).toBeLessThan(await top("Schedule of values"));
  await page
    .getByRole("navigation", { name: "On this page" })
    .getByRole("link", { name: "Change orders" })
    .click();
  await expect(page).toHaveURL(/#change-orders$/);
  const desc = await page.getByPlaceholder("Description", { exact: true }).boundingBox();
  expect(desc?.width ?? 0).toBeGreaterThan(250);
  // The job's and the company's other pages, each checked in its own tab of this signed-in context,
  // six at a time. Every page still waits for the network to go quiet (~0.6 s) before it is
  // measured; overlapping those waits took the spec from ~15 s to ~6 s
  // (docs/history/payapps-e2e-phone-width-perf-2026-12-03.md).
  const pages = [
    ...[
      "submittals",
      "daily-reports",
      "tm-tickets",
      "job-cost",
      "certified-payroll",
      "sworn-statement",
    ].map((sub) => ({ sub, path: `${jobPath}/${sub}` })),
    ...[
      "cash",
      "billing",
      "team",
      "quickbooks",
      "insurance",
      "documents",
      "estimates",
      "price-list",
      "crews",
      "timesheets",
      "wip",
    ].map((sub) => ({ sub, path: `${orgPath}/${sub}` })),
  ];
  const queue = [...pages];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      const tab = await page.context().newPage();
      for (let next = queue.shift(); next; next = queue.shift()) {
        await tab.goto(next.path);
        await expectNoSidewaysScroll(tab, next.sub);
      }
      await tab.close();
    }),
  );
});
