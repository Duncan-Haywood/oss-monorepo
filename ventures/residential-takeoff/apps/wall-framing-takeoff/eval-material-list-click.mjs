// Clicks index.html in a real browser: the supplier material list button downloads one CSV with the walls, the wall
// sheathing, the roof and the siding (with its vinyl accessories) of the example house. `node eval-material-list-click.mjs`; skips with exit 0 when Playwright or a Chromium is missing.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { extname, join, resolve, sep } from "node:path";

const root = fileURLToPath(new URL(".", import.meta.url));
const serveRoot = resolve(root);
let chromium;
const candidates = ["playwright", process.env.PLAYWRIGHT_PATH, "/opt/node-tools/node_modules/playwright", "playwright-core"].filter(Boolean).map((c) =>
  !c.startsWith("/") || !existsSync(c) ? c : statSync(c).isDirectory() ? join(c, "index.mjs") : c);
for (const c of candidates) {
  try { const m = await import(c.startsWith("/") ? "file://" + c : c); chromium = (m.default ?? m).chromium; if (chromium) break; } catch {}
}
if (!chromium) { console.log("skipped: playwright not installed"); process.exit(0); }
const types = { ".html": "text/html", ".mjs": "text/javascript" };
const server = createServer(async (req, res) => {
  try {
    const p = resolve(join(root, decodeURIComponent(req.url.split("?")[0])));
    if (!p.startsWith(serveRoot + sep)) throw new Error("outside root");
    res.writeHead(200, { "content-type": types[extname(p)] || "text/plain" }).end(await readFile(p));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
let browser;
try { browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); } catch (e) { console.log("skipped: no Chromium:", e.message.split("\n")[0]); server.close(); process.exit(0); }
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
let fail = 0;
const check = (ok, msg) => { console.log((ok ? "ok: " : "FAIL: ") + msg); if (!ok) fail = 1; };
await page.click("#example");
await page.check("#sheath");
await page.check("#rfOn");
await page.check("#eaOn");
await page.check("#sdOn");
await page.selectOption("#sdJChannel", "true");
await page.selectOption("#sdUndersill", "true");
await page.fill("#sdInsideCorners", "2");
await page.click("#run");
const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#mlCsv")]);
check(dl.suggestedFilename() === "material-list.csv", `file name ${dl.suggestedFilename()}`);
const csv = (await readFile(await dl.path(), "utf8")).trimEnd().split("\n");
check(csv[0] === "section,item,size,length,qty,unit,note", `header ${csv[0]}`);
for (const s of ["Framing lumber", "Members cut from those boards", "Wall sheathing", "Roof"]) check(csv.some((l) => l.startsWith(s + ",")), `has ${s}`);
check(csv.some((l) => l.startsWith("Roof,roof area,")), "roof squares on the list");
check(csv.some((l) => /^Soffit and fascia,soffit panels,,\d+(\.\d+)? ft,\d+,pcs,/.test(l)), "soffit panels on the list");
check(csv.some((l) => l.startsWith("Soffit and fascia,fascia boards,")), "fascia boards on the list");
check(csv.some((l) => /^Siding,J-channel \(openings and rakes\),,12\.5 ft,\d+,pcs,/.test(l)), "J-channel on the list (2026-11-30)");
check(csv.some((l) => /^Siding,undersill trim,,12\.5 ft,\d+,pcs,/.test(l)), "undersill trim on the list");
check(csv.some((l) => /^Siding,inside corner posts,,10 ft,\d+,pcs,"?2 inside corner/.test(l)), "inside corner posts on the list");
// 2026-11-30 (priced-material-list-download): a yard's price list ticks "Price the material list", and the
// download then carries a cost column and a total row naming the rows with no price. Invented prices only.
const yard = "description,price,unit\n2x4-8',3.98,EA\n2x4-10',5.48,EA\n2x4-12',6.98,EA\n2x4-14',8.48,EA\n2x4-16',9.98,EA\n2x6-8',6.48,EA\n2x6-10',8.48,EA\n2x6-12',10.48,EA\n2x6-14',12.48,EA\n2x6-16',14.48,EA\n7/16 OSB roof sheathing 4x8,17.50,EA\narchitectural shingles bundle,38.50,EA\n";
await page.setInputFiles("#priceListFile", { name: "yard.csv", mimeType: "text/csv", buffer: Buffer.from(yard) });
await page.waitForFunction(() => document.querySelector("#mlPriced").checked);
check(true, "loading a price list ticks the priced material list");
await page.click("#run");
const [dl2] = await Promise.all([page.waitForEvent("download"), page.click("#mlCsv")]);
const priced = (await readFile(await dl2.path(), "utf8")).trimEnd().split("\n");
check(priced[0] === "section,item,size,length,qty,unit,note,cost", `priced header ${priced[0]}`);
const tot = priced[priced.length - 1];
check(/^Total,Total material cost \(priced rows\),,,,,"?\d+ rows? to buy ha(s|ve) no price/.test(tot), `total row ${tot}`);
const sum = priced.slice(1, -1).reduce((t, l) => { const v = l.match(/,(\d+\.\d\d)$/); return t + (v ? Number(v[1]) : 0); }, 0);
const stated = Number(tot.split(",").pop());
check(stated > 0 && Math.abs(sum - stated) < 0.05, `rows sum to the total (${sum.toFixed(2)} vs ${stated})`);
check(priced.some((l) => /^Roof,shingles,.*,\d+\.\d\d$/.test(l)), "shingles priced from the yard's list");
const status = await page.textContent("#status");
check(/^Priced material list: [\d,]+\.\d\d for the priced rows; \d+ rows? to buy with no price/.test(status), `status ${status.slice(0, 120)}`);
check(!/placeholder/.test(status), "no placeholder warning once the yard's board prices are in");
await page.click("#h-stock ~ details > summary");
await page.click("#resetStock");
await page.click("#run");
await Promise.all([page.waitForEvent("download"), page.click("#mlCsv")]);
check(/still the 1-per-foot placeholder/.test(await page.textContent("#status")), "the default board prices are called a placeholder, not a lumber price");
// 2026-12-01 (soffit-across-default): soffit is hung across the overhang unless "along the wall" is picked
check(/pieces of \d+(\.\d+)? in panel cut across the overhang/.test(await page.textContent("#eavesOut")), "soffit hung across by default");
await page.selectOption("#eaRun", "along");
await page.click("#run");
check(/course\(s\) of \d+(\.\d+)? in panels/.test(await page.textContent("#eavesOut")), "soffit in courses when along is picked");
check(errors.length === 0, `no page errors ${errors.join("; ")}`);
await browser.close();
server.close();
process.exit(fail);
