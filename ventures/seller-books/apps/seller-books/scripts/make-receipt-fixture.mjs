// Draws test/fixtures/receipt-photo-thrift.jpg: a made-up thrift-store till receipt (no real store's), set in
// a till font on off-white paper on a grey table, turned 2 degrees and saved as a JPEG, so the OCR test reads
// something shaped like a phone photo. Run: node scripts/make-receipt-fixture.mjs (needs the app's @playwright/test and its Chromium).
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const lines = [
  ["HILLTOP THRIFT SHOP", ""],
  ["123 Main St. Springfield", ""],
  ["11/28/2026   10:42 AM   REG 2", ""],
  ["", ""],
  ["MENS SHIRT", "4.99"],
  ["MENS SHIRT", "4.99"],
  ["HOUSEWARES", "12.00"],
  ["SENIOR DISC", "2.20-"],
  ["SUBTOTAL", "19.78"],
  ["TAX", "1.63"],
  ["TOTAL", "$21.41"],
  ["VISA", "21.41"],
  ["", ""],
  ["THANK YOU FOR SHOPPING", ""],
];
const rows = lines
  .map(([l, r]) => `<div class="r"><span>${l || "&nbsp;"}</span><span>${r}</span></div>`)
  .join("");
const html = `<!doctype html><style>
body{margin:0;background:#8a8f94;width:900px;height:1200px;display:flex;align-items:center;justify-content:center}
.p{background:#f3efe6;width:520px;padding:40px 36px;transform:rotate(2deg);box-shadow:0 4px 18px #0006;
font:22px/1.5 "DejaVu Sans Mono",monospace;color:#2b2b2b}
.r{display:flex;justify-content:space-between}
</style><div class="p">${rows}</div>`;
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 900, height: 1200 },
  deviceScaleFactor: 1,
});
await page.setContent(html);
const jpg = await page.screenshot({ type: "jpeg", quality: 80 });
await browser.close();
writeFileSync(new URL("../test/fixtures/receipt-photo-thrift.jpg", import.meta.url), jpg);
console.log(`wrote ${jpg.length} bytes`);
