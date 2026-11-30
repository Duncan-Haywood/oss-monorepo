// Final invoice against its progress invoices (pro/progress.mjs): the job of
// abschlagsrechnung-bench.mjs (two progress invoices, 20,000 + 15,000 net at 19 %, then a final
// invoice over 50,000 net) as real UBL and CII files, parsed as the batch parses them, and the
// batch endpoint's `jobs`. Proprietary (see ../LICENSE, part 2).
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, test } from "node:test";
import { generateInvoice } from "../generate.mjs";
import { inspectInvoiceSource } from "../report.mjs";
import { reconcileJobs, runJobsOf } from "./progress.mjs";
import { createProHandler } from "./server.mjs";
import { MemoryStore } from "./store.mjs";

const party = {
  seller: { name: "Elektro Muster GmbH", street: "Hauptstrasse 1", postal_code: "10115", city: "Berlin", country: "DE", vat_id: "DE136695976", endpoint: { scheme: "EM", id: "rechnung@elektro-muster.example" } },
  buyer: { name: "Bau Beispiel GmbH", street: "Marktplatz 2", postal_code: "20095", city: "Hamburg", country: "DE", vat_id: "DE123456788", endpoint: { scheme: "EM", id: "eingang@bau-beispiel.example" } },
};

/** One invoice of the job, written by the creator, then given its type code and every BT-25. */
function invoice({ number, date, net, code, prepaid = 0, refs = [], lines = [], format = "ubl", currency = "EUR" }) {
  const r = generateInvoice({
    number, issue_date: date, due_date: "2026-12-31", currency, buyer_reference: "BV Hafenstrasse 12", ...party, payment: { iban: "DE02120300000000202051" },
    lines: [{ description: "Elektroinstallation BV Hafenstrasse 12", quantity: 1, unit: "pieces", unit_price: net, tax_percent: 19 }, ...lines],
    prepaid,
  }, { format });
  assert.ok(r.ok, JSON.stringify(r.errors));
  let xml = r.xml;
  if (format === "ubl") {
    xml = xml.replace(/<cbc:InvoiceTypeCode>380</, `<cbc:InvoiceTypeCode>${code}<`);
    const ref = refs.map((n) => `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${n}</cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>`).join("");
    xml = xml.replace(/(\s*<cac:AccountingSupplierParty>)/, `${ref}$1`);
  } else {
    xml = xml.replace(/<ram:TypeCode>380</, `<ram:TypeCode>${code}<`);
    const ref = refs.map((n) => `<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${n}</ram:IssuerAssignedID></ram:InvoiceReferencedDocument>`).join("");
    xml = xml.replace(/(\s*<\/ram:ApplicableHeaderTradeSettlement>)/, `${ref}$1`);
  }
  assert.ok(xml.includes(code), "type code set");
  return { name: `${number}.xml`, source: xml };
}

const AR1 = { number: "AR-2026-009", date: "2026-09-30", net: 20000, code: "875" };
const AR2 = { number: "AR-2026-011", date: "2026-10-30", net: 15000, code: "875" };
const FINAL = { number: "SR-2026-014", date: "2026-11-20", net: 50000, code: "877" };
const PAID = 41650; // 23,800 + 17,850 gross

async function jobs(files, lang = "en") {
  const docs = [];
  for (const f of files) docs.push({ file: f.name, invoice: (await inspectInvoiceSource(f.name, f.source)).invoice });
  return reconcileJobs(docs, { lang });
}

const rules = (j) => j.findings.map((f) => f.rule);

for (const format of ["ubl", "cii"]) {
  test(`every BT-25 is read, not only the first (${format})`, async () => {
    const f = invoice({ ...FINAL, prepaid: PAID, refs: [AR1.number, AR2.number], format });
    const inv = (await inspectInvoiceSource(f.name, f.source)).invoice;
    assert.equal(inv.document_code, "877");
    assert.equal(inv.original_invoice, AR1.number);
    assert.deepEqual(inv.preceding_invoices, [AR1.number, AR2.number]);
    const one = invoice({ ...FINAL, refs: [AR1.number], format });
    assert.equal((await inspectInvoiceSource(one.name, one.source)).invoice.preceding_invoices, undefined, "one reference reads as before");
  });

  test(`a final invoice that deducts the gross of both progress invoices is ok (${format})`, async () => {
    const [j] = await jobs([invoice({ ...AR1, format }), invoice({ ...AR2, format }), invoice({ ...FINAL, prepaid: PAID, refs: [AR1.number, AR2.number], format })]);
    assert.equal(j.status, "ok");
    assert.deepEqual(rules(j), ["PRO-JOB-006"]);
    assert.equal(j.expected, 4165000);
    assert.deepEqual(j.settles.map((s) => s.number), [AR1.number, AR2.number]);
    assert.match(j.findings[0].message, /41,650\.00 EUR/);
  });
}

test("a final invoice that deducts nothing is flagged, though it passes every rule on its own", async () => {
  const [j] = await jobs([invoice(AR1), invoice(AR2), invoice({ ...FINAL, refs: [AR1.number, AR2.number] })], "de");
  assert.equal(j.status, "check");
  assert.deepEqual(rules(j), ["PRO-JOB-001"]);
  assert.match(j.findings[0].message, /zieht nichts ab.*41\.650,00 EUR/);
});

test("deducting the net amounts instead of the gross says how much too much is asked", async () => {
  const [j] = await jobs([invoice(AR1), invoice(AR2), invoice({ ...FINAL, prepaid: 35000, refs: [AR1.number, AR2.number] })], "fr");
  assert.deepEqual(rules(j), ["PRO-JOB-002"]);
  assert.match(j.findings[0].message, /6 650,00 EUR|6 650,00 EUR/);
});

test("another amount gives both figures and the difference", async () => {
  const [j] = await jobs([invoice(AR1), invoice(AR2), invoice({ ...FINAL, prepaid: 23800, refs: [AR1.number, AR2.number] })]);
  assert.deepEqual(rules(j), ["PRO-JOB-003"]);
  assert.match(j.findings[0].message, /deducts 23,800\.00 EUR.*asked for 41,650\.00 EUR \(difference -17,850\.00 EUR\)/);
});

test("deducting as minus lines with their VAT is accepted", async () => {
  const minus = [AR1, AR2].map((p) => ({ description: `abzüglich ${p.number}`, quantity: -1, unit: "pieces", unit_price: p.net, tax_percent: 19 }));
  const [j] = await jobs([invoice(AR1), invoice(AR2), invoice({ ...FINAL, refs: [AR1.number, AR2.number], lines: minus })]);
  assert.equal(j.status, "ok", JSON.stringify(j.findings));
  assert.deepEqual(rules(j), ["PRO-JOB-006"]);
  assert.match(j.findings[0].message, /as minus lines/);
});

test("a named progress invoice not in the batch, and one in the batch not named", async () => {
  const third = { number: "AR-2026-012", date: "2026-11-10", net: 5000, code: "875" };
  const [j] = await jobs([invoice(AR1), invoice(third), invoice({ ...FINAL, prepaid: 23800, refs: [AR1.number, AR2.number] })]);
  assert.deepEqual(rules(j).sort(), ["PRO-JOB-004", "PRO-JOB-005", "PRO-JOB-006"]);
  assert.deepEqual(j.missing, [AR2.number]);
  assert.equal(j.status, "check");
});

test("with no BT-25, the same parties' progress invoices issued before it are counted", async () => {
  const later = { number: "AR-2026-099", date: "2026-12-05", net: 1000, code: "875" };
  const otherBuyer = invoice({ ...AR2, number: "AR-X" });
  otherBuyer.source = otherBuyer.source.replaceAll("DE123456788", "DE811569869");
  const [j] = await jobs([invoice(AR1), invoice(AR2), invoice(later), otherBuyer, invoice({ ...FINAL, prepaid: PAID })]);
  assert.deepEqual(j.settles.map((s) => s.number), [AR1.number, AR2.number]);
  assert.deepEqual(rules(j), ["PRO-JOB-006"]);
});

test("no final invoice, no job; a final invoice alone with no references says nothing", async () => {
  assert.deepEqual(await jobs([invoice(AR1), invoice(AR2)]), []);
  const [j] = await jobs([invoice({ ...FINAL })]);
  assert.equal(j.status, "incomplete");
  assert.deepEqual(j.findings, []);
});

test("a progress invoice in another currency is not added in", async () => {
  const [j] = await jobs([invoice(AR1), invoice({ ...AR2, currency: "CHF" }), invoice({ ...FINAL, prepaid: 23800, refs: [AR1.number, AR2.number] })]);
  assert.equal(j.status, "incomplete");
  assert.deepEqual(j.settles.map((s) => s.number), [AR1.number]);
});

const servers = [];
after(() => {
  for (const s of servers) s.close();
});

test("the batch endpoint returns the job; the files' own verdicts are unchanged", async () => {
  const server = createServer(createProHandler({ store: new MemoryStore(), env: { ADMIN_TOKEN: "t" } }));
  servers.push(server);
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const acct = await (await fetch(`${base}/v1/admin/accounts`, { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify({ name: "Kanzlei Bau" }) })).json();
  const auth = { authorization: `Bearer ${acct.apiKey}`, "content-type": "application/json" };
  const client = await (await fetch(`${base}/v1/clients`, { method: "POST", headers: auth, body: JSON.stringify({ name: "Elektro Muster", country: "DE" }) })).json();
  const docs = [invoice(AR1), invoice(AR2), invoice({ ...FINAL, refs: [AR1.number, AR2.number] })].map((f) => ({ name: f.name, content: f.source }));
  const r = await fetch(`${base}/v1/clients/${client.id}/batches?lang=de`, { method: "POST", headers: auth, body: JSON.stringify({ documents: docs }) });
  assert.equal(r.status, 201);
  const body = await r.json();
  assert.equal(body.jobs.length, 1);
  assert.equal(body.jobs[0].final.number, FINAL.number);
  assert.deepEqual(body.jobs[0].findings.map((f) => f.rule), ["PRO-JOB-001"]);
  assert.ok(!body.results.some((x) => x.findings.some((f) => f.rule.startsWith("PRO-JOB"))), "kept out of each file's findings");

  const plain = await (await fetch(`${base}/v1/clients/${client.id}/batches`, { method: "POST", headers: auth, body: JSON.stringify({ documents: docs.slice(0, 2) }) })).json();
  assert.equal(plain.jobs, undefined, "no final invoice, no jobs field");
});

// Dutch and Polish (added 2026-11-30, final-invoice-jobs-nl-pl-history): every rule has its own
// text in both, with amounts in the language's number format, not the English fallback.
test("every finding reads in Dutch and Polish, with local number formats", async () => {
  const third = { number: "AR-2026-012", date: "2026-11-10", net: 5000, code: "875" };
  const cases = [
    [[invoice(AR1), invoice(AR2), invoice({ ...FINAL, refs: [AR1.number, AR2.number] })], "PRO-JOB-001", /trekt niets af.*41\.650,00 EUR/, /niczego nie odlicza.*41\s650,00 EUR/],
    [[invoice(AR1), invoice(AR2), invoice({ ...FINAL, prepaid: 35000, refs: [AR1.number, AR2.number] })], "PRO-JOB-002", /nettobedrag.*6\.650,00 EUR te veel/, /kwotę netto.*o 6\s?650,00 EUR za dużo/],
    [[invoice(AR1), invoice(AR2), invoice({ ...FINAL, prepaid: 23800, refs: [AR1.number, AR2.number] })], "PRO-JOB-003", /verschil -17\.850,00 EUR/, /różnica -17\s850,00 EUR/],
    [[invoice(AR1), invoice(AR2), invoice({ ...FINAL, prepaid: PAID, refs: [AR1.number, AR2.number] })], "PRO-JOB-006", /^Eindfactuur SR-2026-014 trekt 41\.650,00 EUR af, wat in deze batch voor de voorschotfacturen AR-2026-009 en AR-2026-011 werd gevraagd\.$/, /^Faktura końcowa SR-2026-014 odlicza 41\s650,00 EUR, czyli tyle, ile zażądano w tej partii \(faktury zaliczkowe AR-2026-009 i AR-2026-011\)\.$/],
  ];
  for (const [files, rule, nl, pl] of cases) {
    const [n] = await jobs(files, "nl");
    const [p] = await jobs(files, "pl");
    const fn = n.findings.find((f) => f.rule === rule);
    const fp = p.findings.find((f) => f.rule === rule);
    assert.match(fn.message, nl, rule);
    assert.match(fp.message, pl, rule);
  }
  const [n] = await jobs([invoice(AR1), invoice(third), invoice({ ...FINAL, prepaid: 23800, refs: [AR1.number, AR2.number] })], "nl");
  assert.match(n.findings.find((f) => f.rule === "PRO-JOB-004").message, /^Eindfactuur SR-2026-014 noemt AR-2026-011 \(BT-25\), die niet in deze batch zit/);
  assert.match(n.findings.find((f) => f.rule === "PRO-JOB-005").message, /^Voorschotfactuur AR-2026-012 \(zelfde verkoper/);
  const [p] = await jobs([invoice(AR1), invoice(third), invoice({ ...FINAL, prepaid: 23800, refs: [AR1.number, AR2.number] })], "pl");
  assert.match(p.findings.find((f) => f.rule === "PRO-JOB-004").message, /^Faktura końcowa SR-2026-014 wskazuje fakturę AR-2026-011 \(BT-25\)/);
  assert.match(p.findings.find((f) => f.rule === "PRO-JOB-005").message, /^Faktura zaliczkowa AR-2026-012 \(ten sam sprzedawca/);
  for (const f of [...n.findings, ...p.findings]) assert.doesNotMatch(f.message, /Final invoice|Progress invoice|progress invoice/, "no English left");
});

test("runJobsOf keeps file names, status and rule ids, never invoice numbers or amounts", async () => {
  const third = { number: "AR-2026-012", date: "2026-11-10", net: 5000, code: "875" };
  const js = await jobs([invoice(AR1), invoice(third), invoice({ ...FINAL, prepaid: 23800, refs: [AR1.number, AR2.number] })]);
  const [stored] = runJobsOf(js);
  assert.deepEqual(stored, { file: "SR-2026-014.xml", status: "check", rules: ["PRO-JOB-004", "PRO-JOB-005", "PRO-JOB-006"].filter((r) => stored.rules.includes(r)), settles: ["AR-2026-009.xml"], missing: 1 });
  assert.deepEqual([...stored.rules].sort(), ["PRO-JOB-004", "PRO-JOB-005", "PRO-JOB-006"]);
  const text = JSON.stringify(stored);
  assert.doesNotMatch(text, /AR-2026-011[^.]|23,?800|41,?650|EUR/, "the missing BT-25 is counted, not named; no amounts");
});

test("the batch's jobs land in the client's history, and a later corrected final invoice closes the dashboard's flag", async () => {
  const server = createServer(createProHandler({ store: new MemoryStore(), env: { ADMIN_TOKEN: "t" } }));
  servers.push(server);
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const acct = await (await fetch(`${base}/v1/admin/accounts`, { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify({ name: "Kanzlei Bau" }) })).json();
  const auth = { authorization: `Bearer ${acct.apiKey}`, "content-type": "application/json" };
  const client = await (await fetch(`${base}/v1/clients`, { method: "POST", headers: auth, body: JSON.stringify({ name: "Elektro Muster", country: "DE" }) })).json();
  const send = async (final) => {
    const docs = [invoice(AR1), invoice(AR2), final].map((f) => ({ name: f.name, content: f.source }));
    const r = await fetch(`${base}/v1/clients/${client.id}/batches?lang=nl`, { method: "POST", headers: auth, body: JSON.stringify({ documents: docs }) });
    assert.equal(r.status, 201);
    return r.json();
  };
  const first = await send(invoice({ ...FINAL, refs: [AR1.number, AR2.number] }));
  assert.match(first.jobs[0].findings[0].message, /^Eindfactuur/, "lang=nl reaches the job texts");
  assert.deepEqual(first.run.jobs, [{ file: "SR-2026-014.xml", status: "check", rules: ["PRO-JOB-001"], settles: ["AR-2026-009.xml", "AR-2026-011.xml"], missing: 0 }]);
  const hist = await (await fetch(`${base}/v1/clients/${client.id}/history`, { headers: auth })).json();
  assert.deepEqual(hist.items[0].jobs, first.run.jobs, "kept in the history");

  let dash = await (await fetch(`${base}/v1/dashboard`, { headers: auth })).json();
  assert.equal(dash.clients[0].status, "attention", "a final invoice that deducts nothing needs attention even though every file passes");
  assert.equal(dash.clients[0].jobsToCheck, 1);
  assert.deepEqual(dash.clients[0].openJobs.map((j) => j.file), ["SR-2026-014.xml"]);
  assert.equal(dash.totals.jobsToCheck, 1);

  await send(invoice({ ...FINAL, prepaid: PAID, refs: [AR1.number, AR2.number] }));
  dash = await (await fetch(`${base}/v1/dashboard`, { headers: auth })).json();
  assert.equal(dash.clients[0].jobsToCheck, 0, "the corrected final invoice, checked again under its name, closes it");
  assert.equal(dash.clients[0].jobs, 1);
});
