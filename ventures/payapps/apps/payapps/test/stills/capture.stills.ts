// Screenshots of the real app for the marketing site. Not a test the suite runs: `pnpm stills` runs it
// against the offline e2e server (playwright.stills.config.ts). PNGs go to test/stills/out/ (ignored);
// the ones the site shows are re-encoded as WebP by the same Chromium (no image library) into
// apps/payapps-site/public/shots/. Then run `pnpm export:catalogue` in apps/payapps-site.
//
// The job is the site's worked example (apps/payapps-site/src/site/example.ts): a made-up electrical
// job, application #1 submitted and paid, change order 1 approved on Oct 14 (a new line 5),
// application #2 drafted. Every name is invented and the
// site's captions say so. The figures are asserted below against the example's hand check, so a still
// can never show numbers the panel next to it contradicts.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { addSovLines, box, createJob, PASSWORD } from "../e2e/helpers";
import { STILLS_NOW, STILLS_PAY_APP_1_SENT } from "./clock";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "out");
const SITE_SHOTS = join(HERE, "..", "..", "..", "payapps-site", "public", "shots");
const APP_ROOT = join(HERE, "..", "..");

/**
 * Puts the company on the Crew plan in the e2e server's local D1 (.wrangler/e2e, scripts/e2e-server.sh):
 * the offline server has no billing provider, so every company is on Free, and lien waivers and
 * QuickBooks are Crew features. The same row a paid checkout's webhook writes; never a real account.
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

/** Re-encodes a PNG from OUT as WebP in the site's shots folder, using the browser's own encoder. */
async function toSite(page: Page, name: string) {
  const png = readFileSync(join(OUT, `${name}.png`)).toString("base64");
  const dataUrl = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext("2d")?.drawImage(img, 0, 0);
    return c.toDataURL("image/webp", 0.86);
  }, png);
  if (!dataUrl.startsWith("data:image/webp;base64,"))
    throw new Error("this Chromium cannot encode WebP");
  mkdirSync(SITE_SHOTS, { recursive: true });
  writeFileSync(
    join(SITE_SHOTS, `${name}.webp`),
    Buffer.from(dataUrl.split(",")[1] ?? "", "base64"),
  );
}

/** Period from, period to and the application date (the period's last day), in the form's order. */
/** Each changed field saves on blur, so wait for one save before the next (in parallel they race). */
async function setDates(page: Page, from: string, to: string) {
  for (const [label, value] of [
    ["Period from", from],
    ["Period to", to],
    ["Application date", to],
  ] as const) {
    const field = page.getByLabel(label, { exact: true });
    if ((await field.inputValue()) === value) continue; // unchanged fields save nothing
    const saved = page.waitForResponse(
      (r) => r.request().method() !== "GET" && r.url().includes("/api/") && r.ok(),
    );
    await field.fill(value);
    await field.blur();
    await saved;
  }
}

/** The card holding the application summary (lines 1 to 9). */
const summaryCard = (page: Page) =>
  page
    .locator(".card")
    .filter({ has: page.getByRole("row", { name: /^8 Current payment due/ }) })
    .last();

async function shot(page: Page, name: string) {
  mkdirSync(OUT, { recursive: true });
  // Let fonts and the last re-render settle, then take the viewport (not the full page): the site
  // shows these at a fixed aspect ratio.
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(OUT, `${name}.png`), animations: "disabled", caret: "hide" });
}

/**
 * A still cut to the part of the page that matters, from the top of `first` to the bottom of `last`,
 * at a 1000 px viewport. The site shows the job and cash stills two-up, about 510 px wide each at
 * 1280: a whole 1280 px viewport shrinks to 40% there and its text can't be read, while a cut of
 * the cards alone shrinks to about 55% and can. The site's <img> sizes (pages.ts) follow the PNG's.
 */
async function cropShot(
  page: Page,
  name: string,
  first: Locator,
  last: Locator,
  /** Cut at the cards' right edge instead of the viewport's, for a card narrower than the page. */
  fitWidth = false,
) {
  mkdirSync(OUT, { recursive: true });
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await first.scrollIntoViewIfNeeded();
  const a = await first.boundingBox();
  const b = await last.boundingBox();
  if (!a || !b) throw new Error(`${name}: a cropped region is not on the page`);
  const pad = 12;
  const scrollY = await page.evaluate(() => window.scrollY);
  const top = Math.max(0, Math.floor(a.y + scrollY) - pad);
  const bottom = Math.ceil(b.y + b.height + scrollY) + pad;
  await page.screenshot({
    path: join(OUT, `${name}.png`),
    animations: "disabled",
    caret: "hide",
    fullPage: true,
    clip: {
      x: 0,
      y: top,
      width: fitWidth
        ? Math.ceil(Math.max(a.x + a.width, b.x + b.width)) + pad
        : (page.viewportSize()?.width ?? 1000),
      height: bottom - top,
    },
  });
}

/**
 * A phone still of one card, from the top of `card` to the bottom of `last` (default: the card's own
 * foot), cut at the card's edges plus a small margin. On the site's phone layout a laptop still of
 * one card shrinks to under half size; this is the same card as the app lays it out at 390 px, shown
 * there instead (pages.ts, `phone`).
 */
async function phoneCardShot(page: Page, name: string, card: Locator, last: Locator = card) {
  mkdirSync(OUT, { recursive: true });
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  // Bring the card to the top and cut in viewport coordinates: a full-page capture resizes a mobile
  // viewport to the page's height, which re-lays out the page and moved a card low on it (the lien
  // waivers) by a few hundred pixels from where it was measured.
  await card.evaluate((el, gap) => {
    el.scrollIntoView({ block: "start" });
    window.scrollBy(0, -gap);
  }, 8);
  // A card whose content is wider than the card is cut off in the still. If the card is
  // `overflow-x: visible` the content spills past its edge and pushes the page sideways; if it is
  // `overflow-x: auto` the card itself scrolls sideways on a phone, which hides the right edge (the
  // change order log did, by 6 px, until its rows stacked below `sm`). Either fails.
  const spill = await card.evaluate((el) => ({
    px: el.scrollWidth - el.clientWidth,
    scrolls: getComputedStyle(el).overflowX !== "visible",
  }));
  if (spill.px > 0)
    throw new Error(
      spill.scrolls
        ? `${name}: the card scrolls sideways by ${spill.px} px`
        : `${name}: the card's content runs ${spill.px} px past its edge`,
    );
  const a = await card.boundingBox();
  const b = await last.boundingBox();
  if (!a || !b) throw new Error(`${name}: the card is not on the page`);
  const pad = 8;
  const top = Math.max(0, Math.floor(a.y) - pad);
  const left = Math.max(0, Math.floor(a.x) - pad);
  const bottom = Math.ceil(b.y + b.height) + pad;
  const viewH = page.viewportSize()?.height ?? 0;
  if (bottom > viewH)
    throw new Error(`${name}: ${bottom} px is taller than the ${viewH} px viewport`);
  await page.screenshot({
    path: join(OUT, `${name}.png`),
    animations: "disabled",
    caret: "hide",
    clip: { x: left, y: top, width: Math.ceil(a.x + a.width) + pad - left, height: bottom - top },
  });
}

/** The card (`.card`) headed by this text. */
const cardWith = (page: Page, text: string) =>
  page
    .locator(".card")
    .filter({ has: page.getByRole("heading", { name: text, exact: true }) })
    .first();

test("stills of a made-up electrical job", async ({ page, browser }) => {
  test.setTimeout(180_000);
  // The browser's "today" matches the server's (clock.ts): forms default to it and cap dates at it.
  await page.clock.setSystemTime(new Date(STILLS_NOW));
  await page.setViewportSize({ width: 1280, height: 860 });

  await page.goto("/?signup");
  await box(page, "Your name").fill("Sam Example");
  // The e2e server starts from an empty database, so a fixed address is unique. It shows in the header.
  await box(page, "Email").fill("sam@example.com");
  await box(page, "Password (10+ characters)").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await page.getByRole("button", { name: "I agree" }).click();
  await box(page, "Company name (shown as the contractor on pay apps)").fill(
    "Example Electric LLC",
  );
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.waitForURL(/\/orgs\/[^/]+$/);

  await createJob(page, {
    name: "Harbor Clinic Fit-out",
    number: "E-2409",
    gc: "Example Builders",
    owner: "Example Health",
    contractSum: "210,000",
  });
  await addSovLines(page, [
    ["1", "Rough-in, floors 1–2", "84,000"],
    ["2", "Switchgear and panels", "62,000"],
    ["3", "Lighting fixtures", "41,000"],
    ["4", "Trim, test and close-out", "23,000"],
  ]);
  const jobUrl = page.url();

  // Application #1 (period to Sep 30): $33,600 of rough-in, $24,800 of switchgear stored on site.
  await page.getByRole("button", { name: "New pay application" }).click();
  await page.waitForURL(/\/pay-apps\/[^/]+$/);
  await setDates(page, "2026-09-01", "2026-09-30");
  await box(page, "Work this period, item 1").fill("33,600");
  await box(page, "Stored materials, item 2").fill("24,800");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeDisabled();
  // Submit asks to confirm; Approve asks for the approval date, which must fall inside #2's period.
  page.on("dialog", (d) => d.accept(d.type() === "prompt" ? "2026-10-14" : undefined));
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: /#1 submitted/ })).toBeVisible();
  const payments = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Payments received", level: 2 }),
  });
  // The GC's check for #1 came in on Oct 24, before #2's period ended.
  await payments.getByLabel("Received on").fill("2026-10-24");
  await payments.getByRole("textbox", { name: "Check # or reference" }).fill("10418");
  await payments.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /#1 paid/ })).toBeVisible();
  const payApp1Url = page.url();

  // CO 1 (the example's EXAMPLE_CHANGE_ORDER): six exam-room circuits, $9,500 on a new line 5,
  // signed by the GC on Oct 14, after #1 went out, so it first bills on #2.
  await page.goto(jobUrl);
  const cos = page.locator("#change-orders");
  await cos.getByRole("textbox", { name: "CO #" }).fill("1");
  await cos.getByRole("textbox", { name: "Description", exact: true }).fill("Exam-room circuits");
  await cos.getByRole("combobox", { name: "Line adjusted" }).selectOption("new");
  await cos.getByRole("textbox", { name: "Item", exact: true }).fill("5");
  await cos.getByRole("textbox", { name: "Amount ($)" }).fill("9,500");
  await cos.getByRole("button", { name: "Add change order" }).click();
  await expect(cos.getByRole("cell", { name: "$9,500.00", exact: true })).toBeVisible();
  await cos.getByRole("button", { name: "Approve" }).click();
  await expect(cos).toContainText("approved 2026-10-14");

  // Application #2 (period to Oct 31): the switchgear is installed, fixtures arrive and are stored,
  // and half of CO 1's circuits are in.
  await page.getByRole("button", { name: "New pay application" }).click();
  await page.waitForURL(/\/pay-apps\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1, name: /#2 draft/ })).toBeVisible();
  await setDates(page, "2026-10-01", "2026-10-31");
  await box(page, "Work this period, item 1").fill("25,200");
  await box(page, "Work this period, item 2").fill("31,000");
  await box(page, "Stored materials, item 2").fill("0");
  await box(page, "Stored materials, item 3").fill("12,300");
  await box(page, "Work this period, item 5").fill("4,750");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeDisabled();

  // The example's hand check (payapps-site test/unit/example.test.ts): $219,500 contract to date,
  // $106,850 to date, $10,685 retainage, $52,560 previous, $43,605 due.
  const row = (name: string) => page.getByRole("row", { name, exact: true });
  await expect(row("2 Net change by change orders $9,500.00")).toBeVisible();
  await expect(row("3 Contract sum to date $219,500.00")).toBeVisible();
  await expect(row("4 Total completed and stored to date $106,850.00")).toBeVisible();
  await expect(row("5 Total retainage $10,685.00")).toBeVisible();
  await expect(row("8 Current payment due $43,605.00")).toBeVisible();
  const payAppUrl = page.url();

  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "pay-app-2-desktop");
  await expect(page.getByText("Period start must be on or before period end")).toHaveCount(0);
  // The application summary (lines 1 to 9), scrolled to its heading.

  // The job and cash stills are cut to their cards (cropShot) so they read at half size.
  await page.setViewportSize({ width: 1000, height: 860 });
  await page.goto(jobUrl);
  await expect(
    page.getByRole("heading", { level: 1, name: /Harbor Clinic Fit-out/ }),
  ).toBeVisible();
  await cropShot(
    page,
    "job-desktop",
    cardWith(page, "Pay applications"),
    cardWith(page, "Schedule of values"),
  );

  // The change order log: CO 1 approved, the line it opened, and its PDFs. Cut at the log's last
  // row, not the card's foot, so the empty "add" form below doesn't take half the still.
  const coCard = cardWith(page, "Change orders");
  await cropShot(page, "change-order-desktop", coCard, coCard.locator("table").first());

  // The cash and retainage report: #1 paid, so what is left is the retainage held on it.
  const orgUrl = jobUrl.replace(/\/projects\/.*$/, "");
  await page.goto(`${orgUrl}/cash`);
  await expect(page.getByRole("heading", { level: 1, name: "Cash and retainage" })).toBeVisible();
  // The server's clock is the stills' (clock.ts), not the wall clock: Sep 30 to Nov 4 is 35 days, and
  // a reused server (E2E_REUSE_SERVER, E2E_BASE_URL) on the wall clock fails here.
  await expect(page.locator("main")).toContainText("35 days");
  await cropShot(
    page,
    "cash-desktop",
    page.getByRole("heading", { level: 1, name: "Cash and retainage" }),
    page
      .locator(".card")
      .filter({ has: page.getByRole("columnheader", { name: "Next step" }) })
      .first(),
  );

  // The same draft on a phone, in the same signed-in session.
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    storageState: await page.context().storageState(),
  });
  const p = await phone.newPage();
  await p.clock.setSystemTime(new Date(STILLS_NOW));
  await p.goto(payAppUrl);
  await expect(p.getByRole("heading", { level: 1, name: /#2 draft/ })).toBeVisible();
  await shot(p, "pay-app-2-phone");
  await summaryCard(p).scrollIntoViewIfNeeded();
  await summaryCard(p).screenshot({ path: join(OUT, "pay-app-2-summary-phone.png") });
  await toSite(p, "pay-app-2-desktop");
  await toSite(p, "pay-app-2-summary-phone");
  await toSite(p, "job-desktop");
  await toSite(p, "cash-desktop");
  await toSite(p, "change-order-desktop");
  await phone.close();

  // Lien waivers and QuickBooks are Crew features, so the company moves to Crew only now: the stills
  // above show the same job on any plan.
  crewPlan(orgUrl.split("/").pop() ?? "");

  // The GC's billing contact, added on the job page only now so the job still above is unchanged:
  // QuickBooks puts it on the invoice as its billing email.
  await page.goto(jobUrl);
  await page
    .locator("span")
    .filter({ hasText: /^GC billing contact: not set/ })
    .getByRole("button", { name: "add" })
    .click();
  const contact = page.locator("form").filter({ has: page.locator("#gc-billing-name") });
  await contact.locator("#gc-billing-name").fill("Accounts Payable");
  await contact.locator("#gc-billing-email").fill("ap@builders.example");
  await contact.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("GC billing contact: Accounts Payable <ap@builders.example>"),
  ).toBeVisible();

  // QuickBooks: connect (offline, the "Intuit" consent is the server's own fake callback), then
  // application #1's invoice as it will go over.
  await page.goto(`${orgUrl}/quickbooks`);
  await page.getByRole("button", { name: "Connect QuickBooks" }).click();
  await expect(page.getByText("QuickBooks is connected.")).toBeVisible();
  await page.goto(payApp1Url);
  await expect(page.getByRole("heading", { level: 1, name: /#1 paid/ })).toBeVisible();
  const qbo = cardWith(page, "QuickBooks Online");
  await expect(qbo.getByRole("button", { name: "Send to QuickBooks" })).toBeVisible();
  await expect(qbo).toContainText("Billing email on the invoice: ap@builders.example");
  await cropShot(page, "quickbooks-desktop", qbo, qbo, true);

  // The change order log and the QuickBooks card as the app lays them out on a phone, for the site's
  // phone layout, where the laptop stills of them shrink below half size. Same session; the
  // QuickBooks card is taken before and after the send, like the laptop pair.
  const phone2 = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    storageState: await page.context().storageState(),
  });
  const q = await phone2.newPage();
  await q.clock.setSystemTime(new Date(STILLS_NOW));
  await q.goto(jobUrl);
  const coPhone = cardWith(q, "Change orders");
  await expect(coPhone.getByRole("cell", { name: "$9,500.00", exact: true })).toBeVisible();
  // Cut at the log's last row: the empty "add" form below it says nothing about the product.
  await phoneCardShot(q, "change-order-phone", coPhone, coPhone.locator("table").first());
  await q.goto(payApp1Url);
  const qboPhone = cardWith(q, "QuickBooks Online");
  await expect(qboPhone.getByRole("button", { name: "Send to QuickBooks" })).toBeVisible();
  await phoneCardShot(q, "quickbooks-phone", qboPhone);

  // The after: the invoice sent (to the fake gateway), then check 10418 applied to it in QuickBooks.
  await qbo.getByRole("button", { name: "Send to QuickBooks" }).click();
  await expect(qbo).toContainText(/as invoice PAE-2409-01 for \$52,560\.00/);
  const paymentRow = qbo.getByRole("row").filter({ hasText: "10418" });
  await paymentRow.getByRole("button", { name: "Send to QuickBooks" }).click();
  await expect(paymentRow).toContainText("In QuickBooks");
  // The sent date comes from the server's clock (ctx.now(), STILLS_NOW), not the capture day.
  const stillsDay = await page.evaluate(
    (now) => new Date(now).toLocaleDateString("en-CA"),
    STILLS_NOW,
  );
  await expect(qbo).toContainText(`Sent on ${stillsDay} as invoice`);
  await cropShot(page, "quickbooks-sent-desktop", qbo, qbo, true);
  await q.reload();
  await expect(qboPhone.getByRole("row").filter({ hasText: "10418" })).toContainText(
    "In QuickBooks",
  );
  await phoneCardShot(q, "quickbooks-sent-phone", qboPhone);

  // Lien waivers on #1: the conditional progress waiver went out with the application; now it is
  // paid, the unconditional one for the payment is saved and the card says it is still to send.
  const waivers = cardWith(page, "Lien waivers");
  await waivers.getByRole("textbox", { name: "Job's state (two letters)" }).fill("AZ");
  await waivers.getByRole("combobox").first().selectOption("conditional-progress");
  // The signer's title is the one required blank the job can't prefill.
  await box(page, "Title *").fill("Project manager");
  await waivers.getByRole("button", { name: "Save waiver" }).click();
  await expect(waivers.getByRole("cell", { name: /Conditional, progress/ })).toBeVisible();
  // It went out with application #1 on Sep 30 and is marked sent now, so the day is set by hand.
  await waivers
    .getByLabel("Day the conditional, progress waiver was sent")
    .fill(STILLS_PAY_APP_1_SENT);
  await waivers.getByRole("button", { name: "Mark sent" }).click();
  await expect(waivers.getByRole("cell", { name: `Sent ${STILLS_PAY_APP_1_SENT}` })).toBeVisible();
  await waivers.getByRole("combobox").first().selectOption("unconditional-progress");
  await box(page, "Title *").fill("Project manager");
  await waivers.getByRole("button", { name: "Save waiver" }).click();
  await expect(waivers.getByRole("cell", { name: /Unconditional, progress/ })).toBeVisible();
  await cropShot(page, "lien-waivers-desktop", waivers, waivers, true);
  // The same card on a phone, cut at the waiver list: the notice and the two waivers are what the
  // still is for; the statutory form below is a long column of prefilled blanks at 390 px.
  await q.reload();
  const waiversPhone = cardWith(q, "Lien waivers");
  await expect(waiversPhone.getByRole("cell", { name: /Unconditional, progress/ })).toBeVisible();
  await phoneCardShot(q, "lien-waivers-phone", waiversPhone, waiversPhone.locator("table").first());
  await toSite(page, "quickbooks-desktop");
  await toSite(page, "quickbooks-sent-desktop");
  await toSite(page, "lien-waivers-desktop");
  await toSite(q, "change-order-phone");
  await toSite(q, "quickbooks-phone");
  await toSite(q, "quickbooks-sent-phone");
  await toSite(q, "lien-waivers-phone");
  await phone2.close();
});
