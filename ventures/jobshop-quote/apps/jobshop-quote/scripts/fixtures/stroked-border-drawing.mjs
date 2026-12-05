// Prints the HTML from stroked-border-drawing.py to a PDF with Chromium (Playwright), as the other
// drawing fixtures were made. Usage: node stroked-border-drawing.mjs drawing.html out.pdf
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const [html, out] = process.argv.slice(2);
if (!html || !out) throw new Error("usage: node stroked-border-drawing.mjs drawing.html out.pdf");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(readFileSync(html, "utf8"));
  await page.pdf({ path: out, width: "11in", height: "8.5in", printBackground: true });
} finally {
  await browser.close();
}
