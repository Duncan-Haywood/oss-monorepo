// Clicks index.html in a real browser: the rake lookout back span (roof.rakeFraming.backSpan, ROADMAP "Re-audit
// 2026-12-01", not done: "the page has no field for backSpan") is typed on the form, reaches the roof note, is saved in
// the plan, restored from a plan file with the rake's spacing riding along, and refused outside 1 to 4. `node eval-rake-backspan-click.mjs`; skips with exit 0 when Playwright or a Chromium is missing.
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
await page.check("#rfOn");
await page.selectOption("#rfShape", "gable");
await page.fill("#rfRake", "24 in");
await page.selectOption("#rfRakeFraming", "lookouts");
check(await page.isVisible("#rfBackSpan"), "back span field shown for a gable roof");
// default (blank): the 2 : 1 rule of thumb is named
await page.click("#run");
await page.waitForSelector("#roofCard:not([hidden])", { timeout: 10000 });
let out = await page.textContent("#roofOut");
check(/at least 2 x the 22-1\/2" cantilever in \(rakeFraming\.backSpan; two inside for one outside/.test(out), "blank field: the 2 : 1 rule on the roof card");
const len2 = (out.match(/2x4 lookouts laid flat, ([^,]+) long/) || [])[1];
// typed 3: lookouts reach further back and the note says it is the typed figure
await page.fill("#rfBackSpan", "3");
await page.click("#run");
await page.waitForFunction(() => /at least 3 x/.test(document.querySelector("#roofOut").textContent), null, { timeout: 10000 });
out = await page.textContent("#roofOut");
const len3 = (out.match(/2x4 lookouts laid flat, ([^,]+) long/) || [])[1];
check(/at least 3 x the 22-1\/2" cantilever in \(rakeFraming\.backSpan; the figure you typed\)/.test(out), "typed 3 on the roof card");
check(len2 && len3 && len2 !== len3, `lookouts longer at 3 : 1 (${len2} -> ${len3})`);
const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#savePlan")]);
const saved = JSON.parse(await readFile(await dl.path(), "utf8"));
check(saved.roof?.rakeFraming?.backSpan === 3 && saved.roof.rakeFraming.method === "lookouts", `saved rakeFraming ${JSON.stringify(saved.roof?.rakeFraming)}`);
// a plan file's backSpan fills the field; its spacing (no field) rides along on the next save
saved.roof.rakeFraming = { method: "lookouts", backSpan: 1.5, spacing: 24 };
await page.setInputFiles("#openPlan", { name: "rake.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(saved)) });
await page.waitForFunction(() => document.querySelector("#rfBackSpan").value === "1.5", null, { timeout: 10000 });
check(true, "plan file's backSpan 1.5 restored to the field");
const [dl2] = await Promise.all([page.waitForEvent("download"), page.click("#savePlan")]);
const again = JSON.parse(await readFile(await dl2.path(), "utf8"));
check(again.roof?.rakeFraming?.backSpan === 1.5 && again.roof.rakeFraming.spacing === 24, `spacing rides along: ${JSON.stringify(again.roof?.rakeFraming)}`);
// cleared: the default again, and no backSpan saved
await page.fill("#rfBackSpan", "");
await page.selectOption("#rfRakeFraming", "auto");
const [dl3] = await Promise.all([page.waitForEvent("download"), page.click("#savePlan")]);
const cleared = JSON.parse(await readFile(await dl3.path(), "utf8"));
check(cleared.roof?.rakeFraming?.backSpan === undefined && cleared.roof?.rakeFraming?.method === undefined, `cleared field saves no backSpan: ${JSON.stringify(cleared.roof?.rakeFraming)}`);
// out of range is refused with a message
await page.fill("#rfBackSpan", "5");
await page.click("#run");
await page.waitForFunction(() => /lookout back span must be a number from 1 to 4/.test(document.querySelector("#errors").textContent), null, { timeout: 10000 }).catch(() => {});
check(/lookout back span must be a number from 1 to 4/.test(await page.textContent("#errors")), "5 refused with a message");
check(errors.length === 0, `no page errors (${errors.join("; ")})`);
await browser.close();
server.close();
process.exit(fail);
