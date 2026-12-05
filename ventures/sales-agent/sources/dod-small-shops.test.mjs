// Invented companies, UEIs and numbers only: no row here is from USAspending.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { windows, buildProspects, summarize, toCsv, csvRows, COLUMNS, insideRepo, parseArgs, fetchAll, query, naicsWords, DEFAULT_NAICS, WEIGHTS } from "./dod-small-shops.mjs";

let n = 0;
const award = (o) => {
  n++;
  return { "Award ID": `W00TEST${n}`, generated_internal_id: `CONT_AWD_W00TEST${n}`, "Recipient Name": "ACME MACHINE LLC", "Recipient UEI": "AAAAAAAAAAA1", "Award Amount": 10000, "Base Obligation Date": "2026-03-01", "Start Date": "2026-06-01", "Awarding Sub Agency": "Defense Logistics Agency", Description: "BUSHING", NAICS: { code: "332710", description: "MACHINE SHOPS" }, "Recipient Location": { location_country_code: "USA", city_name: "DAYTON", state_code: "OH", zip5: "45402" }, ...o };
};

test("a shop with several awards from several commands ranks above a one-award shop; awards group by UEI", () => {
  const awards = [
    award({ "Award Amount": 40000, "Base Obligation Date": "2026-08-01", "Start Date": "2027-11-01", Description: "PIN, STRAIGHT" }),
    award({ "Awarding Sub Agency": "Department of the Army" }),
    award({ "Awarding Sub Agency": "Department of the Navy", "Award Amount": 0 }),
    award({ "Recipient UEI": "BBBBBBBBBBB2", "Recipient Name": "SMALL TURN CO", NAICS: { code: "332721" } }),
  ];
  const r = buildProspects(awards, { today: "2026-11-30" });
  assert.equal(r.recipients, 2);
  assert.deepEqual(r.prospects.map((p) => p.company), ["ACME MACHINE LLC", "SMALL TURN CO"]);
  const a = r.prospects[0];
  assert.equal(a.awards, 3);
  assert.equal(a.agency_count, 3);
  assert.equal(a.sizable, 1);
  assert.equal(a.total_obligated, 50000);
  assert.equal(a.last_award, "2026-08-01"); // the award date, not the performance start
  assert.match(a.latest_award, /^PIN, STRAIGHT \(W00TEST/);
  assert.match(a.why, /awarded within 180 days/);
  assert.equal(a.score, 3 + 3 * WEIGHTS.perAgency + 1 + WEIGHTS.recent);
  assert.equal(r.prospects[1].trade, "precision turned parts");
  assert.equal(a.source, `https://www.usaspending.gov/award/${awards[0].generated_internal_id}`);
});

test("the same award returned by two NAICS queries counts once", () => {
  const a = award({});
  const r = buildProspects([a, { ...a }], { today: "2026-11-30" });
  assert.equal(r.prospects[0].awards, 1);
  assert.equal(r.awards, 1);
});

test("foreign recipients, missing UEIs and suppressed names or UEIs are dropped", () => {
  const r = buildProspects([
    award({ "Recipient UEI": "" }),
    award({ "Recipient UEI": "CCCCCCCCCCC3", "Recipient Location": { location_country_code: "CAN" } }),
    award({ "Recipient UEI": "DDDDDDDDDDD4", "Recipient Name": "Skip Me Inc" }),
    award({ "Recipient UEI": "EEEEEEEEEEE5" }),
    award({ "Recipient UEI": "FFFFFFFFFFF6" }),
  ], { today: "2026-11-30", suppress: new Set(["skip me inc", "eeeeeeeeeee5"]) });
  assert.deepEqual(r.dropped, { noUei: 1, foreign: 1, suppressed: 2 });
  assert.equal(r.prospects.length, 1);
});

test("a recipient with hundreds of awards is flagged and pushed down", () => {
  const many = Array.from({ length: WEIGHTS.bulkAwards }, () => award({ "Recipient UEI": "GGGGGGGGGGG7", "Recipient Name": "BIG PARTS DIST" }));
  const r = buildProspects([...many, award({ "Base Obligation Date": "2026-11-20", "Awarding Sub Agency": "Department of the Army" }), award({})], { today: "2026-11-30" });
  const big = r.prospects.find((p) => p.company === "BIG PARTS DIST");
  assert.equal(big.bulk, "likely");
  assert.equal(r.prospects[0].company, "ACME MACHINE LLC");
});

test("CSV has research.mjs's headers, empty Email and Website, and defuses formula cells", () => {
  const r = buildProspects([award({ "Recipient Name": "=HYPERLINK(1)" })], { today: "2026-11-30" });
  const csv = toCsv(csvRows(r.prospects), COLUMNS);
  const [head, row] = csv.trim().split("\n");
  assert.ok(head.startsWith("rank,Company name,Email,Industry,Country/Region,Website"));
  assert.match(row, /^1,'=HYPERLINK\(1\),,Manufacturing - machine shop,US,,DAYTON,OH,45402,/);
});

test("summary holds counts only: no name, UEI or address", () => {
  const r = buildProspects([award({}), award({ "Recipient UEI": "HHHHHHHHHHH8", "Recipient Name": "OTHER SHOP" })], { today: "2026-11-30" });
  const s = JSON.stringify(summarize(r));
  for (const secret of ["ACME", "OTHER SHOP", "AAAAAAAAAAA1", "DAYTON", "45402"]) assert.ok(!s.includes(secret), secret);
  assert.equal(summarize(r).kept, 2);
});

test("args: --out or --summary required; --naics checked; the repository is refused as a destination", () => {
  assert.throws(() => parseArgs([]), /--summary/);
  assert.throws(() => parseArgs(["--summary", "--naics", "33271"]), /six-digit/);
  assert.deepEqual(parseArgs(["--summary", "--naics", "332710, 336413"]).naics, ["332710", "336413"]);
  assert.deepEqual(parseArgs(["--summary"]).naics, DEFAULT_NAICS);
  assert.ok(insideRepo(join(process.cwd(), "x.csv")));
  assert.equal(insideRepo(join(tmpdir(), "nope", "x.csv")), "");
  assert.equal(naicsWords("999999"), "NAICS 999999");
});

test("fetchAll pages each NAICS code until hasNext is false and sends the DoD small-business filter", async () => {
  const bodies = [];
  const fetchImpl = async (u, init) => {
    const b = JSON.parse(init.body);
    if (String(u).includes("_count")) return { ok: true, json: async () => ({ results: { contracts: 3 } }) };
    bodies.push(b);
    const code = b.filters.naics_codes.require[0];
    const more = code === "332710" && b.page === 1;
    return { ok: true, json: async () => ({ results: [award({ NAICS: { code } })], page_metadata: { hasNext: more } }) };
  };
  const rows = await fetchAll({ since: "2025-11-30", until: "2026-11-30", naics: ["332710", "336413"], fetchImpl });
  assert.equal(rows.length, 3);
  assert.deepEqual(bodies.map((b) => [b.filters.naics_codes.require[0], b.page]), [["332710", 1], ["332710", 2], ["336413", 1]]);
  const q = query({ since: "a", until: "b", naics: "332710", page: 1 });
  assert.deepEqual(q.filters.recipient_type_names, ["small_business"]);
  assert.equal(q.filters.agencies[0].name, "Department of Defense");
});

test("a code and window over the record cap is read in halves until each fits", async () => {
  // 40 records a day, cap 1,000: 30 days (1,200) splits once, into 15 and 15 days.
  const fetchImpl = async (_u, init) => {
    const t = JSON.parse(init.body).filters.time_period[0];
    const days = Math.round((Date.parse(t.end_date) - Date.parse(t.start_date)) / 864e5) + 1;
    return { ok: true, json: async () => ({ results: { contracts: days * 40 } }) };
  };
  const w = await windows({ since: "2026-11-01", until: "2026-11-30", naics: "336413", fetchImpl, cap: 1000 });
  assert.deepEqual(w, [["2026-11-01", "2026-11-15"], ["2026-11-16", "2026-11-30"]]);
  const one = await windows({ since: "2026-11-01", until: "2026-11-10", naics: "336413", fetchImpl, cap: 1000 });
  assert.deepEqual(one, [["2026-11-01", "2026-11-10"]]);
});
