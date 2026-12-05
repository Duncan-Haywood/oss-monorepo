// Clicks index.html in a real browser: two or three lumberyards' price lists chosen together under "Lumber you can buy"
// price the example house at each yard (yards.mjs), compare only what every yard priced, name what some left out,
// leave the page's own lumber table alone, and download the comparison as CSV.
// `node eval-yards-click.mjs`; skips with exit 0 when Playwright or a Chromium is missing.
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
await page.click("#run");
const before = await page.$$eval("#stock tr", (trs) => trs.map((tr) => [...tr.querySelectorAll("select, input")].map((x) => x.value).join("|")).join("\n"));
// North Yard: cheaper 2x4s; South Yard: cheaper header stock (2x10, 2x12) and the only one to price treated plates.
const yardA = "description,price,unit\n2x4-8' SPF,4.00,EA\n2x4x10,5.10,EA\n2x4x12,6.00,EA\n2x4x14,7.10,EA\n2x4x16,8.00,EA\n2x4 92-5/8 precut stud,3.90,EA\n2x10x8,14.00,EA\n2x10x10,17.50,EA\n2x10x12,21.00,EA\n2x10x16,28.00,EA\n2x12x8,18.00,EA\n2x12x10,22.50,EA\n2x12x12,27.00,EA\n2x12x16,36.00,EA\n";
const yardB = "description,price,unit\n2x4-8' SPF,4.40,EA\n2x4x10,5.60,EA\n2x4x12,6.60,EA\n2x4x14,7.80,EA\n2x4x16,8.80,EA\n2x4 92-5/8 precut stud,4.20,EA\n2x10x8,12.00,EA\n2x10x10,15.00,EA\n2x10x12,18.00,EA\n2x10x16,24.00,EA\n2x12x8,15.50,EA\n2x12x10,19.50,EA\n2x12x12,23.40,EA\n2x12x16,31.00,EA\n2x4x8 PT,6.90,EA\n2x4x12 PT,9.90,EA\n2x4x16 PT,13.20,EA\n";
const file = (name, text) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
await page.setInputFiles("#yardFiles", [file("North Yard.csv", yardA), file("South Yard.csv", yardB)]);
await page.waitForSelector("#yardTotals");
const out = await page.textContent("#yardsOut");
const totals = await page.$$eval("#yardTotals tbody tr", (trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent.trim())));
check(totals.length === 2 && /North Yard/.test(totals[0][0]) && /South Yard/.test(totals[1][0]), `one row per yard, named from the file (${JSON.stringify(totals)})`);
check(/Same scope: \d+ lines? every yard priced/.test(out), "states the same-scope line count");
check(totals.filter((r) => /cheapest/.test(r[0])).length === 1, "exactly one yard is marked cheapest");
const num = (s) => Number(s.replace(/,/g, ""));
const lo = Math.min(num(totals[0][1]), num(totals[1][1]));
check(totals.every((r) => Math.abs(num(r[2]) - (num(r[1]) - lo)) < 0.011), "over-the-cheapest equals each total less the lowest");
check(/2x4 boards/.test(out) && /2x10 boards/.test(out) && /2x12 boards/.test(out), "compares lumber by size");
// the page and the CLI's --compare-yards agree on the same example house and lists
const { main } = await import("./cli.mjs");
const { samplePlan } = await import("./engine.mjs");
const texts = { "plan.json": JSON.stringify(samplePlan()), "North Yard.csv": yardA, "South Yard.csv": yardB };
const cli = JSON.parse(main(["plan.json", "--compare-yards=North Yard.csv,South Yard.csv", "--json"], (f) => texts[f]).out);
check(cli.yards.map((y) => y.compared.toFixed(2)).join() === totals.map((r) => num(r[1]).toFixed(2)).join(), `same-scope totals match the CLI (${cli.yards.map((y) => y.compared).join(", ")})`);
const split = await page.textContent("#yardSplit");
check(/Split the order: [\d,.]+/.test(split) && /North Yard: [^;]*2x4 boards/.test(split) && /South Yard: [^;]*2x10 boards/.test(split), `the split buys 2x4s north and header stock south (${split.slice(0, 200)})`);
const partial = await page.textContent("#yardPartial").catch(() => "");
check(/2x4 PT boards \(North Yard not priced, South Yard [\d,.]+\)/.test(partial), `the treated plates South Yard alone priced are listed, not compared (${partial.slice(0, 160)})`);
const after = await page.$$eval("#stock tr", (trs) => trs.map((tr) => [...tr.querySelectorAll("select, input")].map((x) => x.value).join("|")).join("\n"));
check(after === before, "the page's own lumber table is unchanged");
const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#yardsCsv")]);
const csv = await (async () => { const chunks = []; for await (const c of await dl.createReadStream()) chunks.push(c); return Buffer.concat(chunks).toString(); })();
check(dl.suggestedFilename() === "yard-comparison.csv" && /^section,item,North Yard,South Yard,cheapest,spread/.test(csv) && /Same-scope total/.test(csv), "the CSV has a column per yard and the same-scope total");
// one file is refused with a reason, and a list the reader cannot use names the file
await page.setInputFiles("#yardFiles", [file("North Yard.csv", yardA)]);
await page.waitForFunction(() => /two to eight/.test(document.querySelector("#yardsOut").textContent));
check(true, "one file asks for two to eight");
await page.setInputFiles("#yardFiles", [file("North Yard.csv", yardA), file("Empty.csv", "nothing,here\n")]);
await page.waitForFunction(() => /Empty\.csv could not be used/.test(document.querySelector("#yardsOut").textContent));
check(true, "an unreadable list is named");
// an outline roof (a stair-step the gable/hip model does not take) is framed again on each yard's boards, as the CLI does:
// the hips, valleys and ridge pieces come from that yard's own lengths, and a yard whose boards are too short is refused
// rather than compared without its rafters
const [savedDl] = await Promise.all([page.waitForEvent("download"), page.click("#savePlan")]);
const stepPlan = JSON.parse(await readFile(await savedDl.path(), "utf8"));
// the 30 x 30 ft stair-step at 6:12: its 198" hips are longer than the page's 16 ft 2x8s, so only a yard's 20 ft boards frame it
stepPlan.roof = { id: "Roof", outline: [[0, 0], [360, 0], [360, 120], [240, 120], [240, 240], [120, 240], [120, 360], [0, 360]], pitch: 6, overhang: 12, rafter: "2x6", hip: "2x8", valley: "2x8", ridge: "2x8", spacing: 16 };
await page.setInputFiles("#openPlan", { name: "stair-step.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(stepPlan)) });
await page.waitForFunction(() => document.querySelector("#rfShape").value === "outline", null, { timeout: 10000 });
await page.click("#run");
await page.waitForTimeout(300);
const roofText = await page.textContent("#roofOut");
check(/Not framed/.test(roofText) && /198" hip is longer than the longest 2x8 listed \(192"\)/.test(roofText), "the stair-step does not frame on the page's own 16 ft boards");
const [planDl] = await Promise.all([page.waitForEvent("download"), page.click("#savePlan")]);
const pagePlan = await readFile(await planDl.path(), "utf8");
const roofYard = (rows) => `description,price\n2x4x8,4.12\n2x4x10,5.30\n2x4x12,6.20\n2x4x16,8.90\n2x4 92-5/8 precut,3.98\n${rows}`;
const yardLong = roofYard("2x6x8,7\n2x6x12,10\n2x6x16,14\n2x8x8,9\n2x8x12,13\n2x8x16,18\n2x8x20,24\n");
const yardMid = roofYard("2x6x8,6.8\n2x6x12,9.8\n2x6x16,13.5\n2x8x8,8.8\n2x8x12,12.6\n2x8x16,17.2\n2x8x18,21\n");
const yardShort = roofYard("2x6x8,6.5\n2x6x10,8\n2x8x8,8.5\n2x8x10,11\n");
await page.setInputFiles("#yardFiles", [file("Long Yard.csv", yardLong), file("Mid Yard.csv", yardMid)]);
await page.waitForSelector("#yardTotals");
const roofTotals = await page.$$eval("#yardTotals tbody tr", (trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent.trim())));
const roofTexts = { "plan.json": pagePlan, "Long Yard.csv": yardLong, "Mid Yard.csv": yardMid, "Short Yard.csv": yardShort };
const roofCli = main(["plan.json", "--compare-yards=Long Yard.csv,Mid Yard.csv", "--json"], (f) => roofTexts[f]);
const rc = JSON.parse(roofCli.out);
check(rc.yards.map((y) => y.compared.toFixed(2)).join() === roofTotals.map((r) => num(r[1]).toFixed(2)).join(), `outline roof: same-scope totals match the CLI (CLI ${rc.yards.map((y) => y.compared).join(", ")}; page ${roofTotals.map((r) => r[1]).join(", ")})`);
const line2x8 = await page.$$eval("#yardsOut details tbody tr", (trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent.trim())).find((r) => r[0] === "2x8 boards"));
const cli2x8 = rc.lines.find((l) => l.item === "2x8 boards");
check(line2x8 && cli2x8 && cli2x8.cells.map((x) => x.amount.toFixed(2)).join() === line2x8.slice(1, 3).map((v) => num(v).toFixed(2)).join(), `outline roof: the 2x8 hips, valleys and ridge match the CLI per yard (${JSON.stringify(line2x8)})`);
await page.setInputFiles("#yardFiles", [file("Long Yard.csv", yardLong), file("Short Yard.csv", yardShort)]);
await page.waitForFunction(() => /The roof frames with the boards from Long Yard but not with those from Short Yard/.test(document.querySelector("#yardsOut").textContent), null, { timeout: 10000 });
const refused = await page.textContent("#yardsOut");
check(/Short Yard: A [^.]* rafter is longer than the longest 2x6 listed/.test(refused) && !(await page.$("#yardTotals")), "a yard whose boards cannot frame the roof is refused, not compared without its rafters");
check(main(["plan.json", "--compare-yards=Long Yard.csv,Short Yard.csv"], (f) => roofTexts[f]).code === 1, "the CLI refuses the same pair");
await page.waitForTimeout(300);
check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
await browser.close();
server.close();
process.exit(fail);
