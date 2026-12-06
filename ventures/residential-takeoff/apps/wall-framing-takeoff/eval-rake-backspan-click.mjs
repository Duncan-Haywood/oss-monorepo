// Clicks index.html in a real browser: the "Rake lookouts reach back" select sets rakeFraming.backSpan (the lookout
// length and the rake note follow it, the saved plan carries it), and a plan opened with backSpan, spacing and a lookout
// size keeps all three when it is run and saved again from the page. `node eval-rake-backspan-click.mjs`; skips with exit 0
// when Playwright or a Chromium is missing.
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
const page = await browser.newPage({ acceptDownloads: true });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
let fail = 0;
const check = (ok, msg) => { console.log((ok ? "ok: " : "FAIL: ") + msg); if (!ok) fail = 1; };
const roofText = () => page.$eval("#roofOut", (e) => e.textContent);
const saved = async () => {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#savePlan")]);
  const chunks = []; for await (const c of await dl.createReadStream()) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
};
const lookout = (t) => (t.match(/lookouts laid flat, ([^,]+) long/) || [])[1];
await page.click("#example");
await page.check("#rfOn");
await page.selectOption("#rfShape", "gable");
await page.fill("#rfRake", "24 in");
check(await page.inputValue("#rfBackSpan") === "2", "back span starts at 2 x");
await page.click("#run");
await page.waitForFunction(() => /lookouts laid flat/.test(document.querySelector("#roofOut").textContent), null, { timeout: 15000 });
const t2 = await roofText();
check(/at least 2 x the/.test(t2) && /rule of thumb/.test(t2), "default note names the 2 x rule of thumb");
const p2 = await saved();
check(p2.roof.rakeFraming === undefined, `default saves no rakeFraming (${JSON.stringify(p2.roof.rakeFraming)})`);
await page.selectOption("#rfBackSpan", "3");
await page.click("#run");
await page.waitForFunction(() => /at least 3 x the/.test(document.querySelector("#roofOut").textContent), null, { timeout: 15000 });
const t3 = await roofText();
check(/the figure you typed/.test(t3), "3 x note says it is the typed figure");
check(lookout(t2) !== lookout(t3), `lookouts longer at 3 x (${lookout(t2)} -> ${lookout(t3)})`);
const p3 = await saved();
check(p3.roof.rakeFraming?.backSpan === 3, `saved plan carries backSpan 3 (${JSON.stringify(p3.roof.rakeFraming)})`);
// a plan file typed by hand: back span 2.5 (not a select option), 16 in lookout spacing, 2x6 lookouts
p3.roof.rakeFraming = { method: "lookouts", backSpan: 2.5, spacing: 16, size: "2x6" };
await page.setInputFiles("#openPlan", { name: "framing-plan.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(p3)) });
await page.waitForFunction(() => document.querySelector("#rfBackSpan").value === "2.5", null, { timeout: 10000 });
check(await page.inputValue("#rfRakeFraming") === "lookouts", "opened plan sets lookouts");
await page.click("#run");
await page.waitForFunction(() => /at least 2\.5 x the/.test(document.querySelector("#roofOut").textContent), null, { timeout: 15000 });
check(/2x6 lookouts laid flat/.test(await roofText()), "2x6 lookout size from the file is used");
const p4 = await saved();
check(JSON.stringify(p4.roof.rakeFraming) === JSON.stringify({ spacing: 16, size: "2x6", method: "lookouts", backSpan: 2.5 }), `re-saved plan keeps spacing, size and back span (${JSON.stringify(p4.roof.rakeFraming)})`);
// a second plan with no rakeFraming resets the field and drops the first plan's extras
delete p4.roof.rakeFraming;
await page.setInputFiles("#openPlan", { name: "plan2.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(p4)) });
await page.waitForFunction(() => document.querySelector("#rfBackSpan").value === "2", null, { timeout: 10000 });
const p5 = await saved();
check(p5.roof.rakeFraming === undefined, `a plan without rakeFraming saves none (${JSON.stringify(p5.roof.rakeFraming)})`);
check(errors.length === 0, `no page errors (${errors.join("; ")})`);
await browser.close(); server.close();
process.exit(fail);
