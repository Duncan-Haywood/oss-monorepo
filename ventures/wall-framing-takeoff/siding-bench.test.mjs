import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOARD, HOUSES, PITCHES, boardSqFt, count, housePlan, openings, packKeeping, ruleBoards, runs, spread, table } from "./siding-bench.mjs";
import { layoutSiding } from "./siding.mjs";

const html = readFileSync(new URL("./how-much-siding.html", import.meta.url), "utf8");
const pct = (/** @type {number} */ x) => `${(x * 100).toFixed(1)}%`;
const rows = table();

test("20 houses; the bench's runs are siding.mjs's runs, and its reused count is siding.mjs's boards", () => {
  assert.equal(rows.length, HOUSES.length * PITCHES.length);
  for (const r of rows) {
    const plan = housePlan(r.w, r.len, r.pitch);
    const s = /** @type {any} */ (layoutSiding({ stock: BOARD.stock, exposure: BOARD.exposure, waste: 0 }, plan));
    assert.ok(s.ok);
    assert.equal(s.height, 96);
    const rr = runs(plan, s.height);
    assert.ok(Math.abs(rr.reduce((t, x) => t + x, 0) / 12 - s.runFeet) < 1e-6, `${r.w} x ${r.len} at ${r.pitch}`);
    assert.equal(r.reused, s.boards);
    // siding.mjs's 10% default is on top of the same layout.
    assert.equal(/** @type {any} */ (layoutSiding({ stock: BOARD.stock, exposure: BOARD.exposure }, plan)).boards, Math.ceil(s.boards * 1.1 - 1e-9));
  }
});

test("hand check: the 24 x 36 ft house's openings and level-wall area", () => {
  // 36 ft = 3 bays of 12 ft: the door centred in bay 1 (54 to 90 in), a window in bay 3 (342 to 378 in).
  assert.deepEqual(openings(432, true).map((o) => [o.kind, o.offset, o.width]), [["door", 54, 36], ["window", 342, 36]]);
  // 24 ft = 2 bays: a window in the first.
  assert.deepEqual(openings(288, false).map((o) => [o.kind, o.offset]), [["window", 54]]);
  const c = count(24, 36, 0);
  // 120 ft of wall x 8 ft = 960 sq ft; 2 doors of 20 sq ft and 4 windows of 12 = 88 sq ft.
  assert.ok(Math.abs(c.grossSqFt - 960) < 1e-9 && Math.abs(c.openingSqFt - 88) < 1e-9);
  assert.equal(boardSqFt, 7);
  assert.equal(ruleBoards(872), 138);
});

test("the layout always covers the net area, binning is never cheaper, and short offcuts are never used", () => {
  for (const r of rows) {
    assert.ok(r.reused * boardSqFt >= r.netSqFt);
    assert.ok(r.thrown >= r.reused);
    assert.equal(r.kept, r.reused, `${r.w} x ${r.len} at ${r.pitch}`);
  }
  assert.equal(packKeeping([100, 40], 0), 1); // the 44 in offcut takes the 40
  assert.equal(packKeeping([100, 40], 50), 2); // binned under 50 in
});

test("every row of the page's table equals the benchmark's", () => {
  for (const r of rows) {
    const cells = [r.pitch ? `${r.pitch}:12` : "none", Math.round(r.netSqFt), Math.round(r.grossSqFt), `${r.doors} + ${r.windows}`, `${r.reused} (${pct(r.extraReused)})`, `${r.thrown} (${pct(r.extraThrown)})`, r.ruleNet, r.ruleGross];
    const row = `<tr><td>${r.w} x ${r.len} ft</td><td class="n">${cells.join('</td><td class="n">')}</td></tr>`;
    assert.ok(html.includes(row), row);
  }
});

test("the ranges, averages and counts in the text follow from the benchmark", () => {
  const say = (/** @type {"extraReused"|"extraThrown"} */ k) => { const x = spread(rows.map((r) => r[k])); return `${pct(x.min).replace("%", "")} to ${pct(x.max)}, ${pct(x.mean)} on average`; };
  assert.equal(say("extraReused"), "5.0 to 12.4%, 7.8% on average");
  assert.equal(say("extraThrown"), "34.8 to 46.7%, 40.2% on average");
  for (const s of ["5.0 to 12.4% more board than the net wall area with offcuts reused, 7.8% on average", "34.8 to 46.7%, 40.2% on average"]) assert.ok(html.includes(s), s);
  const range = (/** @type {(r: any) => number} */ f, /** @type {any[]} */ rs = rows) => { const x = rs.map(f); return `${Math.min(...x)} to ${Math.max(...x)}`; };
  assert.equal(range((r) => r.thrown - r.reused), "34 to 80"); assert.ok(html.includes("34 to 80 boards more"));
  const short = rows.filter((r) => r.ruleNet < r.reused);
  assert.equal(short.length, 5);
  assert.ok(short.every((r) => r.w === 24 && r.len === 36));
  assert.deepEqual([...new Set(short.map((r) => r.reused - r.ruleNet))].sort(), [1, 2]);
  assert.ok(html.includes("ran short on all five 24 x 36 ft houses, by 1 or 2 boards"));
  assert.equal(range((r) => r.ruleNet - r.reused, rows.filter((r) => r.w !== 24)), "3 to 11"); assert.ok(html.includes("covered the other 15 with 3 to 11 boards to spare"));
  assert.equal(rows.filter((r) => r.ruleGross < r.reused).length, 0);
  assert.equal(range((r) => r.ruleGross - r.reused), "11 to 33"); assert.ok(html.includes("bought 11 to 33 boards more"));
  assert.equal(range((r) => r.ruleGross - r.ruleNet), "13 to 22"); assert.ok(html.includes("13 to 22 boards more than the net rule"));
  const op = rows.map((r) => r.openingSqFt / r.grossSqFt);
  assert.equal(`${pct(Math.min(...op)).replace("%", "")} to ${pct(Math.max(...op))}`, "6.2 to 9.2%"); assert.ok(html.includes("6.2 to 9.2% of the wall"));
  const byHouse = (/** @type {number} */ w) => { const x = spread(rows.filter((r) => r.w === w).map((r) => r.extraReused)); return `${pct(x.min).replace("%", "")} to ${pct(x.max)}`; };
  assert.equal(byHouse(24), "10.8 to 12.4%"); assert.equal(byHouse(28), "5.0 to 5.9%");
  assert.ok(html.includes("wasted 10.8 to 12.4% at every pitch and the larger 28 x 40 ft house 5.0 to 5.9%"));
  const byPitch = (/** @type {number} */ p) => pct(spread(rows.filter((r) => r.pitch === p).map((r) => r.extraReused)).mean);
  assert.equal(byPitch(0), "8.5%"); assert.equal(byPitch(10), "7.1%");
  assert.ok(html.includes("8.5% on average with level walls, 7.1% at 10:12"));
});

test("the page is wired: sitemap, llms.txt, more-tools, FAQ matches JSON-LD, disclaimer, no MIT claim", () => {
  assert.match(readFileSync(new URL("./sitemap.xml", import.meta.url), "utf8"), /<loc>\.\/how-much-siding\.html<\/loc>/);
  assert.match(readFileSync(new URL("./llms.txt", import.meta.url), "utf8"), /how-much-siding\.html/);
  assert.match(readFileSync(new URL("./more-tools.mjs", import.meta.url), "utf8"), /how-much-siding\.html/);
  assert.match(readFileSync(new URL("./siding-calculator.html", import.meta.url), "utf8"), /how-much-siding\.html/);
  const faq = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((b) => b["@type"] === "FAQPage");
  assert.ok(faq);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
  assert.match(html, /No warranty\./);
  assert.match(html, /all-rights-reserved notice/);
  assert.doesNotMatch(html, /MIT licence/);
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
  assert.ok(desc.length <= 160, `description ${desc.length} chars`);
});

test("joints on studs: the page's table and figures follow from studs()", async () => {
  const { studsTable, STUD_SPACINGS } = await import("./siding-bench.mjs");
  const st = studsTable();
  assert.deepEqual([...STUD_SPACINGS], [16, 24]);
  for (const r of st) {
    // every joint on a stud never needs fewer boards than joints anywhere, and still covers the net area
    for (const x of r.studs) { assert.ok(x.boards >= r.reused, `${r.w} x ${r.len} at ${r.pitch}, ${x.spacing} in`); assert.ok(x.boards * boardSqFt >= r.netSqFt); }
    const cells = [r.pitch ? `${r.pitch}:12` : "none", r.reused, ...r.studs.map((x) => `${x.boards} (${pct(x.extra)})`), r.ruleNet, r.ruleGross];
    const row = `<tr><td>${r.w} x ${r.len} ft</td><td class="n">${cells.join('</td><td class="n">')}</td></tr>`;
    assert.ok(html.includes(row), row);
  }
  const range = (/** @type {number[]} */ xs) => `${Math.min(...xs)} to ${Math.max(...xs)}`;
  const at = (/** @type {number} */ i) => {
    const sp = spread(st.map((r) => r.studs[i].extra)), short = st.filter((r) => r.ruleNet < r.studs[i].boards);
    return { add: range(st.map((r) => r.studs[i].boards - r.reused)), mean: pct(sp.mean), span: `${pct(sp.min).replace("%", "")} to ${pct(sp.max)}`, max: pct(sp.max),
      short: short.length, by: range(short.map((r) => r.studs[i].boards - r.ruleNet)), spare: range(st.map((r) => r.ruleGross - r.studs[i].boards)) };
  };
  const a = at(0), b = at(1);
  assert.deepEqual([a.add, b.add], ["0 to 9", "1 to 12"]);
  assert.ok(html.includes("added 0 to 9 boards at 16 in centres and 1 to 12 at 24 in"));
  assert.deepEqual([a.mean, a.span, b.mean, b.span], ["10.5%", "9.3 to 12.8%", "11.5%", "7.2 to 16.4%"]);
  assert.ok(html.includes("7.8% on average to 10.5% (9.3 to 12.8%) at 16 in and 11.5% (7.2 to 16.4%) at 24 in"));
  assert.deepEqual([a.short, a.by, b.short, b.by], [5, "2 to 3", 11, "1 to 8"]);
  assert.ok(html.includes("ran short on 5 of the 20 houses at 16 in centres, by 2 or 3 boards, and on 11 at 24 in, by 1 to 8"));
  assert.deepEqual([a.spare, b.spare], ["10 to 24", "6 to 29"]);
  assert.ok(html.includes("10 to 24 boards to spare at 16 in and 6 to 29 at 24 in"));
  assert.ok(html.includes(`up to ${a.max} at 16 in centres and ${b.max} at 24 in`));
  const big = st.filter((r) => r.w === 36), small = st.filter((r) => r.w === 24);
  assert.ok(big.every((r) => r.studs[1].boards < r.studs[0].boards));
  assert.equal(range(small.map((r) => r.studs[1].boards - r.studs[0].boards)), "4 to 6");
  assert.ok(html.includes("the 24 x 36 ft house 4 to 6 more"));
});
