import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { parseGuests, parseRules, parseAccessTables, parseTableSizes, sampleSpec, optimize, verifyPlan, validateSpec, baselinePlan, weightMatrix, describe, reseat, parsePlanCsv, planCsv, groupMixOf } from "./calc.mjs";

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const page = (name) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
const GUIDE = "how-to-make-a-wedding-seating-chart.html";

test("index page carries the disclaimer, privacy line, and sponsor link", () => {
  const html = page("index.html");
  assert.match(html, /No warranty/);
  assert.match(html, /not legal, tax, financial or event-planning advice/i);
  assert.match(html, /Everything runs in your browser/);
  assert.match(html, /never uploaded/);
  assert.match(html, /github\.com\/sponsors\/Duncan-Haywood/);
  assert.match(html, /Not affiliated with any venue/);
  assert.match(html, /no price is stated or implied/);
});

test("JSON-LD blocks parse and describe a free application and a FAQ", () => {
  const html = page("index.html");
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0]["@type"], "SoftwareApplication");
  assert.equal(blocks[0].offers.price, "0");
  assert.equal(blocks[1]["@type"], "FAQPage");
  assert.ok(blocks[1].mainEntity.length >= 6);
  for (const q of blocks[1].mainEntity) assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
});

test("SEO basics", () => {
  const html = page("index.html");
  assert.match(html, /<title>Event Seating Chart Optimizer/);
  assert.match(html, /<meta name="description" content="[^"]{80,}/);
  assert.match(html, /<link rel="canonical" href="\.\/index\.html">/);
  assert.match(html, /<meta property="og:title"/);
  assert.match(html, /<h1>/);
  assert.match(html, /<html lang="en">/);
});

test("every static input has a label and nothing is sent anywhere", () => {
  const html = page("index.html");
  const inputs = [...html.matchAll(/<(input|select|textarea)\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(inputs.length >= 5);
  for (const tag of inputs) {
    const id = tag.match(/\sid="([^"]+)"/)?.[1];
    assert.ok(/aria-label=/.test(tag) || (id && new RegExp(`<label for="${id}"`).test(html)), `unlabelled: ${tag}`);
  }
  assert.doesNotMatch(html, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|importScripts/);
  assert.doesNotMatch(page("calc.mjs"), /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|import\(|localStorage/);
  assert.doesNotMatch(page("usage.mjs"), /fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
  assert.doesNotMatch(html, /<form[^>]+action=/i);
});

test("the module scripts import only local files, and the inline script parses", () => {
  const html = page("index.html");
  assert.deepEqual([...html.matchAll(/from "([^"]+)"/g)].map((m) => m[1]).sort(), ["./calc.mjs", "./usage.mjs"]);
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:/);
  assert.doesNotMatch(page("calc.mjs"), /^\s*import\s/m);
  const src = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  assert.doesNotThrow(() => new Function(src.replace(/^\s*import .*$/gm, "")));
});

test("every name the inline script imports is exported by calc.mjs", async () => {
  const names = page("index.html").match(/import \{([^}]+)\} from "\.\/calc\.mjs"/)[1].split(",").map((s) => s.trim());
  const calc = await import("./calc.mjs");
  for (const name of names) assert.ok(name in calc, name);
});

test("every element the script looks up exists on the page", () => {
  const html = page("index.html");
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const used = [...html.matchAll(/\$\("#([\w-]+)"\)|getElementById\("([\w-]+)"\)/g)].map((m) => m[1] || m[2]);
  assert.ok(used.length > 15);
  for (const id of used) assert.ok(ids.has(id), `#${id} is used by the script but missing from the markup`);
  for (const id of ["guests", "rules", "seats", "tcount", "balance", "analyze", "download", "optout"]) assert.ok(ids.has(id), id);
});

test("page documents the rules and what it leaves out", () => {
  const html = page("index.html");
  assert.match(html, /Not modelled/);
  assert.doesNotMatch(html, /Not modelled:[^<]*wheelchair access or room layout/, "the accessible-tables rule does model step-free access");
  assert.match(html, /Unverified/);
  assert.match(html, /simulated annealing/);
  assert.match(html, /Table capacity and pinned tables are never broken/);
  for (const op of ["A + B", "A ++ B", "A ! B", "A !! B", "A @ 3"]) assert.ok(html.includes(`<code>${op}</code>`), op);
});

test("usage events named on the page are the ones the code records", () => {
  const html = page("index.html");
  for (const e of ["plan_run", "example_loaded", "report_downloaded", "reseat_run", "signs_printed", "floorplan_printed", "board_printed", "cards_printed", "caterer_printed", "guest_sheet_imported", "saved_list_restored", "plan_run_new_day"]) {
    assert.match(html, new RegExp(`record\\("${e}"\\)`));
    assert.match(html, new RegExp(`<code>${e}</code>`));
  }
  assert.match(html, /never with any of your data/);
  assert.match(html, /id="optout"/);
});

test("robots, sitemap, README, LICENSE and VENTURE.yaml exist", () => {
  assert.match(page("robots.txt"), /Allow: \//);
  assert.match(page("sitemap.xml"), /index\.html/);
  assert.match(page("README.md"), /No warranty/);
  assert.match(page("LICENSE"), /Functional Source License/);
  assert.match(page("VENTURE.yaml"), /^name: event-seating-chart-optimizer$/m);
});

test("related-tool links point at ventures that exist", () => {
  for (const file of ["index.html", GUIDE]) {
    const links = [...page(file).matchAll(/href="\.\.\/([a-z0-9-]+)\/"/g)].map((m) => m[1]);
    assert.ok(links.length >= 2, file);
    for (const l of links) assert.ok(existsSync(new URL(`../${l}/index.html`, import.meta.url)), l);
  }
});

test("the guide carries the clauses, links both ways, and its worked example matches the optimizer", () => {
  const guide = page(GUIDE);
  assert.match(guide, /No warranty/);
  assert.match(guide, /not a guarantee that any guest will be content/i);
  assert.match(guide, /github\.com\/sponsors\/Duncan-Haywood/);
  assert.match(guide, new RegExp(`<link rel="canonical" href="\\./${escapeRegExp(GUIDE)}">`));
  assert.match(guide, /href="\.\/"/);
  assert.match(page("index.html"), new RegExp(`href="\\./${escapeRegExp(GUIDE)}"`));
  assert.match(page("sitemap.xml"), new RegExp(escapeRegExp(GUIDE)));
  const ld = JSON.parse(guide.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) assert.ok(guide.includes(`<h3>${q.name}</h3>`), q.name);

  const spec = sampleSpec();
  assert.deepEqual(validateSpec(spec), []);
  assert.equal(spec.guests.length, 24);
  assert.equal(spec.tableCount, 3);
  const res = optimize(spec);
  assert.deepEqual(verifyPlan(spec, res), []);
  const base = baselinePlan(spec);
  const baseRes = describe(spec, weightMatrix(spec), base, base);
  const row = (label, rulesMet, total, splits, score) => `<tr><td>${label}</td><td class="n">${rulesMet} of ${total}</td><td class="n">${splits}</td><td class="n">${score}</td></tr>`;
  assert.ok(guide.includes(row("In the order typed", baseRes.rulesMet, baseRes.rulesTotal, baseRes.partySplits.length, baseRes.score)), "list-order row");
  assert.ok(guide.includes(row("Optimized", res.rulesMet, res.rulesTotal, res.partySplits.length, res.score)), "optimized row");
  assert.equal(res.rulesTotal, 8);
  assert.deepEqual(res.tables.map((t) => t.size), [8, 8, 8]);
});

test("the divorced-parents guide is linked, carries the clauses, and its worked example matches the optimizer", () => {
  const name = "how-to-seat-divorced-parents-at-a-wedding.html";
  const guide = page(name);
  assert.match(guide, /No warranty/);
  assert.match(guide, /not a guarantee that any guest will be content/i);
  assert.match(guide, /github\.com\/sponsors\/Duncan-Haywood/);
  assert.match(guide, new RegExp(`<link rel="canonical" href="\\./${escapeRegExp(name)}">`));
  assert.match(page("index.html"), new RegExp(`href="\\./${escapeRegExp(name)}"`));
  assert.match(page("sitemap.xml"), new RegExp(escapeRegExp(name)));
  const ld = JSON.parse(guide.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  for (const q of ld.mainEntity) assert.ok(guide.includes(`<h3>${q.name}</h3>`), q.name);
  for (const l of [...guide.matchAll(/href="\.\.\/([a-z0-9-]+)\/"/g)].map((m) => m[1])) assert.ok(existsSync(new URL(`../${l}/index.html`, import.meta.url)), l);

  const guests = ["Nina Castillo", "Paul Castillo", "Rosa Castillo", "Gil Castillo", "Marta Reyes", "Dev Reyes", "Karen Moss", "Alan Moss", "Beth Lowe", "Sam Lowe", "Dana Price", "Eli Price", "Joanne Park", "Ty Park", "Ora Finch", "Len Finch", "Cass Wynn", "Ruth Wynn", "Omar Haddad", "Lucy Haddad", "Pat Quill", "Jo Quill", "Ivy Stone", "Bo Stone"];
  const party = { "Nina Castillo": "Castillo party", "Paul Castillo": "Castillo party", "Marta Reyes": "Reyes party", "Dev Reyes": "Reyes party", "Karen Moss": "Moss party", "Alan Moss": "Moss party" };
  const parsed = parseGuests(guests.map((g) => (party[g] ? `${g} | ${party[g]}` : g)).join("\n"));
  const rulesText = ["Marta Reyes !! Karen Moss", "Marta Reyes !! Alan Moss", "Dev Reyes ! Karen Moss", "Beth Lowe ! Dana Price", "Nina Castillo + Rosa Castillo", "Dev Reyes + Pat Quill", "Rosa Castillo + Gil Castillo", "Karen Moss + Beth Lowe", "Omar Haddad + Lucy Haddad", "Ora Finch + Len Finch", "Nina Castillo @ 1", "Paul Castillo @ 1", "Marta Reyes @ 2", "Dev Reyes @ 2", "Karen Moss @ 3", "Alan Moss @ 3"].join("\n");
  const { rules, errors } = parseRules(rulesText, parsed.guests);
  assert.deepEqual([...parsed.errors, ...errors], []);
  const spec = { guests: parsed.guests, rules, seatsPerTable: 8, tableCount: 3, balance: true, mix: "off", seed: 1 };
  const res = optimize(spec);
  assert.deepEqual(verifyPlan(spec, res), []);
  const base = baselinePlan(spec);
  const baseRes = describe(spec, weightMatrix(spec), base, base);
  const row = (label, met, total, splits, score) => `<tr><td>${label}</td><td class="n">${met} of ${total}</td><td class="n">${splits}</td><td class="n">${score}</td></tr>`;
  assert.ok(guide.includes(row("In the order typed", baseRes.rulesMet, baseRes.rulesTotal, baseRes.partySplits.length, baseRes.score)), "list-order row");
  assert.ok(guide.includes(row("Optimized", res.rulesMet, res.rulesTotal, res.partySplits.length, res.score)), "optimized row");
  assert.equal(res.rulesTotal, 10);
  assert.deepEqual(res.tables.map((t) => t.size), [8, 8, 8]);
});

test("the step-free guide is linked, carries the clauses, and its worked example matches the optimizer", () => {
  const name = "how-to-seat-wheelchair-users-and-guests-who-need-step-free-access-at-a-wedding.html";
  const guide = page(name);
  assert.match(guide, /No warranty/);
  assert.match(guide, /not a guarantee that any guest will be content/i);
  assert.match(guide, /github\.com\/sponsors\/Duncan-Haywood/);
  assert.match(guide, new RegExp(`<link rel="canonical" href="\\./${escapeRegExp(name)}">`));
  assert.match(page("index.html"), new RegExp(`href="\\./${escapeRegExp(name)}"`));
  assert.match(page("sitemap.xml"), new RegExp(escapeRegExp(name)));
  const ld = JSON.parse(guide.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  for (const q of ld.mainEntity) assert.ok(guide.includes(`<h3>${q.name}</h3>`), q.name);

  const names = ["Ines Duarte", "Tomas Duarte", "Leila Duarte", "Ravi Nair", "Mira Nair", "Abe Lindqvist", "Sue Lindqvist", "Cora Bell", "Hugh Bell", "Dot Marsh", "Ed Marsh", "Fay Okoro", "Ben Okoro", "Joss Kemp", "Lena Kemp", "Orla Voss", "Pete Voss", "Quin Adler", "Rex Adler", "Tess Brandt", "Gus Holt", "Pam Holt", "Walt Ferris", "Nell Ferris"];
  const party = { "Ines Duarte": "Duarte party", "Tomas Duarte": "Duarte party", "Gus Holt": "Holt party", "Pam Holt": "Holt party", "Walt Ferris": "Ferris party", "Nell Ferris": "Ferris party" };
  const parsed = parseGuests(names.map((g) => (party[g] ? `${g} | ${party[g]}` : g)).join("\n"));
  const rulesText = ["Walt Ferris @ accessible", "Gus Holt @ wheelchair", "Walt Ferris + Cora Bell", "Gus Holt + Abe Lindqvist", "Nell Ferris + Dot Marsh", "Ines Duarte + Ravi Nair", "Fay Okoro + Ben Okoro", "Joss Kemp + Lena Kemp", "Orla Voss + Quin Adler", "Tess Brandt ! Pete Voss"].join("\n");
  const { rules, errors } = parseRules(rulesText, parsed.guests);
  assert.deepEqual([...parsed.errors, ...errors], []);
  const spec = { guests: parsed.guests, rules, seatsPerTable: 8, tableCount: 3, balance: true, mix: "off", seed: 1, accessTables: parseAccessTables("1, 2").tables };
  assert.deepEqual(validateSpec(spec), []);
  const res = optimize(spec);
  assert.deepEqual(verifyPlan(spec, res), []);
  const base = baselinePlan(spec);
  const baseRes = describe(spec, weightMatrix(spec), base, base);
  const row = (label, met, total, splits, score) => `<tr><td>${label}</td><td class="n">${met} of ${total}</td><td class="n">${splits}</td><td class="n">${score}</td></tr>`;
  assert.ok(guide.includes(row("In the order typed", baseRes.rulesMet, baseRes.rulesTotal, baseRes.partySplits.length, baseRes.score)), "list-order row");
  assert.ok(guide.includes(row("Optimized", res.rulesMet, res.rulesTotal, res.partySplits.length, res.score)), "optimized row");
  assert.equal(res.rulesTotal, 8);
  const at = (p, n) => p[names.indexOf(n)] + 1;
  assert.deepEqual([at(base, "Walt Ferris"), at(base, "Gus Holt")], [1, 1], "list order seats both at an accessible table");
  assert.deepEqual([at(res.table, "Walt Ferris"), at(res.table, "Gus Holt")], [1, 2]);
  assert.deepEqual(res.tables.map((t) => t.size), [8, 8, 8]);
});

test("the kids-table guide is linked, carries the clauses, and its worked example matches the optimizer", () => {
  const name = "how-to-seat-a-kids-table-and-a-head-table-at-a-wedding.html";
  const guide = page(name);
  assert.match(guide, /not a guarantee that any guest will be content/i);
  assert.match(guide, /github\.com\/sponsors\/Duncan-Haywood/);
  assert.match(guide, new RegExp(`<link rel="canonical" href="\\./${escapeRegExp(name)}">`));
  assert.match(page("index.html"), new RegExp(`href="\\./${escapeRegExp(name)}"`));
  assert.match(page("sitemap.xml"), new RegExp(escapeRegExp(name)));
  const ld = JSON.parse(guide.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  for (const q of ld.mainEntity) assert.ok(guide.includes(`<h3>${q.name}</h3>`), q.name);

  const rows = ["Maya Patel|Patel family", "Dev Patel|Patel family", "Anya Patel|Patel family", "Rohan Patel|Patel family", "Tom Reed|Reed family", "Sara Reed|Reed family", "Eli Reed|Reed family", "Zoe Reed|Reed family", "Lucy Reed|Reed family", "Nina Cho|Cho family", "Sam Cho|Cho family", "Ivy Cho|Cho family", "Hal Brandt|Brandt family", "June Brandt|Brandt family", "Max Brandt|Brandt family", "Owen Lind|", "Pia Lind|", "Gil Ward|", "Rae Ward|", "Ted Moss|", "Una Moss|", "Vic Hale|", "Wes Hale|", "Kay Dunn|"];
  const parsed = parseGuests(rows.map((r) => r.replace(/\|/g, " | ")).join("\n"));
  const kids = ["Anya Patel", "Rohan Patel", "Eli Reed", "Zoe Reed", "Lucy Reed", "Ivy Cho", "Max Brandt"];
  const rulesText = ["Maya Patel + Gil Ward", "Tom Reed + Owen Lind", "Nina Cho + Ted Moss", "Hal Brandt + Vic Hale", "Kay Dunn + Una Moss", "Sara Reed ! Hal Brandt", "Maya Patel @ 1", "Tom Reed @ 1", ...kids.map((k) => `${k} @ 3`)].join("\n");
  const { rules, errors } = parseRules(rulesText, parsed.guests);
  assert.deepEqual([...parsed.errors, ...errors], []);
  const sizes = parseTableSizes("1: 6, 3: 7");
  assert.deepEqual(sizes.errors, []);
  const spec = { guests: parsed.guests, rules, seatsPerTable: 8, tableCount: 4, balance: true, mix: "off", seed: 1, tableSizes: sizes.sizes };
  assert.deepEqual(validateSpec(spec), []);
  const res = optimize(spec);
  assert.deepEqual(verifyPlan(spec, res), []);
  const base = baselinePlan(spec);
  const baseRes = describe(spec, weightMatrix(spec), base, base);
  const row = (label, met, total, splits, score) => `<tr><td>${label}</td><td class="n">${met} of ${total}</td><td class="n">${splits}</td><td class="n">${score}</td></tr>`;
  assert.ok(guide.includes(row("In the order typed", baseRes.rulesMet, baseRes.rulesTotal, baseRes.partySplits.length, baseRes.score)), "list-order row");
  assert.ok(guide.includes(row("Optimized", res.rulesMet, res.rulesTotal, res.partySplits.length, res.score)), "optimized row");
  assert.equal(res.rulesTotal, 6);
  for (const k of kids) assert.equal(res.table[parsed.guests.findIndex((g) => g.name === k)], 2, `${k} at the kids table`);
  assert.equal(res.tables[2].size, 7);
});

test("the late-RSVP guide is linked, carries the clauses, and its worked example matches reseat", () => {
  const name = "how-to-handle-late-wedding-rsvps-and-drop-outs.html";
  const guide = page(name);
  assert.match(guide, /No warranty/);
  assert.match(guide, /not a guarantee that any guest will be content/i);
  assert.match(guide, /github\.com\/sponsors\/Duncan-Haywood/);
  assert.match(guide, new RegExp(`<link rel="canonical" href="\\./${escapeRegExp(name)}">`));
  assert.match(page("index.html"), new RegExp(`href="\\./${escapeRegExp(name)}"`));
  assert.match(page("sitemap.xml"), new RegExp(escapeRegExp(name)));
  const ld = JSON.parse(guide.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  for (const q of ld.mainEntity) assert.ok(guide.includes(`<h3>${q.name}</h3>`), q.name);
  for (const l of [...guide.matchAll(/href="\.\.\/([a-z0-9-]+)\/"/g)].map((m) => m[1])) assert.ok(existsSync(new URL(`../${l}/index.html`, import.meta.url)), l);

  const spec = sampleSpec();
  const { prev } = parsePlanCsv(planCsv(spec, optimize(spec)));
  const gone = new Set(["Joy Okafor", "Carlos Mendes"]);
  const guests = spec.guests.filter((g) => !gone.has(g.name)).concat([{ name: "Hana Ortiz", party: "Ortiz family" }, { name: "Milo Ortiz", party: "Ortiz family" }]);
  const at = (n) => guests.findIndex((g) => g.name === n);
  const rules = spec.rules
    .filter((r) => !gone.has(spec.guests[r.a].name) && !(r.b != null && gone.has(spec.guests[r.b].name)))
    .map((r) => ({ ...r, a: at(spec.guests[r.a].name), b: r.b == null ? r.b : at(spec.guests[r.b].name) }));
  const s2 = { ...spec, guests, rules, tableCount: 3 };
  const fresh = optimize(s2);
  let freshMoves = 0;
  guests.forEach((g, i) => { const o = prev.get(g.name.toLowerCase()); if (o !== undefined && fresh.table[i] !== o) freshMoves++; });
  const res = reseat(s2, prev, "medium");
  assert.deepEqual(verifyPlan(s2, res), []);
  assert.equal(res.retained, 22);
  const row = (label, moved, met, total) => `<tr><td>${label}</td><td class="n">${moved} of 22</td><td class="n">${met} of ${total}</td></tr>`;
  assert.ok(guide.includes(row("Fresh optimized run", freshMoves, fresh.rulesMet, fresh.rulesTotal)), "fresh row");
  assert.ok(guide.includes(row("Re-seat (medium stickiness)", res.moved.length, res.rulesMet, res.rulesTotal)), "reseat row");
  assert.deepEqual(res.tables.map((t) => t.size), [8, 8, 8]);
  assert.equal(guest_wishes(guide), `${res.rulesTotal + 1}`);
});
function guest_wishes(g) { return String(Number(g.match(/with (\d+) wishes/)[1])); }

test("the mix-the-sides guide is linked, carries the clauses, and its worked example matches the optimizer", () => {
  const name = "how-to-mix-bride-and-groom-sides-at-wedding-tables.html";
  const guide = page(name);
  assert.match(guide, /not a guarantee that any guest will be content/i);
  assert.match(guide, /github\.com\/sponsors\/Duncan-Haywood/);
  assert.match(guide, new RegExp(`<link rel="canonical" href="\\./${escapeRegExp(name)}">`));
  assert.match(page("index.html"), new RegExp(`href="\\./${escapeRegExp(name)}"`));
  assert.match(page("sitemap.xml"), new RegExp(escapeRegExp(name)));
  const ld = JSON.parse(guide.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  for (const q of ld.mainEntity) assert.ok(guide.includes(`<h3>${q.name}</h3>`), q.name);

  const bride = ["Ada Okoye", "Ben Okoye", "Chidi Okoye", "Dara Lund", "Eva Lund", "Finn Lund", "Gro Lund", "Hana Hale", "Ian Hale", "Jo Hale", "Kemi Bello", "Lars Bello"];
  const groom = ["Kit Marsh", "Lena Marsh", "Moe Marsh", "Nell Tran", "Omar Tran", "Pia Tran", "Quin Tran", "Rue Reyes", "Sol Reyes", "Tess Reyes", "Uri Cole", "Val Cole"];
  const parsed = parseGuests([...bride.map((n) => `${n} | | Bride side`), ...groom.map((n) => `${n} | | Groom side`)].join("\n"));
  const { rules, errors } = parseRules(["Ada Okoye + Ben Okoye", "Chidi Okoye + Dara Lund", "Eva Lund + Finn Lund", "Kit Marsh + Lena Marsh", "Moe Marsh + Nell Tran", "Omar Tran + Pia Tran", "Hana Hale + Kit Marsh"].join("\n"), parsed.guests);
  assert.deepEqual([...parsed.errors, ...errors], []);
  const most = (spec, table) => Math.max(...groupMixOf(spec, table).flatMap((m) => m.perTable));
  const run = (mix) => {
    const spec = { guests: parsed.guests, rules, seatsPerTable: 8, tableCount: 3, balance: true, mix, seed: 1 };
    const res = optimize(spec);
    assert.deepEqual(verifyPlan(spec, res), []);
    return { spec, res };
  };
  const row = (label, met, total, most) => `<tr><td>${label}</td><td class="n">${met} of ${total}</td><td class="n">${most}</td></tr>`;
  const off = run("off");
  const spread = run("spread");
  const base = baselinePlan(off.spec);
  const baseRes = describe(off.spec, weightMatrix(off.spec), base, base);
  assert.ok(guide.includes(row("In the order typed", baseRes.rulesMet, baseRes.rulesTotal, most(off.spec, base))), "list-order row");
  assert.ok(guide.includes(row("Ignore groups", off.res.rulesMet, off.res.rulesTotal, most(off.spec, off.res.table))), "ignore row");
  assert.ok(guide.includes(row("Spread each group", spread.res.rulesMet, spread.res.rulesTotal, most(spread.spec, spread.res.table))), "spread row");
});

test("the company-dinner guide is linked, carries the clauses, and its worked example matches the optimizer", () => {
  const name = "how-to-seat-a-company-dinner-or-gala-so-departments-mix.html";
  const guide = page(name);
  assert.match(guide, /not a guarantee that any guest will be content/i);
  assert.match(guide, /github\.com\/sponsors\/Duncan-Haywood/);
  assert.match(guide, new RegExp(`<link rel="canonical" href="\\./${escapeRegExp(name)}">`));
  assert.match(page("index.html"), new RegExp(`href="\\./${escapeRegExp(name)}"`));
  assert.match(page("sitemap.xml"), new RegExp(escapeRegExp(name)));
  const ld = JSON.parse(guide.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  for (const q of ld.mainEntity) assert.ok(guide.includes(`<h3>${q.name}</h3>`), q.name);

  const depts = {
    Sales: ["Ana Pruitt", "Ben Cole", "Cara Diaz", "Dev Rao", "Eli Stone", "Fay Ross"],
    Engineering: ["Gus Lane", "Hu Tran", "Ida Moss", "Jin Park", "Kai Webb", "Lia Ford"],
    Support: ["Mo Grant", "Nia Shaw", "Oz Hart", "Pat Yu", "Quinn Ames", "Ria Bell"],
    Finance: ["Sam Cruz", "Tia Lowe", "Uma Dunn", "Vic Hale", "Wes Nash", "Xia Roy"],
  };
  const parsed = parseGuests(Object.entries(depts).flatMap(([d, ns]) => ns.map((n) => `${n} | | ${d}`)).join("\n"));
  const { rules, errors } = parseRules(["Ana Pruitt + Gus Lane", "Cara Diaz + Mo Grant", "Hu Tran + Nia Shaw", "Sam Cruz + Dev Rao", "Ida Moss + Tia Lowe", "Pat Yu + Jin Park", "Vic Hale !! Wes Nash", "Ana Pruitt @ 1"].join("\n"), parsed.guests);
  assert.deepEqual([...parsed.errors, ...errors], []);
  const most = (spec, table) => Math.max(...groupMixOf(spec, table).flatMap((m) => m.perTable));
  const run = (mix) => {
    const spec = { guests: parsed.guests, rules, seatsPerTable: 8, tableCount: 3, balance: true, mix, seed: 1 };
    const res = optimize(spec);
    assert.deepEqual(verifyPlan(spec, res), []);
    assert.equal(res.table[0], 0, "host pinned to table 1");
    return { spec, res };
  };
  const row = (label, met, total, m) => `<tr><td>${label}</td><td class="n">${met} of ${total}</td><td class="n">${m}</td></tr>`;
  const off = run("off");
  const spread = run("spread");
  const base = baselinePlan(off.spec);
  const baseRes = describe(off.spec, weightMatrix(off.spec), base, base);
  assert.ok(guide.includes(row("In the order typed", baseRes.rulesMet, baseRes.rulesTotal, most(off.spec, base))), "list-order row");
  assert.ok(guide.includes(row("Ignore groups", off.res.rulesMet, off.res.rulesTotal, most(off.spec, off.res.table))), "ignore row");
  assert.ok(guide.includes(row("Spread each group", spread.res.rulesMet, spread.res.rulesTotal, most(spread.spec, spread.res.table))), "spread row");
});
