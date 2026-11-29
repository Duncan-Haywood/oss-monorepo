// The workspace page's load time, first visit and revisit, on the pro handler behind CDP throttling
// (latency per request, 1.6 Mbps down) with gzip as Cloudflare serves it. Needs Playwright.
// Usage: node eval/app-load-bench.mjs [app dir] [latency ms, 150] [runs, 7]
// docs/history/einvoice-pro-app-revisit-perf-2026-11-29.md
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dir = process.argv[2] ?? new URL("..", import.meta.url).pathname.replace(/\/$/, ""); const delay = Number(process.argv[3] ?? 150); const runs = Number(process.argv[4] ?? 7);
const { createProHandler } = await import(pathToFileURL(dir + "/pro/server.mjs").href);
const handle = createProHandler({ env: {}, mailer: null });
import { gzipSync } from "node:zlib";
// gzip bodies as Cloudflare does; network latency and bandwidth come from CDP below (Slow-4G-like).
const srv = createServer((req, res) => {
  const wh = res.writeHead.bind(res), end = res.end.bind(res); let st = 200, hd = {};
  res.writeHead = (s, h = {}) => { st = s; hd = h; return res; };
  res.end = (c) => { if (st === 200 && c && c.length > 1000 && /gzip/.test(req.headers["accept-encoding"] ?? "")) { c = gzipSync(c); hd = { ...hd, "content-encoding": "gzip" }; } wh(st, hd); return end(c); };
  handle(req, res);
}).listen(0);
const port = srv.address().port;
const browser = await chromium.launch();
const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const first = [], again = [], logs = {};
for (let i = 0; i < runs; i++) {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: delay, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 });
  for (const [label, arr] of [["first", first], ["revisit", again]]) {
    const reqs = [];
    const onResp = (r) => reqs.push({ u: new URL(r.url()).pathname, st: r.status() });
    page.on("response", onResp);
    const t0 = Date.now();
    if (label === "first") await page.goto(`http://127.0.0.1:${port}/app`, { waitUntil: "load" });
    else await page.goto(`http://127.0.0.1:${port}/app`, { waitUntil: "load" });
    await page.waitForFunction(() => document.querySelector("#app")?.children.length > 0);
    arr.push(Date.now() - t0);
    page.off("response", onResp);
    logs[label] = reqs;
  }
  await ctx.close();
}
console.log(`CDP latency ${delay} ms, 1.6 Mbps down, ${runs} runs; median ms to rendered #app: first ${med(first)}, revisit ${med(again)}`);
for (const [k, v] of Object.entries(logs)) console.log(k, JSON.stringify(v.map((r) => `${r.u} ${r.st}`)));
await browser.close(); srv.close();
