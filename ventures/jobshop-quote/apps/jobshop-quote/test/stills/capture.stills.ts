// Screenshots of the real app for the marketing site (apps/jobshop-site). Not a test the suite runs:
// `pnpm stills` runs it against the offline e2e server (playwright.stills.config.ts). PNGs go to
// test/stills/out/ (ignored); the ones the site shows are re-encoded as WebP by the same Chromium (no
// image library) into apps/jobshop-site/public/shots/. Then run `pnpm export:catalogue` in
// apps/jobshop-site.
//
// Only what the hosted app does today is shown: AI reading of RFQs is not switched on there, so the
// part is entered by hand and the blank and operations are typed on the quote line. Every name is
// invented and the site's captions say so. The quote's figures are asserted against a hand check:
// test/e2e/01-rfq-to-quote.spec.ts's rate card and part, at the markups set below (labor 25%, material
// 20%, outside 15%), worked in src/shared/costing.test.ts ("the marketing stills' bracket"), so a still
// can never show a price the arithmetic doesn't back.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { card, field } from "../e2e/helpers";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "out");
const SITE_SHOTS = join(HERE, "..", "..", "..", "jobshop-site", "public", "shots");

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

/** Fills the rate card's markups: labor as given, material 20%, outside services 15%. */
async function setMarkups(page: Page, labor: string) {
  const rules = card(page, "Shop and pricing rules");
  await field(rules, "Labor markup %").fill(labor);
  await field(rules, "Material markup %").fill("20");
  await field(rules, "Outside service markup %").fill("15");
}

/** Opens the rate card, sets the markups and saves them. */
async function saveMarkups(page: Page, orgPath: string, labor: string) {
  await page.goto(`${orgPath}/rate-card`);
  await setMarkups(page, labor);
  await card(page, "Shop and pricing rules").getByRole("button", { name: "Save" }).click();
  await settle(page);
  await page.reload();
  await expect(field(card(page, "Shop and pricing rules"), "Labor markup %")).toHaveValue(labor);
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}

/**
 * Fails when a select's chosen option is wider than the box shows: the Machine select once read
 * "Okuma LB30…" in the turned still at 1280 px. Measures the option text in the select's own font
 * against its width less padding and the native arrow (about 24 px).
 */
async function expectSelectUnclipped(select: Locator) {
  const room = await select.evaluate((el) => {
    const cs = getComputedStyle(el);
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return 0;
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const text = el.querySelector("option:checked")?.textContent ?? "";
    const box = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 24;
    return box - ctx.measureText(text).width;
  });
  expect(room, "selected option is cut off").toBeGreaterThanOrEqual(0);
}

/**
 * Fails when a field label wraps: at 1280 px the quote line's "Setup min" and "Cycle min/pc" labels
 * once took two lines each and pushed their inputs off the Machine select's row. Compares each
 * label span's height with one line of its own line-height. `labels` are plain words (unescaped).
 */
async function expectLabelsOneLine(scope: Locator, labels: string[]) {
  for (const label of labels) {
    const span = scope.locator("label > span", { hasText: new RegExp(`^${label}$`) }).first();
    const lines = await span.evaluate((el) => {
      const cs = getComputedStyle(el);
      return Math.round(el.getBoundingClientRect().height / parseFloat(cs.lineHeight));
    });
    expect(lines, `label "${label}" wraps`).toBe(1);
  }
}

/** The viewport (not the full page): the site shows these at a fixed aspect ratio. */
async function shot(page: Page, name: string) {
  mkdirSync(OUT, { recursive: true });
  await settle(page);
  await page.screenshot({ path: join(OUT, `${name}.png`), animations: "disabled", caret: "hide" });
}

test("stills of a made-up machine shop quote", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 860 });

  // A fixed address: the e2e server starts from an empty database, and the header shows it.
  await page.goto("/sign-up");
  await field(page, "Name").fill("Sam Example");
  await field(page, "Email").fill("sam@example.com");
  await field(page, "Password").fill("stills-password-only");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("button", { name: "I agree" }).click();
  await field(page, "Shop name").fill("Example Precision");
  await page.getByRole("button", { name: "Create shop" }).click();
  await page.waitForURL(/\/app\/[^/]+\/rate-card$/);
  const orgPath = new URL(page.url()).pathname.replace(/\/rate-card$/, "");

  // Rate card: two machines, two materials, one outside finish.
  const machines = card(page, "Machines and work centers");
  for (const [name, kind, rate] of [
    ["Haas VF-2", "mill_3axis", "95"],
    ["Okuma LB3000 lathe", "lathe", "105"],
  ] as const) {
    await field(machines, "Name").fill(name);
    await field(machines, "Kind").selectOption(kind);
    await field(machines, "$/hour").fill(rate);
    await machines.getByRole("button", { name: "Add machine" }).click();
    await expect(machines.getByRole("cell", { name })).toBeVisible();
  }
  const materials = card(page, "Materials");
  await field(materials, "Name").fill("Aluminum 6061-T6 plate");
  await field(materials, "$/lb").fill("4.50");
  await field(materials, "Density lb/in³").fill("0.0975");
  await field(materials, "Scrap %").fill("10");
  await field(materials, "Minimum charge $").fill("25");
  await materials.getByRole("button", { name: "Add material" }).click();
  await expect(materials.getByRole("cell", { name: "Aluminum 6061-T6 plate" })).toBeVisible();
  // Bar stock by the foot, as a supplier's bar price list quotes it: $9.50/ft is the $6.20/lb the
  // shop pays for 303, at 1.532 lb a foot of 0.75 in round. Bought in 12 ft bars with a 3 in
  // remnant, so the turned part's breakdown says how many parts a bar makes and charges whole bars.
  await field(materials, "Name").fill("303 stainless bar");
  await field(materials, "Priced").selectOption("per_ft");
  await field(materials, "$ per foot").fill("9.50");
  await field(materials, "Stock size").fill("0.75 in round");
  await field(materials, "Cut allowance (in)").fill("0.125");
  await field(materials, "Bar length (in)").fill("144");
  await field(materials, "Remnant (in)").fill("3");
  await field(materials, "Minimum charge $").fill("40");
  await materials.getByRole("button", { name: "Add material" }).click();
  await expect(materials.getByRole("cell", { name: "303 stainless bar" })).toBeVisible();
  const finishing = card(page, "Finishing and outside services");
  await field(finishing, "Name").fill("Anodize Type II black");
  await field(finishing, "$ per part").fill("3");
  await field(finishing, "Lot minimum $").fill("150");
  await finishing.getByRole("button", { name: "Add finish" }).click();
  await expect(finishing.getByRole("cell", { name: "Anodize Type II black" })).toBeVisible();
  // The rates themselves, scrolled to the machines (the shop's settings sit above them).
  await page
    .getByRole("heading", { name: "Machines and work centers" })
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -40));
  await shot(page, "rate-card-desktop");

  // The shop's letterhead on every quote PDF: contact lines, lead time, terms and a logo. The logo is
  // drawn here on a canvas (an invented mark and the made-up shop's name), not taken from anyone.
  const rules = card(page, "Shop and pricing rules");
  await field(rules, "Phone").fill("(555) 010-0142");
  await field(rules, "Email").fill("quotes@example.com");
  await field(rules, "Address (one line each)").fill("12 Example Way\nSpringfield, OH 45500");
  await field(rules, "Default lead time").fill("3-4 weeks ARO");
  await field(rules, "Terms (printed on quotes)").fill(
    "Net 30. FOB our dock. Material certs on request. Prices are for the quantities shown.",
  );
  // A shop's ordinary markups (a new shop starts at 0%, which left Win/loss's markup tiles at 0.0%).
  await setMarkups(page, "25");
  await rules.getByRole("button", { name: "Save" }).click();
  await settle(page);
  const logo = await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 720;
    c.height = 216;
    const g = c.getContext("2d");
    if (!g) return "";
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, c.width, c.height);
    // A hexagon (a nut seen end-on) with a bore, then the shop's name.
    g.fillStyle = "#1e3a5f";
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      g.lineTo(108 + 84 * Math.cos(a), 108 + 84 * Math.sin(a));
    }
    g.closePath();
    g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(108, 108, 34, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1e3a5f";
    g.font = "bold 76px sans-serif";
    g.fillText("EXAMPLE", 216, 112);
    g.fillStyle = "#b45309";
    g.font = "600 50px sans-serif";
    g.fillText("PRECISION", 220, 172);
    return c.toDataURL("image/png").split(",")[1] ?? "";
  });
  await page.getByLabel("Upload logo").setInputFiles({
    name: "example-precision-logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(logo, "base64"),
  });
  await expect(page.getByAltText("Shop logo as it prints on quotes")).toBeVisible();

  // An RFQ whose part is entered by hand (the offline extractor may add an empty part; it is removed).
  await page.getByRole("link", { name: "RFQs" }).click();
  const newRfq = card(page, "New RFQ");
  await field(newRfq, "Subject").fill("Motor mount brackets");
  await field(newRfq, "Paste the RFQ email").fill("Please quote BRK-1001 Rev B, drawing attached.");
  await newRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1, name: "Motor mount brackets" })).toBeVisible();
  const customer = card(page, "Customer");
  await field(customer, "Company").fill("Example Robotics LLC");
  await field(customer, "Contact").fill("Dana Example");
  await customer.getByRole("button", { name: "Save" }).click();
  await settle(page);
  const parts = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: /^New part/ }) });
  while ((await parts.count()) > 0) {
    const n = await parts.count();
    await parts.first().getByRole("button", { name: "Remove" }).click();
    await expect(parts).toHaveCount(n - 1);
  }
  await page.getByRole("button", { name: "Add part by hand" }).click();
  await expect(parts.first()).toBeVisible();
  await field(parts.first(), "Part number").fill("BRK-1001");
  // The card's heading follows the part number as it is typed.
  const part = card(page, /^BRK-1001/);
  await field(part, "Revision").fill("B");
  await field(part, "Description").fill("Motor mount bracket");
  await field(part, "Quantities").fill("10, 50, 100");
  await field(part, "Material (as written)").fill("6061-T6 aluminum plate");
  await field(part, "Rate-card material").selectOption({ label: "Aluminum 6061-T6 plate" });
  await field(part, "Finish (as written)").fill("Black anodize Type II");
  await part.getByLabel("Anodize Type II black").check();
  await part.getByRole("button", { name: "Save" }).click();
  await settle(page);
  await part.getByRole("button", { name: "Confirm" }).click();
  await expect(part.getByText("confirmed", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Quote 1 confirmed part" }).click();

  // The quote line: 4 x 3 x 0.5 in plate, one 60 min setup, 12 min a part.
  await page.waitForURL(/\/quotes\/[^/]+$/);
  const line = card(page, /^BRK-1001/);
  await field(line, "Blank").selectOption({ label: "Plate / block (L×W×T in)" });
  await field(line, "Length in").fill("4");
  await field(line, "Width in").fill("3");
  await field(line, "Thickness in").fill("0.5");
  await line.getByRole("button", { name: "+ Operation" }).click();
  await field(line, "Op").fill("Op 10 mill");
  await field(line, "Setup").fill("60");
  await field(line, "Cycle").fill("12");
  await line.getByRole("button", { name: "Save line" }).click();
  await expect(line.getByText("priced", { exact: true })).toBeVisible();

  // The hand check in costing.test.ts: unit $56.35 / $33.05 / $31.87, total $563.50 / $1,652.50 /
  // $3,187.00 (01-rfq-to-quote.spec.ts's $46.40 / $26.80 / $25.85 at 0% markups).
  const rows = line.locator("table tbody tr");
  await expect(rows).toHaveCount(3);
  for (const [i, unit, total] of [
    [0, "$56.35", "$563.50"],
    [1, "$33.05", "$1,652.50"],
    [2, "$31.87", "$3,187.00"],
  ] as const) {
    await expect(rows.nth(i).locator("td").nth(7)).toHaveText(unit);
    await expect(rows.nth(i).locator("td").nth(8)).toHaveText(total);
  }
  const quoteUrl = page.url();
  // The quote line from its heading down: inputs on the left, the priced table and breakdown right.
  await line.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -16));
  await expectSelectUnclipped(field(line, "Machine"));
  await expectLabelsOneLine(line, ["Machine", "Op", "Setup", "Cycle"]);
  await shot(page, "quote-line-desktop");

  // The same quote on a phone, in the same signed-in session.
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    storageState: await page.context().storageState(),
  });
  const p = await phone.newPage();
  await p.goto(quoteUrl);
  await expect(p.getByRole("heading", { level: 1, name: /^Quote Q-\d+/ })).toBeVisible();
  // Clipped to the line's price table and the breakdown under it (the cover-note card below offers
  // AI drafting, which the hosted app has not switched on).
  await settle(p);
  const table = p.locator("table").first();
  await table.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const top = await table.boundingBox();
  const end = await p.getByText("Internal: costs, rates and markup never appear").boundingBox();
  if (!top || !end) throw new Error("price table or breakdown not on screen");
  await p.screenshot({
    path: join(OUT, "quote-phone.png"),
    animations: "disabled",
    caret: "hide",
    clip: { x: 0, y: top.y - 24, width: 390, height: end.y + end.height + 24 - (top.y - 24) },
  });
  await phone.close();

  // What the shop's customer sees: mark it sent, copy a customer link, open it with no session.
  await page.goto(quoteUrl);
  await page.getByRole("button", { name: "Mark sent" }).click();
  await expect(page.getByRole("link", { name: "Sent PDF" })).toBeVisible();
  const links = card(page, "Customer's answer online");
  await links.getByRole("button", { name: "Copy a customer link" }).click();
  const linkPath = new URL(await field(links, "The link (shown once: copy it now)").inputValue())
    .pathname;
  const buyer = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const c = await buyer.newPage();
  await c.goto(linkPath);
  await expect(c.getByText("Example Precision", { exact: true })).toBeVisible();
  // The customer's page carries the prices, never the costs behind them.
  for (const unit of ["$56.35", "$33.05", "$31.87"])
    await expect(c.getByText(unit).first()).toBeVisible();
  await expect(c.getByText("$95.00")).toHaveCount(0);
  await settle(c);
  // Down to the bottom of the accept card, so the still stops at the accept button: the terms card
  // and footer below it would make the site's home band a phone-length column at desktop width, and
  // the terms are already on the PDF still beside it.
  const accept = await card(c, "Accept this quote").boundingBox();
  if (!accept) throw new Error("the customer page's accept card is missing");
  await c.screenshot({
    path: join(OUT, "customer-quote-phone.png"),
    fullPage: true,
    animations: "disabled",
    caret: "hide",
    clip: { x: 0, y: 0, width: 390, height: Math.ceil(accept.y + accept.height + 12) },
  });

  // The PDF as sent, first page, rasterised by poppler's pdftoppm (Chromium's headless mode has no
  // PDF viewer). A US Letter page at 150 dpi is 1275 px wide; the still keeps its top 5 inches
  // (header, customer, the priced part), since a one-part quote leaves the rest of the page blank.
  const pdf = await c.request.get(`${linkPath.replace("/q/", "/api/quote-links/")}/pdf`);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "quote.pdf"), await pdf.body());
  try {
    execFileSync("pdftoppm", [
      "-png",
      "-r",
      "150",
      "-f",
      "1",
      "-l",
      "1",
      "-x",
      "0",
      "-y",
      "0",
      "-W",
      "1275",
      "-H",
      "750",
      "-singlefile",
      join(OUT, "quote.pdf"),
      join(OUT, "customer-pdf-page1"),
    ]);
  } catch (e) {
    throw new Error(`pdftoppm (poppler-utils) is needed for the PDF still: ${String(e)}`);
  }
  renameSync(join(OUT, "customer-pdf-page1.png"), join(OUT, "customer-pdf.png"));
  await buyer.close();

  // The quote log: three more made-up RFQs quoted the same way, one won, one lost, one still a
  // draft, so the log, its totals and the follow-up list show a shop's week rather than one quote.
  // The rush job is quoted at 45% labor markup (the rate card's markups are shop-wide, so they are
  // raised for it and put back after), so Win/loss's markup bands and tiles have two figures to show.
  const more = [
    {
      subject: "Sensor plates",
      company: "Sample Fluidics Inc.",
      contact: "Lee Sample",
      part: "SP-220",
      desc: "Sensor plate",
      qty: "25, 100",
      l: "6",
      w: "4",
      t: "0.375",
      setup: "45",
      cycle: "9",
      outcome: "won",
    },
    {
      subject: "Cover plates, rush",
      company: "Demo Aero Components",
      contact: "Pat Demo",
      part: "CVR-12",
      desc: "Access cover",
      qty: "20",
      l: "8",
      w: "5",
      t: "0.25",
      setup: "40",
      cycle: "15",
      outcome: "lost",
      laborMarkup: "45",
    },
    {
      subject: "Fixture blocks",
      company: "Example Robotics LLC",
      contact: "Dana Example",
      part: "FXB-3",
      desc: "Fixture block",
      qty: "4",
      l: "5",
      w: "3",
      t: "2",
      setup: "90",
      cycle: "35",
      outcome: "draft",
    },
  ] as const;
  let sensorPlatesUrl = "";
  for (const m of more) {
    const rush = "laborMarkup" in m ? m.laborMarkup : null;
    if (rush) await saveMarkups(page, orgPath, rush);
    await page.getByRole("link", { name: "RFQs" }).click();
    const rfq = card(page, "New RFQ");
    await field(rfq, "Subject").fill(m.subject);
    await field(rfq, "Paste the RFQ email").fill(`Please quote ${m.part}, drawing attached.`);
    await rfq.getByRole("button", { name: "Create and extract" }).click();
    await page.waitForURL(/\/rfqs\/[^/]+$/);
    await expect(page.getByRole("heading", { level: 1, name: m.subject })).toBeVisible();
    const who = card(page, "Customer");
    await field(who, "Company").fill(m.company);
    await field(who, "Contact").fill(m.contact);
    await who.getByRole("button", { name: "Save" }).click();
    await settle(page);
    while ((await parts.count()) > 0) {
      const n = await parts.count();
      await parts.first().getByRole("button", { name: "Remove" }).click();
      await expect(parts).toHaveCount(n - 1);
    }
    await page.getByRole("button", { name: "Add part by hand" }).click();
    await field(parts.first(), "Part number").fill(m.part);
    const pc = card(page, new RegExp(`^${m.part}`));
    await field(pc, "Description").fill(m.desc);
    await field(pc, "Quantities").fill(m.qty);
    await field(pc, "Rate-card material").selectOption({ label: "Aluminum 6061-T6 plate" });
    await pc.getByRole("button", { name: "Save" }).click();
    await settle(page);
    await pc.getByRole("button", { name: "Confirm" }).click();
    await expect(pc.getByText("confirmed", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Quote 1 confirmed part" }).click();
    await page.waitForURL(/\/quotes\/[^/]+$/);
    const ln = card(page, new RegExp(`^${m.part}`));
    await field(ln, "Blank").selectOption({ label: "Plate / block (L×W×T in)" });
    await field(ln, "Length in").fill(m.l);
    await field(ln, "Width in").fill(m.w);
    await field(ln, "Thickness in").fill(m.t);
    await ln.getByRole("button", { name: "+ Operation" }).click();
    await field(ln, "Op").fill("Op 10 mill");
    await field(ln, "Setup").fill(m.setup);
    await field(ln, "Cycle").fill(m.cycle);
    await ln.getByRole("button", { name: "Save line" }).click();
    await expect(ln.getByText("priced", { exact: true })).toBeVisible();
    if (m.outcome === "won") sensorPlatesUrl = page.url();
    if (m.outcome === "draft") continue;
    await page.getByRole("button", { name: "Mark sent" }).click();
    const outcome = card(page, "Outcome");
    await expect(outcome).toBeVisible();
    if (m.outcome === "won") {
      await field(outcome, "PO number").fill("PO-4417");
      await outcome.getByRole("button", { name: "Won", exact: true }).click();
    } else {
      await field(outcome, "Lost reason").fill("lead time");
      await outcome.getByRole("button", { name: "Lost", exact: true }).click();
    }
    await expect(page.getByText(m.outcome, { exact: true }).first()).toBeVisible();
    if (rush) await saveMarkups(page, orgPath, "25");
  }
  await page.goto(orgPath);
  await expect(card(page, "Quote log").getByRole("row")).toHaveCount(5);
  await shot(page, "quote-log-desktop");

  // Shop load and win/loss, after the quote log still so it keeps its four quotes as they were. The
  // first quote (sent, above) is won too, and both won jobs get a quantity ordered and a due date a
  // few weeks out, so shop load has two open jobs on the mill; a lathe job follows the Win/loss still.
  // The dates follow the day the stills are taken; the site's captions say so.
  const isoIn = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
  await page.goto(quoteUrl);
  const firstOutcome = card(page, "Outcome");
  await field(firstOutcome, "PO number").fill("PO-2291");
  await firstOutcome.getByRole("button", { name: "Won", exact: true }).click();
  await expect(page.getByText("won", { exact: true }).first()).toBeVisible();
  for (const [url, ordered, dueIn] of [
    [quoteUrl, "50", 21],
    [sensorPlatesUrl, "100", 14],
  ] as const) {
    await page.goto(url);
    const job = card(page, /^Job$/);
    await expect(job).toBeVisible();
    await field(job, "Due").fill(isoIn(dueIn));
    await job.getByLabel(/quantity ordered$/).fill(ordered);
    await job.getByRole("button", { name: "Save job" }).click();
    await settle(page);
  }
  // Win/loss before the turned part below is won, so the still keeps its three decided quotes.
  await page.goto(`${orgPath}/win-loss`);
  await expect(page.getByRole("heading", { level: 1, name: "Win/loss" })).toBeVisible();
  await expect(page.getByText("2 won / 3 decided")).toBeVisible();
  await shot(page, "win-loss-desktop");

  // A turned part for the lathe, so shop load has two machines loaded rather than a busy mill and
  // an idle lathe: 303 stainless round bar, 0.75 in across and 2.25 in a part (with the cut-off),
  // bought by the foot in 12 ft bars (59 parts a bar after the cut allowance and remnant),
  // one turning op on the Okuma, quoted at 50, 200 and 500 and won at 200, due in 18 days. Its priced
  // line is the turned-part still: figures hand-checked in costing.test.ts ("the marketing stills'
  // turned valve stem").
  await page.getByRole("link", { name: "RFQs" }).click();
  const turnedRfq = card(page, "New RFQ");
  await field(turnedRfq, "Subject").fill("Valve stems");
  await field(turnedRfq, "Paste the RFQ email").fill("Please quote VS-75, drawing attached.");
  await turnedRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1, name: "Valve stems" })).toBeVisible();
  const turnedWho = card(page, "Customer");
  await field(turnedWho, "Company").fill("Sample Fluidics Inc.");
  await field(turnedWho, "Contact").fill("Lee Sample");
  await turnedWho.getByRole("button", { name: "Save" }).click();
  await settle(page);
  while ((await parts.count()) > 0) {
    const n = await parts.count();
    await parts.first().getByRole("button", { name: "Remove" }).click();
    await expect(parts).toHaveCount(n - 1);
  }
  await page.getByRole("button", { name: "Add part by hand" }).click();
  await field(parts.first(), "Part number").fill("VS-75");
  const turned = card(page, /^VS-75/);
  await field(turned, "Description").fill("Valve stem");
  await field(turned, "Quantities").fill("50, 200, 500");
  await field(turned, "Rate-card material").selectOption({ label: "303 stainless bar" });
  await turned.getByRole("button", { name: "Save" }).click();
  await settle(page);
  await turned.getByRole("button", { name: "Confirm" }).click();
  await expect(turned.getByText("confirmed", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Quote 1 confirmed part" }).click();
  await page.waitForURL(/\/quotes\/[^/]+$/);
  const turnedLine = card(page, /^VS-75/);
  await field(turnedLine, "Blank").selectOption({ label: "Round bar (Ø×L in)" });
  await field(turnedLine, "Diameter in").fill("0.75");
  await field(turnedLine, "Length in").fill("2.25");
  await turnedLine.getByRole("button", { name: "+ Operation" }).click();
  await field(turnedLine, "Machine").selectOption({ label: "Okuma LB3000 lathe" });
  await field(turnedLine, "Op").fill("Op 10 turn");
  await field(turnedLine, "Setup").fill("45");
  await field(turnedLine, "Cycle").fill("4");
  await turnedLine.getByRole("button", { name: "Save line" }).click();
  await expect(turnedLine.getByText("priced", { exact: true })).toBeVisible();
  const turnedRows = turnedLine.locator("table tbody tr");
  await expect(turnedRows).toHaveCount(3);
  for (const [i, unit, total] of [
    [0, "$13.46", "$673.00"],
    [1, "$11.98", "$2,396.00"],
    [2, "$11.41", "$5,705.00"],
  ] as const) {
    await expect(turnedRows.nth(i).locator("td").nth(7)).toHaveText(unit);
    await expect(turnedRows.nth(i).locator("td").nth(8)).toHaveText(total);
  }
  await expect(turnedLine.getByText(/59 parts per bar, whole bars charged/)).toBeVisible();
  await turnedLine.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -16));
  await expectSelectUnclipped(field(turnedLine, "Machine"));
  await expectLabelsOneLine(turnedLine, ["Machine", "Op", "Setup", "Cycle"]);
  await shot(page, "quote-line-turned-desktop");
  await page.getByRole("button", { name: "Mark sent" }).click();
  const turnedOutcome = card(page, "Outcome");
  await field(turnedOutcome, "PO number").fill("PO-4460");
  await turnedOutcome.getByRole("button", { name: "Won", exact: true }).click();
  await expect(page.getByText("won", { exact: true }).first()).toBeVisible();
  const turnedJob = card(page, /^Job$/);
  await expect(turnedJob).toBeVisible();
  await field(turnedJob, "Due").fill(isoIn(18));
  await turnedJob.getByLabel(/quantity ordered$/).fill("200");
  await turnedJob.getByRole("button", { name: "Save job" }).click();
  await settle(page);

  await page.goto(`${orgPath}/shop-load`);
  const loadMachines = card(page, "Machines");
  for (const [name, hours] of [
    ["Haas VF-2", "16"],
    ["Okuma LB3000 lathe", "8"],
  ] as const) {
    const row = loadMachines.getByRole("row").filter({ hasText: name });
    await row.getByLabel("Hours per day").fill(hours);
    await row.getByRole("button", { name: "Save" }).click();
    await settle(page);
  }
  await expect(card(page, "Open jobs (3)")).toBeVisible();
  await expect(loadMachines.getByRole("row").filter({ hasText: "Haas VF-2" })).toContainText(
    "2 jobs",
  );
  await expect(
    loadMachines.getByRole("row").filter({ hasText: "Okuma LB3000 lathe" }),
  ).toContainText("1 job");
  await shot(page, "shop-load-desktop");

  for (const name of [
    "quote-log-desktop",
    "rate-card-desktop",
    "quote-line-desktop",
    "quote-line-turned-desktop",
    "quote-phone",
    "customer-quote-phone",
    "customer-pdf",
    "shop-load-desktop",
    "win-loss-desktop",
  ])
    await toSite(page, name);
  expect(orgPath).toMatch(/^\/app\//);
});
