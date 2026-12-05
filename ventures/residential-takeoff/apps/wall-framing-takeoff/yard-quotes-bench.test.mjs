// Pins every figure how-to-compare-lumber-quotes.html quotes to yard-quotes-bench.mjs: a change to
// yards.mjs, pricelist.mjs or the solver that moves a total fails here, and so does a page that
// drifts from the bench. The free edition serves the same page; its copy must be byte-identical.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { bench, oneListAt } from "./yard-quotes-bench.mjs";

const PAGE = new URL("./how-to-compare-lumber-quotes.html", import.meta.url);
const html = readFileSync(PAGE, "utf8");
const m = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const { c, jobs, sent, short } = bench();
const Y = { hilltop: "Hilltop", riverside: "Riverside", valley: "Valley" };
const yard = (n) => c.yards.find((y) => y.name === n);
const job = (n) => jobs.find((j) => j.name === n);
const has = (s) => assert.ok(html.includes(s), s);

test("the grand-total table equals the bench, and the lumber-only yard priced about half", () => {
  for (const j of jobs) {
    const y = yard(j.name);
    has(`<tr><td>${Y[j.name]}</td><td class="n">${m(y.priced)}</td><td class="n">${m(j.lumber)}</td><td class="n">${j.boardCount}</td><td class="n">${y.notPriced.length}</td></tr>`);
  }
  const v = yard("valley"), h = yard("hilltop"), r = yard("riverside");
  assert.equal(v.notPriced.length, 8);
  assert.ok(v.priced / h.priced > 0.4 && v.priced / h.priced < 0.6, "about half");
  has(`are ${m(Math.abs(h.priced - r.priced))} apart`);
  assert.equal(h.skipped, 1, "Hilltop's delivery row is not read");
});

test("the same-scope table and sentences equal the bench", () => {
  assert.equal(c.compared, 6);
  for (const l of c.lines.filter((x) => x.cheapest != null)) has(`<tr><td>${l.item}</td>${l.cells.map((x) => `<td class="n">${m(x.amount)}</td>`).join("")}<td>${Y[c.yards[l.cheapest].name]}</td></tr>`);
  assert.equal(c.yards[c.cheapest].name, "valley");
  const v = yard("valley"), h = yard("hilltop"), r = yard("riverside");
  has(`${m(h.compared - v.compared)} under Hilltop and ${m(r.compared - v.compared)} under Riverside`);
  has(`it was ${m(h.compared - v.compared)} under the next`);
  assert.ok(h.compared < r.compared, "Hilltop is the next");
});

test("per-foot prices and missing lengths: the 2x10 and 2x4 lines and board counts", () => {
  const l210 = c.lines.find((l) => l.item === "2x10 boards"), l24 = c.lines.find((l) => l.item === "2x4 boards");
  const i = (n) => c.yards.findIndex((y) => y.name === n);
  has(`its 2x10 line came to ${m(l210.cells[i("riverside")].amount)} against Hilltop&#39;s ${m(l210.cells[i("hilltop")].amount)}`);
  assert.equal(l210.cheapest, i("hilltop"));
  assert.equal(l24.cheapest, i("riverside"));
  has(`${job("riverside").boards["2x4"]} boards in all against Hilltop&#39;s ${job("hilltop").boards["2x4"]}`);
  // the prices the sentence quotes are the lists' own: 16 x 0.46, Hilltop's 14 and 16 ft 2x10, its precut
  assert.equal(Math.round(16 * 0.46 * 100) / 100, 7.36);
  has("(7.36 for two studs, against 3.95 for one precut at Hilltop)");
  has("Hilltop sells a 14 ft board for 19.40, Riverside&#39;s order cuts each one from a 16 ft board at 24.00");
  // Riverside has no precut studs: its 2x4 order uses no board shorter than 8 ft
  assert.ok(job("riverside").orders.every((o) => o.label !== "precut stud"));
});

test("one lumber list sent to every yard: the boards each does not stock", () => {
  const r = sent.find((s) => s.name === "riverside"), v = sent.find((s) => s.name === "valley"), h = sent.find((s) => s.name === "hilltop");
  assert.equal(h.missing, 0);
  assert.equal(h.total, job("hilltop").lumber, "Hilltop's list at Hilltop is its own order");
  has(`found ${r.missing} boards Riverside does not stock (${r.gaps.join(", ")}), and ${v.missing} that Valley does not (${v.gaps.join(", ")})`);
  has(`left ${r.missing} boards with no price there`);
  assert.deepEqual(oneListAt("valley", [{ size: "2x4", length: 96, label: null, qty: 2 }]), { total: 8.4, missing: 0, gaps: [] });
});

test("a yard that cannot supply the rafters is refused, and the split is summed", () => {
  assert.equal(short.code, 1);
  assert.match(short.out, /rafter is longer than the longest 2x8 listed \(14' 0"\)/);
  has("rafter is longer than the longest 2x8 listed (14&#39; 0&quot;)".replace("&#39;", "'"));
  has(`would cost ${m(c.split.total)} on the six shared lines, ${m(c.split.saving)} under Valley alone`);
  has(`saved ${m(c.split.saving)} on ${m(yard("valley").compared)} of shared lumber`);
  assert.equal(Math.round((c.split.buys.reduce((s, b) => s + b.amount, 0)) * 100) / 100, c.split.total);
  for (const b of c.split.buys) has(`at ${Y[b.yard]} (${m(b.amount)})`);
});

test("the page says the prices are invented, carries the disclaimer, and the free edition serves the same copy", () => {
  has("<strong>The three price lists are invented</strong>");
  has("No warranty.");
  has("The yards on this page are invented, not real businesses.");
  assert.ok(/<title>[^<]{1,70}<\/title>/.test(html));
  const desc = /<meta name="description" content="([^"]*)"/.exec(html)[1];
  assert.ok(desc.length <= 160, `${desc.length}`);
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)[1]);
  assert.equal(ld.mainEntity.length, 4);
  const free = new URL("../../../wall-framing-takeoff/how-to-compare-lumber-quotes.html", import.meta.url);
  if (existsSync(free)) assert.equal(readFileSync(free, "utf8"), html, "the free edition's copy differs");
});
