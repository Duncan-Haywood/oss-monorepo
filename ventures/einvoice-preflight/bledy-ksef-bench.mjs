// Błędy faktury KSeF: the example FA(3) invoice (examples/fa3-invoice.xml, valid against the
// published FA(3) XSD) with one common mistake put in at a time, each checked by this tool's
// offline FA(3) reader (fa3.mjs: the XSD from fa3-xsd.mjs, then the PL-nnn checks). It measures
// what bledy-faktury-ksef.html says: which PL rule a given slip produces and whether the reader
// would block the file before it is sent to KSeF.
//
//   node bledy-ksef-bench.mjs     # prints the table quoted on the page
//
// PL-nnn are this tool's own ids, not KSeF error codes; where the reader names the KSeF refusal
// (UTF-8 only, the duplicate check), the page says so in its words. An observation about edited
// files, not KSeF's acceptance and not tax advice.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isBlocking, preflightDocuments } from "./report.mjs";

export const BASE = new URL("./examples/fa3-invoice.xml", import.meta.url);
export const baseFile = () => readFileSync(BASE, "utf8");

/** Replace exactly one occurrence, so an example change that moves the text fails loudly. */
function once(xml, from, to) {
  const n = xml.split(from).length - 1;
  if (n !== 1) throw new Error(`expected one ${JSON.stringify(from)}, found ${n}`);
  return xml.replace(from, to);
}
const drop = (re) => (xml) => {
  if (!re.test(xml)) throw new Error(`nothing to drop for ${re}`);
  return xml.replace(re, "");
};

/** Today in Poland plus seven days, so the future-date case stays in the future and inside the XSD's range. */
const inAWeek = () => new Date(Date.now() + 7 * 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });

/** [anchor, label (Polish, as on the page), make]. The anchor is the rule the page files it under. */
export const CASES = [
  ["ok", "Przykładowa faktura, poprawna", (x) => x],
  ["PL-002", "NIP sprzedawcy z błędną cyfrą kontrolną (5260250996)", (x) => once(x, "<NIP>5260250995</NIP>", "<NIP>5260250996</NIP>")],
  ["PL-015", "NIP z kreskami (526-025-09-95)", (x) => once(x, "<NIP>5260250995</NIP>", "<NIP>526-025-09-95</NIP>")],
  ["PL-014", "brak numeru faktury (P_2)", drop(/\s*<P_2>[^<]*<\/P_2>/)],
  ["PL-015", "data wystawienia po polsku (02.03.2026 zamiast 2026-03-02)", (x) => once(x, "<P_1>2026-03-02</P_1>", "<P_1>02.03.2026</P_1>")],
  ["PL-015", "kwota z przecinkiem (1200,00)", (x) => once(x, "<P_13_1>1200.00</P_13_1>", "<P_13_1>1200,00</P_13_1>")],
  ["PL-004", "stawka zapisana jako „23%”", (x) => once(x, "<P_11>200.00</P_11>\n      <P_12>23</P_12>", "<P_11>200.00</P_11>\n      <P_12>23%</P_12>")],
  ["PL-005", "ilość x cena nie daje wartości netto wiersza (P_11)", (x) => once(x, "<P_11>200.00</P_11>", "<P_11>210.00</P_11>")],
  ["PL-006", "suma netto stawki 23% (P_13_1) inna niż suma wierszy", (x) => once(x.replace("<P_15>1584.00</P_15>", "<P_15>1594.00</P_15>").replace("<P_14_1>276.00</P_14_1>", "<P_14_1>278.30</P_14_1>"), "<P_13_1>1200.00</P_13_1>", "<P_13_1>1210.00</P_13_1>")],
  ["PL-007", "podatek (P_14_1) nie równa się 23% netto", (x) => once(x.replace("<P_15>1584.00</P_15>", "<P_15>1585.00</P_15>"), "<P_14_1>276.00</P_14_1>", "<P_14_1>277.00</P_14_1>")],
  ["PL-008", "kwota należności ogółem (P_15) niezgodna z sumami", (x) => once(x, "<P_15>1584.00</P_15>", "<P_15>1548.00</P_15>")],
  ["PL-009", "ten sam numer wiersza (NrWierszaFa) dwa razy", (x) => once(x, "<NrWierszaFa>2</NrWierszaFa>", "<NrWierszaFa>1</NrWierszaFa>")],
  ["PL-011", "faktura w EUR bez podatku przeliczonego na PLN (P_14_1W)", (x) => once(x, "<KodWaluty>PLN</KodWaluty>", "<KodWaluty>EUR</KodWaluty>")],
  ["PL-014", "brak bloku Adnotacje", drop(/\s*<Adnotacje>.*?<\/Adnotacje>/s)],
  ["PL-001", "WariantFormularza 2 (schemat FA(2))", (x) => once(x, "<WariantFormularza>3</WariantFormularza>", "<WariantFormularza>2</WariantFormularza>")],
  ["PL-021", "data wystawienia (P_1) za tydzień", (x) => once(x, "<P_1>2026-03-02</P_1>", `<P_1>${inAWeek()}</P_1>`)],
  ["PL-018", "plik zapisany z BOM UTF-8 (EF BB BF)", (x) => "\uFEFF" + x],
  ["PL-018", "deklaracja kodowania windows-1250", (x) => once(x, 'encoding="UTF-8"', 'encoding="windows-1250"')],
  ["PL-018", "instrukcja przetwarzania (<?xml-stylesheet?>) w pliku", (x) => once(x, "<Faktura ", '<?xml-stylesheet type="text/xsl" href="faktura.xsl"?>\n<Faktura ')],
  ["PL-019", "znak sterujący w nazwie towaru (np. z kopiowania z Excela)", (x) => once(x, "<P_7>Szkolenie</P_7>", "<P_7>Szkolenie\u0001</P_7>")],
  ["PL-017", "plik ucięty w połowie (np. przerwany eksport)", (x) => x.slice(0, x.indexOf("<FaWiersz>") + 40)],
];

/** The duplicate check runs across files: the same invoice sent twice in one batch. */
export const DUPLICATE = ["PL-022", "ta sama faktura (NIP sprzedawcy, rodzaj, numer P_2) wysłana drugi raz"];

function split(findings) {
  const blocking = findings.filter(isBlocking).map((f) => f.rule);
  const other = findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`);
  return { blocking: [...new Set(blocking)].sort(), other: [...new Set(other)].sort() };
}

async function check(docs) {
  const out = await preflightDocuments(docs, {});
  return split(out.reports[out.reports.length - 1].errors);
}

/** For each case: its anchor, label and what the reader found; the duplicate case last. */
export async function caseTable() {
  const base = baseFile();
  const rows = [];
  for (const [anchor, label, make] of CASES) rows.push({ anchor, label, result: await check([{ name: "faktura.xml", source: make(base) }]) });
  rows.push({ anchor: DUPLICATE[0], label: DUPLICATE[1], result: await check([{ name: "faktura.xml", source: base }, { name: "faktura-kopia.xml", source: base }]) });
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => [...c.blocking, ...c.other].join(", ") || "brak";
  console.log("anchor | case | found");
  for (const r of await caseTable()) console.log(`${r.anchor} | ${r.label} | ${show(r.result)}`);
}
