// Invented companies, emails and numbers only: no row here is from the state's data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildProspects, summarize, toCsv, csvRows, COLUMNS, firstEmail, emailDomain, bestLicense, insideRepo, daysBefore, parseArgs, fetchAll, tradesByIntent, companyTrades, tradeWords, fetchTrades } from "./wa-public-works.mjs";

const PRIME = "900000001";
const intent = (o) => ({ intent_id: String(Math.random()).slice(2, 9), prime_ubi_number: PRIME, prime_company_name: "PRIME BUILDERS INC", hiringcomapanyubi: PRIME, hiringcompanyname: "PRIME BUILDERS INC", agencyname: "EXAMPLE SCHOOL DISTRICT", application_received_date: "2026-10-01T00:00:00.000", companystate: "WA", ...o });
const lic = (o) => ({ statuscode: "A", businesstypecode: "C", businesstypecodedesc: "Corporation", specialtycode1desc: "ELECTRICAL", licenseexpirationdate: "2027-01-01T00:00:00.000", ...o });

test("a sub on several public jobs for several GCs ranks first; the prime's own filing is not a sub", () => {
  const intents = [
    intent({ ubi: "100000001", project_id: "p1", companyname: "SPARK ELECTRIC", email: "ap@spark.example" }),
    intent({ ubi: "100000001", project_id: "p2", companyname: "SPARK ELECTRIC", email: "ap@spark.example", hiringcomapanyubi: "900000002", prime_ubi_number: "900000002", contractname: "Gym roof", application_received_date: "2026-11-20T00:00:00.000" }),
    intent({ ubi: "100000001", project_id: "p3", companyname: "SPARK ELECTRIC", email: "ap@spark.example", hiringcomapanyubi: "100000009" }),
    intent({ ubi: "100000002", project_id: "p1", companyname: "DRY WALLS LLC", email: "office@drywalls.example" }),
    intent({ ubi: "100000002", project_id: "p4", companyname: "DRY WALLS LLC", email: "office@drywalls.example" }),
    intent({ ubi: PRIME, project_id: "p1", companyname: "PRIME BUILDERS INC", email: "pm@prime.example" }),
  ];
  const licenses = [lic({ ubi: "100000001" }), lic({ ubi: "100000002", specialtycode1desc: "DRYWALL", businesstypecode: "L" })];
  const r = buildProspects(intents, licenses, { today: "2026-11-30" });
  assert.equal(r.subs, 2);
  assert.deepEqual(r.prospects.map((p) => p.company), ["SPARK ELECTRIC", "DRY WALLS LLC"]);
  const s = r.prospects[0];
  assert.equal(s.jobs, 3);
  assert.equal(s.gcs, 3); // two primes plus a sub that hired it as a lower tier
  assert.match(s.why, /1 as a lower tier/);
  assert.match(s.why, /filed within 90 days/);
  assert.equal(s.latest_job, "Gym roof for EXAMPLE SCHOOL DISTRICT");
  assert.equal(s.website, "spark.example");
  assert.equal(s.rank, 1);
});

test("individuals, inactive registrations, single jobs, missing emails and suppressed rows are dropped and counted", () => {
  const two = (ubi, o = {}) => [intent({ ubi, project_id: `${ubi}a`, ...o }), intent({ ubi, project_id: `${ubi}b`, ...o })];
  const intents = [
    ...two("200000001", { email: "a@one.example" }),
    ...two("200000002", { email: "b@two.example" }),
    ...two("200000003", { email: "" }),
    ...two("200000004", { email: "c@four.example" }),
    ...two("200000005", { email: "d@five.example" }),
    intent({ ubi: "200000006", project_id: "x", email: "e@six.example" }),
  ];
  const licenses = [
    lic({ ubi: "200000001", businesstypecode: "I", businesstypecodedesc: "Individual" }),
    lic({ ubi: "200000002", statuscode: "E" }),
    lic({ ubi: "200000003" }),
    lic({ ubi: "200000004" }),
    lic({ ubi: "200000006" }),
  ];
  const r = buildProspects(intents, licenses, { today: "2026-11-30", suppress: new Set(["four.example"]) });
  assert.equal(r.prospects.length, 0);
  assert.deepEqual(r.dropped, { individual: 1, inactive: 1, noRegistration: 1, noEmail: 1, suppressed: 1, fewJobs: 1 });
  const withInd = buildProspects(intents, licenses, { today: "2026-11-30", includeIndividuals: true });
  assert.ok(withInd.prospects.some((p) => p.email === "a@one.example"));
});

test("the active registration wins over an expired one with a later expiry", () => {
  const l = bestLicense([lic({ statuscode: "E", licenseexpirationdate: "2030-01-01" }), lic({ statuscode: "A", licenseexpirationdate: "2027-01-01", specialtycode1desc: "PLUMBING" })]);
  assert.equal(l.specialtycode1desc, "PLUMBING");
});

test("emails: the first valid address of a cell, free mail has no website", () => {
  assert.equal(firstEmail("  Pay@Firm.example; other@firm.example"), "pay@firm.example");
  assert.equal(firstEmail("n/a"), "");
  assert.equal(emailDomain("owner@gmail.com"), "");
  assert.equal(emailDomain("owner@frontier.com"), "");
  assert.equal(emailDomain("ap@firm.example"), "firm.example");
});

test("the CSV carries research.mjs's headers and defuses spreadsheet formulas", () => {
  const r = buildProspects([intent({ ubi: "300000001", project_id: "a", companyname: "=HYPERLINK(\"x\")", email: "a@b.example" }), intent({ ubi: "300000001", project_id: "b", companyname: "=HYPERLINK(\"x\")", email: "a@b.example" })], [lic({ ubi: "300000001" })], { today: "2026-11-30" });
  const csv = toCsv(csvRows(r.prospects), COLUMNS);
  const [head, row] = csv.trim().split("\n");
  assert.ok(head.startsWith("rank,Company name,Email,Industry,Country/Region,Website"));
  assert.ok(row.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(row.includes("Construction - ELECTRICAL"));
});

test("the summary holds counts only: no company, email or phone", () => {
  const r = buildProspects([intent({ ubi: "400000001", project_id: "a", companyname: "SECRET CO", email: "who@secret.example", phone: "5550000000", companycity: "Tacoma" }), intent({ ubi: "400000001", project_id: "b", companyname: "SECRET CO", email: "who@secret.example" })], [lic({ ubi: "400000001" })], { today: "2026-11-30" });
  const text = JSON.stringify(summarize(r));
  for (const s of ["SECRET", "secret.example", "5550000000", "400000001"]) assert.ok(!text.includes(s), s);
  assert.match(text, /TACOMA/);
});

test("the list is refused inside a git working tree", () => {
  assert.ok(insideRepo(new URL("./x.csv", import.meta.url).pathname));
  assert.notEqual(insideRepo(join(tmpdir(), "x.csv")), insideRepo(new URL("./x.csv", import.meta.url).pathname));
});

test("arguments: --out or --summary is required; ~ expands", () => {
  assert.throws(() => parseArgs([]), /--out/);
  assert.equal(parseArgs(["--summary"]).summary, true);
  assert.ok(!parseArgs(["--out", "~/p.csv"]).out.startsWith("~"));
  assert.throws(() => parseArgs(["--days", "0", "--summary"]), /positive/);
});

test("fetchAll pages the intents and asks for registrations of subs only", async () => {
  const urls = [];
  const fake = async (u) => {
    urls.push(String(u));
    const ds = String(u).includes("t9je-9qwa") ? "intents" : "licenses";
    const body = ds === "intents" ? [{ ubi: "500000001", prime_ubi_number: PRIME }, { ubi: PRIME, prime_ubi_number: PRIME }] : [lic({ ubi: "500000001" })];
    return { ok: true, json: async () => body };
  };
  const d = await fetchAll({ since: "2025-11-30", fetchImpl: fake });
  assert.equal(d.intents.length, 2);
  assert.equal(d.licenses.length, 1);
  const licUrl = new URL(urls.find((u) => u.includes("m8qx-ubtq"))).searchParams.get("$where");
  assert.match(licUrl, /ubi in\('500000001'\)/);
  assert.ok(!licUrl.includes(PRIME));
});

test("pay-app-sized subcontracts outrank many small tickets", () => {
  const many = Array.from({ length: 80 }, (_, i) => intent({ ubi: "600000001", project_id: `t${i}`, companyname: "SAW CUTTERS", email: "a@saw.example", cntrct_amt: "1500", hiringcomapanyubi: `9000001${String(i % 20).padStart(2, "0")}` }));
  const few = [250000, 90000, 60000, 12000].map((amt, i) => intent({ ubi: "600000002", project_id: `b${i}`, companyname: "MECH SUB", email: "b@mech.example", cntrct_amt: String(amt) }));
  const r = buildProspects([...many, ...few], [lic({ ubi: "600000001" }), lic({ ubi: "600000002" })], { today: "2026-11-30" });
  assert.deepEqual(r.prospects.map((p) => p.company), ["MECH SUB", "SAW CUTTERS"]);
  const mech = r.prospects[0];
  assert.equal(mech.pay_app_sized, 3);
  assert.equal(mech.median_subcontract, 60000);
  assert.equal(r.prospects[1].ticket_billing, "likely");
  assert.equal(summarize(r).likely_ticket_billing, 1);
});

test("calendar days back, across a month and a leap day", () => {
  assert.equal(daysBefore("2026-11-30", 365), "2025-11-30");
  assert.equal(daysBefore("2028-03-01", 1), "2028-02-29");
  assert.equal(daysBefore("2026-03-09", 90), "2025-12-09");
});

test("part 2: the trade filed on most of a company's jobs names it, not the registration's General", () => {
  const intents = [
    intent({ intent_id: "11", ubi: "700000001", project_id: "p1", companyname: "NORTH SUB", email: "ap@north.example" }),
    intent({ intent_id: "12", ubi: "700000001", project_id: "p2", companyname: "NORTH SUB", email: "ap@north.example" }),
    intent({ intent_id: "13", ubi: "700000001", project_id: "p3", companyname: "NORTH SUB", email: "ap@north.example" }),
    intent({ intent_id: "14", ubi: "700000002", project_id: "p1", companyname: "NO TRADES CO", email: "ap@none.example" }),
    intent({ intent_id: "15", ubi: "700000002", project_id: "p4", companyname: "NO TRADES CO", email: "ap@none.example" }),
  ];
  // Detail rows as the dataset holds them: a trade can appear twice on one intent (two classifications).
  const trades = [
    { intent_id: "11", trade_name: "Electricians - Inside", work_qty_num: "3" },
    { intent_id: "11", trade_name: "Electricians - Inside", work_qty_num: "1" },
    { intent_id: "11", trade_name: "Laborers", work_qty_num: "1" },
    { intent_id: "12", trade_name: "Electricians  -  Inside", work_qty_num: "2" },
    { intent_id: "13", trade_name: "Laborers", work_qty_num: "5" },
    { intent_id: "13", trade_name: "Electricians - Inside", work_qty_num: "" },
  ];
  const licenses = [lic({ ubi: "700000001", specialtycode1desc: "GENERAL" }), lic({ ubi: "700000002", specialtycode1desc: "GENERAL" })];
  const r = buildProspects(intents, licenses, { today: "2026-11-30", trades });
  const north = r.prospects.find((p) => p.company === "NORTH SUB");
  assert.equal(north.main_trade, "Electricians - Inside");
  assert.equal(north.trade, "electrical");
  assert.equal(north.registered_trade, "GENERAL");
  assert.equal(north.filed_trades, "Electricians - Inside (3 jobs, 6 workers); Laborers (2 jobs, 6 workers)");
  assert.match(north.why, /Electricians - Inside on 3 of 3 jobs/);
  const none = r.prospects.find((p) => p.company === "NO TRADES CO");
  assert.equal(none.main_trade, "");
  assert.equal(none.trade, "GENERAL"); // falls back to the registration
  const row = csvRows([north])[0];
  assert.equal(row.Industry, "Construction - electrical");
  const s = summarize(r);
  assert.equal(s.with_filed_trade, 1);
  assert.ok(s.by_trade_words.some(([t, n]) => t === "electrical" && n === 1));
  assert.ok(s.by_filed_trade.some(([t, n]) => t === "Electricians - Inside" && n === 1));
  assert.ok(!JSON.stringify(s).includes("NORTH"));
});

test("part 2: grouped rows add up; ties go to workers, then the name; unknown trades are lowercased", () => {
  const m = tradesByIntent([{ intent_id: "1", trade_name: "Roofers", workers: "4" }, { intent_id: "1", trade_name: "Roofers", workers: "2" }, { intent_id: "2", trade_name: "Painters", workers: "9" }, { intent_id: "", trade_name: "Roofers" }]);
  assert.equal(m.get("1").get("Roofers"), 6);
  const t = companyTrades([{ intent_id: "1", project_id: "a" }, { intent_id: "2", project_id: "b" }], m);
  assert.deepEqual(t.map((x) => x.trade), ["Painters", "Roofers"]);
  assert.equal(tradeWords("Refrigeration & Air Conditioning  Mechanics"), "HVAC and refrigeration");
  assert.equal(tradeWords("Divers & Tenders"), "divers & tenders");
});

test("part 2: fetchAll asks for the window's intent ids as one grouped range, page by page", async () => {
  const urls = [];
  const fake = async (u) => {
    const s = String(u);
    urls.push(s);
    if (s.includes("t9je-9qwa")) return { ok: true, json: async () => [{ intent_id: "1600005", ubi: "500000001", prime_ubi_number: PRIME }, { intent_id: "1600001", ubi: "500000001", prime_ubi_number: PRIME }] };
    if (s.includes("m8qx-ubtq")) return { ok: true, json: async () => [lic({ ubi: "500000001" })] };
    return { ok: true, json: async () => [{ intent_id: "1600001", trade_name: "Roofers", workers: "2" }] };
  };
  const d = await fetchAll({ since: "2025-11-30", fetchImpl: fake });
  assert.equal(d.trades.length, 1);
  const q = new URL(urls.find((u) => u.includes("h95x-vpyj"))).searchParams;
  assert.equal(q.get("$where"), "intent_id >= 1600001 AND intent_id <= 1600005");
  assert.equal(q.get("$group"), "intent_id,trade_name");
  let calls = 0;
  const pages = await fetchTrades({ minId: 1, maxId: 2, fetchImpl: async () => ({ ok: true, json: async () => (calls++ === 0 ? Array.from({ length: 5000 }, () => ({ intent_id: "1", trade_name: "Roofers" })) : []) }) });
  assert.equal(pages.length, 5000);
  assert.equal(calls, 2);
});
