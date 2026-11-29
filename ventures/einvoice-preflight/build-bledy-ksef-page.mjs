// Writes bledy-faktury-ksef.html: the Polish page on common FA(3) mistakes. Every rule id the
// offline FA(3) reader emits (PL-nnn, from fa3.mjs, fa3-xsd.mjs and report.mjs) with a plain-Polish
// line on what it means and what to do, grouped by whether KSeF itself refuses such a file, plus
// the measured table of bledy-ksef-bench.mjs (which rule a common mistake gives):
//   node build-bledy-ksef-page.mjs
// bledy-ksef-page.test.mjs fails when the reader gains a rule id with no Polish line here, when a
// measured result moves, or when the committed page is not what this writes.
//
// What the page says KSeF does is only what the reader's own messages and the Ministry's list of
// checks on receipt (read for the 2026-11-14 transport rules, docs/posts/2026-11-15-ksef-advance-
// invoice-vat-split.md) say: the schema, encoding, characters, size, issue date and duplicates are
// refusals; sums are not checked by KSeF. Polish text written by the agent (2026-11-29), not yet
// read by a native speaker; terms follow the FA(3) schema.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Every PL-nnn id that appears in the reader's source files. */
export function emittedIds() {
  const ids = new Set();
  for (const f of ["fa3.mjs", "fa3-xsd.mjs", "report.mjs"]) {
    for (const m of readFileSync(new URL(`./${f}`, import.meta.url), "utf8").matchAll(/"(PL-\d{3})"/g)) ids.add(m[1]);
  }
  return [...ids].sort();
}

/**
 * [group, what it means, what to do] per rule id, in Polish. Groups: "schema" (KSeF refuses a file
 * that fails the FA(3) schema), "send" (refused on receipt: encoding, characters, size, date,
 * duplicate), "sums" (KSeF does not check sums: the invoice is accepted with the error in it),
 * "data" (checked here; not claimed as a KSeF refusal).
 */
export const PL = {
  "PL-001": ["schema", "Plik nie jest fakturą FA(3): WariantFormularza nie wynosi 3 albo brak bloku Fa.", "Wyeksportuj fakturę z programu w strukturze FA(3) (WariantFormularza 3); od 1 lutego 2026 KSeF przyjmuje tylko FA(3)."],
  "PL-002": ["data", "NIP (sprzedawcy, nabywcy lub podmiotu trzeciego) nie przechodzi kontroli cyfry kontrolnej.", "Przepisz NIP z dokumentu kontrahenta, bez kresek i spacji; najczęściej zamienione są dwie cyfry."],
  "PL-004": ["schema", "Stawka w wierszu (P_12) nie należy do listy FA(3).", "Wpisz sam kod stawki: 23, 22, 8, 7, 5, 4, 3, „0 KR”, „0 WDT”, „0 EX”, zw, oo, „np I” lub „np II”, bez znaku %."],
  "PL-005": ["sums", "W wierszu ilość (P_8B) razy cena jednostkowa netto (P_9A) nie daje wartości netto (P_11).", "Popraw ilość, cenę lub wartość netto wiersza tak, by zgadzały się co do grosza."],
  "PL-006": ["sums", "Suma netto dla stawki (P_13_n) nie zgadza się z wierszami w tej stawce, albo brak pola, choć wiersze ją mają.", "Zsumuj wartości netto wierszy w każdej stawce i wpisz wynik w odpowiednie pole P_13_n."],
  "PL-007": ["sums", "Podatek dla stawki (P_14_n) nie jest równy stawce od sumy netto (P_13_n).", "Policz podatek od sumy netto danej stawki i zaokrąglij do grosza."],
  "PL-008": ["sums", "Kwota należności ogółem (P_15) nie jest sumą kwot netto i podatku.", "Wpisz w P_15 sumę wszystkich P_13_n i P_14_n (przy korekcie: różnicę)."],
  "PL-009": ["data", "Ten sam numer wiersza (NrWierszaFa) występuje dwa razy.", "Ponumeruj wiersze kolejno 1, 2, 3… (w korekcie wiersz „przed”, StanPrzed, może powtórzyć numer wiersza „po”)."],
  "PL-011": ["data", "Faktura w walucie obcej podaje podatek, ale bez podatku przeliczonego na złote (P_14_nW).", "Dodaj P_14_nW: kwotę podatku przeliczoną na złote, po kursie, który stosujesz do VAT."],
  "PL-012": ["schema", "W pliku jest element, którego schemat FA(3) w tym miejscu nie przewiduje, albo jest go za dużo.", "Usuń zbędny element albo przenieś go tam, gdzie schemat go dopuszcza; komunikat podaje ścieżkę."],
  "PL-013": ["schema", "Elementy są w złej kolejności albo treści nie da się dopasować do schematu.", "Ułóż elementy w kolejności ze schematu FA(3); zwykle wystarczy eksport z programu zamiast ręcznej edycji XML."],
  "PL-014": ["schema", "Brakuje elementu wymaganego przez schemat FA(3), np. numeru faktury (P_2) lub bloku Adnotacje.", "Uzupełnij wskazany element; Adnotacje są obowiązkowe także wtedy, gdy wszystkie odpowiedzi są przecząco (2 lub N)."],
  "PL-015": ["schema", "Wartość nie pasuje do typu ze schematu: data, kwota, długość, wzorzec, zakres albo lista kodów.", "Daty zapisuj jako RRRR-MM-DD, kwoty z kropką (1200.00), NIP jako 10 cyfr bez kresek."],
  "PL-016": ["schema", "Brak wymaganego atrybutu albo atrybut o stałej wartości ma inną wartość (np. kodSystemowy w KodFormularza).", "Przepisz nagłówek dokładnie: KodFormularza kodSystemowy=\"FA (3)\" wersjaSchemy=\"1-0E\"."],
  "PL-017": ["schema", "XML nie jest poprawnie zbudowany: znacznik nie jest zamknięty albo zamyka się w złej kolejności; tak wygląda ucięty plik.", "Wyeksportuj fakturę jeszcze raz i sprawdź, czy plik kończy się na </Faktura>."],
  "PL-018": ["send", "Kodowanie lub nagłówek pliku: KSeF przyjmuje tylko UTF-8 bez znacznika BOM i bez instrukcji przetwarzania poza deklaracją XML.", "Zapisz plik jako UTF-8 bez BOM, z encoding=\"UTF-8\", i usuń wiersze takie jak <?xml-stylesheet?>."],
  "PL-019": ["send", "W pliku są znaki, których XML nie dopuszcza albo które KSeF odrzuca (znaki sterujące, często z bazy danych lub z Excela).", "Usuń te znaki (komunikat wskazuje pierwszy i wiersz); zniekształcone polskie litery popraw u źródła eksportu."],
  "PL-020": ["send", "Plik przekracza limit rozmiaru KSeF albo ma załącznik (Zalacznik), który KSeF przyjmuje tylko w sesji wsadowej.", "Podziel fakturę albo wyślij ją w sesji wsadowej po włączeniu załączników w e-Urzędzie Skarbowym."],
  "PL-021": ["send", "Data wystawienia (P_1) jest późniejsza niż dzisiejsza data w Polsce.", "Ustaw P_1 na dzień wystawienia albo wyślij fakturę w tym dniu lub później."],
  "PL-022": ["send", "Dwa pliki mają ten sam NIP sprzedawcy, rodzaj faktury i numer (P_2): KSeF odrzuca drugi jako duplikat (błąd 440).", "Nadaj każdej fakturze własny numer P_2; oddziały pod jednym NIP potrzebują wspólnej numeracji."],
  "PL-023": ["sums", "Na fakturze zaliczkowej lub rozliczeniowej (ZAL, ROZ albo ich korekcie) suma dla stawki nie zgadza się z podziałem płatności między stawki.", "Podziel zapłatę według udziału każdej stawki w wartości brutto zamówienia; podatek = część × stawka / (100 + stawka)."],
  "PL-024": ["sums", "Wartość zamówienia (WartoscZamowienia) na fakturze zaliczkowej nie jest sumą netto i podatku wierszy zamówienia.", "Wpisz w WartoscZamowienia wartość brutto zamówienia: sumę P_11NettoZ i P_11VatZ."],
  "PL-025": ["sums", "W wierszu zamówienia ilość (P_8BZ) razy cena (P_9AZ) nie daje wartości netto (P_11NettoZ).", "Popraw ilość, cenę lub wartość netto wiersza zamówienia co do grosza."],
};

const GROUPS = [
  ["schema", "Schemat FA(3): KSeF odrzuca plik", "Plik niezgodny ze schematem FA(3) KSeF odrzuca w całości. Te reguły sprawdzają opublikowany schemat (XSD) tak jak KSeF: elementy, ich kolejność, typy wartości, atrybuty nagłówka."],
  ["send", "Przyjęcie pliku: KSeF odrzuca plik", "Kontrole, które Ministerstwo Finansów wymienia dla plików przyjmowanych przez KSeF: kodowanie, znaki, rozmiar, data wystawienia i duplikaty."],
  ["sums", "Kwoty: KSeF ich nie liczy", "KSeF nie sprawdza rachunków na fakturze. Faktura z błędną sumą zostaje przyjęta i trafia do ewidencji z błędem; poprawić ją można już tylko fakturą korygującą. Dlatego warto policzyć przed wysłaniem."],
  ["data", "Pozostałe dane", "Sprawdzane tutaj, ale nie opisujemy ich jako powodu odrzucenia przez KSeF: cyfra kontrolna NIP, numery wierszy, podatek w PLN na fakturze walutowej."],
];
const STATUS = { schema: "odrzuca", send: "odrzuca", sums: "przyjmuje z błędem", data: "nie twierdzimy, że odrzuca" };

/**
 * Measured by bledy-ksef-bench.mjs on 2026-11-29 (the example examples/fa3-invoice.xml, one mistake
 * per copy, the reader as the checker runs it). bledy-ksef-page.test.mjs re-runs the bench and fails
 * when a result moves; [label, rules found].
 */
export const MEASURED = [
  ["Przykładowa faktura, poprawna", "brak"],
  ["NIP sprzedawcy z błędną cyfrą kontrolną (5260250996)", "PL-002"],
  ["NIP z kreskami (526-025-09-95)", "PL-002, PL-015"],
  ["brak numeru faktury (P_2)", "PL-014"],
  ["data wystawienia po polsku (02.03.2026 zamiast 2026-03-02)", "PL-015"],
  ["kwota z przecinkiem (1200,00)", "PL-006, PL-008, PL-015"],
  ["stawka zapisana jako „23%”", "PL-004, PL-006"],
  ["ilość x cena nie daje wartości netto wiersza (P_11)", "PL-005, PL-006"],
  ["suma netto stawki 23% (P_13_1) inna niż suma wierszy", "PL-006, PL-008"],
  ["podatek (P_14_1) nie równa się 23% netto", "PL-007"],
  ["kwota należności ogółem (P_15) niezgodna z sumami", "PL-008"],
  ["ten sam numer wiersza (NrWierszaFa) dwa razy", "PL-009"],
  ["faktura w EUR bez podatku przeliczonego na PLN (P_14_1W)", "PL-011"],
  ["brak bloku Adnotacje", "PL-014"],
  ["WariantFormularza 2 (schemat FA(2))", "PL-001, PL-015"],
  ["data wystawienia (P_1) za tydzień", "PL-021"],
  ["plik zapisany z BOM UTF-8 (EF BB BF)", "PL-018"],
  ["deklaracja kodowania windows-1250", "PL-018"],
  ["instrukcja przetwarzania (<?xml-stylesheet?>) w pliku", "PL-018"],
  ["znak sterujący w nazwie towaru (np. z kopiowania z Excela)", "PL-019"],
  ["plik ucięty w połowie (np. przerwany eksport)", "PL-017"],
  ["ta sama faktura (NIP sprzedawcy, rodzaj, numer P_2) wysłana drugi raz", "PL-022"],
];

const group = (code) => (Object.hasOwn(PL, code) ? PL[code][0] : undefined);

/** How KSeF treats a measured case: refused when any rule found is a schema or receipt rule. */
export function verdict(found) {
  if (found === "brak") return "ok";
  const gs = found.split(", ").map(group);
  if (gs.some((g) => g === "schema" || g === "send")) return "refused";
  if (gs.some((g) => g === "sums")) return "accepted";
  return "data";
}
const VERDICT = { ok: "przechodzi", refused: "<strong>KSeF odrzuca</strong>", accepted: "<em>KSeF przyjmie, błąd zostaje</em>", data: "błąd danych" };

const counts = () => {
  const cases = MEASURED.slice(1).map(([, f]) => verdict(f));
  return { total: cases.length, refused: cases.filter((v) => v === "refused").length, accepted: cases.filter((v) => v === "accepted").length, data: cases.filter((v) => v === "data").length };
};

const FAQ = () => {
  const c = counts();
  return [
    ["Czy KSeF sprawdza kwoty na fakturze?", `Nie. KSeF sprawdza zgodność pliku ze schematem FA(3) oraz to, co Ministerstwo Finansów wymienia przy przyjmowaniu plików (kodowanie, znaki, rozmiar, data wystawienia, duplikaty), ale nie liczy sum. W naszej próbie ${c.accepted} z ${c.total} typowych błędów to błędy w kwotach, które KSeF by przyjął; taka faktura trafia do ewidencji z błędem.`],
    ["Dlaczego KSeF odrzucił moją fakturę z datą 02.03.2026?", "Schemat FA(3) przyjmuje daty tylko w formacie RRRR-MM-DD, czyli 2026-03-02. Tak samo kwoty: z kropką (1200.00), nie z przecinkiem. Plik z polskim zapisem daty lub kwoty jest niezgodny ze schematem i KSeF go odrzuca."],
    ["Czy PL-001 do PL-025 to kody błędów KSeF?", "Nie. To oznaczenia reguł tego narzędzia. KSeF zwraca własne kody (np. 440 dla duplikatu); tutaj każdy komunikat mówi, co jest nie tak i w którym elemencie pliku, żeby poprawić fakturę przed wysłaniem."],
    ["Jak sprawdzić fakturę FA(3) przed wysłaniem do KSeF?", "Przeciągnij plik XML do sprawdzarki tego narzędzia. Sprawdzenie działa w przeglądarce: plik nie jest nigdzie wysyłany, a narzędzie rozpoznaje FA(3) samo po przestrzeni nazw. Wynik pokazuje regułę, element i wskazówkę, co poprawić."],
  ];
};

function foundCell(found) {
  if (found === "brak") return "nic";
  return found.split(", ").map((code) => `<a href="#r-${code}">${code}</a>`).join(", ");
}

export function renderPage() {
  const ids = emittedIds();
  const c = counts();
  const faq = FAQ();
  const schema = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  const body = GROUPS.map(([key, title, lede]) => {
    const list = ids.filter((id) => group(id) === key);
    if (!list.length) return "";
    return `<section>
<h2>${esc(title)}</h2>
<p class="note">${esc(lede)}</p>
<div class="table-wrap"><table class="stack">
<thead><tr><th scope="col">Reguła</th><th scope="col">Co jest nie tak</th><th scope="col">Co zrobić</th></tr></thead>
<tbody>
${list.map((id) => `<tr id="r-${id}"><td><strong>${id}</strong><br><span class="sev sev-${key}">${STATUS[key]}</span></td><td>${esc(PL[id][1])}</td><td>${esc(PL[id][2])}</td></tr>`).join("\n")}
</tbody></table></div>
</section>`;
  }).join("\n");
  const measured = MEASURED.map(([label, found]) => `<tr><td>${esc(label)}</td><td>${foundCell(found)}</td><td>${VERDICT[verdict(found)]}</td></tr>`).join("\n");
  const title = "Błędy faktury KSeF (FA(3)): które odrzuci, a które przejdą";
  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2032%2032'%3E%3Crect%20width='32'%20height='32'%20rx='7'%20fill='%237e551b'/%3E%3Ctext%20x='16'%20y='23'%20font-size='20'%20font-family='system-ui,sans-serif'%20font-weight='700'%20text-anchor='middle'%20fill='%23fff'%3EE%3C/text%3E%3C/svg%3E">
<title>${esc(title)}</title>
<meta name="description" content="${c.total} typowych błędów w fakturze FA(3) sprawdzonych: ${c.refused} KSeF odrzuci, ${c.accepted} błędów w kwotach przejdzie do ewidencji. Sprawdź plik przed wysłaniem, w przeglądarce.">
<meta name="robots" content="index, follow">
<link rel="canonical" href="https://example.invalid/einvoice-preflight/bledy-faktury-ksef.html">
<link rel="alternate" hreflang="en" href="poland-ksef-e-invoice-mandate.html">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="Sprawdzone na pliku: które typowe błędy w fakturze FA(3) KSeF odrzuca, a które błędy w kwotach przyjmuje bez słowa.">
<meta property="og:locale" content="pl_PL">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
<style>:root{color-scheme:light;font-family:system-ui,sans-serif;color:#15202b;background:#eef2f6}body{max-width:1000px;margin:auto;padding:1.5rem 16px}a{color:#0b5f8a;overflow-wrap:anywhere}.eyebrow{font-weight:700;letter-spacing:.04em;color:#0b5f8a;font-size:.85rem}header{margin:1rem 0}h1{font-size:clamp(1.7rem,5vw,2.6rem);line-height:1.05;margin:.3rem 0;max-width:26ch}.lede{font-size:1.05rem;max-width:66ch;color:#3d4f5f}section{background:#fff;border:1px solid #d3dbe4;border-radius:14px;padding:1.1rem 1.3rem;box-shadow:0 8px 24px #15202b10;margin:1rem 0}h2{margin-top:0}.table-wrap{overflow-x:auto}table{width:100%;min-width:700px;border-collapse:collapse;margin:.6rem 0;font-size:.9rem}th,td{text-align:left;padding:7px 9px;border-bottom:1px solid #d3dbe4;vertical-align:top}td:first-child{white-space:nowrap}@media(max-width:600px){table.stack{min-width:0}table.stack td:first-child{white-space:normal}}th{font-size:.78rem;text-transform:uppercase;letter-spacing:.04em;color:#3d4f5f}.sev{font-size:.78rem;font-weight:600}.sev-schema,.sev-send{color:#a3271c}.sev-sums{color:#8a5a00}.sev-data{color:#3d4f5f}tr:target{background:#fff6d6}.fine,.note{font-size:.88rem;color:#3d4f5f}footer{color:#3d4f5f;font-size:.86rem}footer p{margin:.6rem 0}.cta{display:inline-block;background:#0b5f8a;color:#fff;padding:.6rem 1rem;border-radius:10px;text-decoration:none;font-weight:600;margin:.2rem .4rem .2rem 0}.cta.alt{background:#fff;color:#0b5f8a;border:1px solid #0b5f8a}code{overflow-wrap:anywhere}</style>
</head>
<body>
<main>
<p class="eyebrow"><a href="./" hreflang="en">E-invoice Preflight</a> · <a href="poland-ksef-e-invoice-mandate.html" hreflang="en">KSeF: terminy (po angielsku)</a></p>
<header>
<h1>Błędy faktury KSeF: które plik odrzucą, a które przejdą</h1>
<p class="lede">KSeF odrzuca plik niezgodny ze schematem FA(3) albo z zasadami przyjmowania plików, ale nie liczy kwot. Wbudowaliśmy ${c.total} typowych błędów, każdy osobno, w poprawną fakturę FA(3) i sprawdziliśmy, co wychwyci sprawdzarka tego narzędzia. ${c.refused} z nich KSeF odrzuci, ${c.accepted} to błędy w kwotach, które KSeF przyjmie, a ${c.data} to błędy danych. Pod tabelą każda reguła z krótkim opisem, co poprawić.</p>
<p><a class="cta" href="./#drop">Sprawdź fakturę FA(3) za darmo</a> <a class="cta alt" href="poland-ksef-e-invoice-mandate.html" hreflang="en">Terminy KSeF</a></p>
</header>
<section id="pomiar">
<h2>Który błąd daje którą regułę</h2>
<p>Punktem wyjścia jest przykładowa faktura VAT tego narzędzia (<code>examples/fa3-invoice.xml</code>, trzy wiersze w stawkach 23% i 8%), zgodna z opublikowanym schematem FA(3). W każdą kopię wbudowano dokładnie jeden błąd i sprawdzono ją tak, jak robi to sprawdzarka w przeglądarce. Ostatnia kolumna mówi, jak potraktuje taki plik KSeF, według grupy reguły poniżej.</p>
<div class="table-wrap"><table class="stack">
<thead><tr><th scope="col">Wbudowany błąd</th><th scope="col">Reguły sprawdzarki</th><th scope="col">KSeF</th></tr></thead>
<tbody>
${measured}
</tbody></table></div>
<p class="note">Zmierzone 29 listopada 2026 skryptem <code>bledy-ksef-bench.mjs</code>; test strony powtarza pomiar. Kolumna „KSeF” to nasz opis według grup reguł, nie odpowiedź KSeF: plików nie wysyłaliśmy do KSeF. Warto zauważyć: kwota z przecinkiem łamie schemat i jednocześnie psuje sumy, a stawka „23%” zamiast „23” nie pasuje do listy kodów.</p>
</section>
${body}
<section>
<h2>Dla biur rachunkowych</h2>
<p>Płatna usługa, która objaśnia po polsku każdą regułę na fakturach wielu klientów naraz i prowadzi historię sprawdzeń, jest w przygotowaniu. Na razie niczego nie można kupić: <a href="https://marisstella.app/industries/eu-e-invoicing/" hreflang="en">wczesny dostęp</a>.</p>
</section>
<section id="faq">
<h2>Najczęstsze pytania</h2>
${faq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join("\n")}
</section>
<footer>
<p><strong>Bez gwarancji (no warranty).</strong> To narzędzie jest bezpłatne i udostępniane bez jakiejkolwiek gwarancji, wyraźnej ani dorozumianej. Nie jest poradą prawną, podatkową, finansową ani księgową i nie zastępuje specjalisty (not legal, tax, financial, or accounting advice). <strong>Sprawdź wynik samodzielnie, zanim na nim polegasz.</strong> W granicach dozwolonych prawem autorzy nie odpowiadają za szkody wynikłe z użycia. Wynik sprawdzarki to obserwacja offline, a nie przyjęcie faktury przez KSeF; rozstrzyga KSeF i aktualne przepisy. Tekst polski napisał agent; nie czytał go jeszcze rodzimy użytkownik języka.</p>
<p><strong>Nic nie opuszcza przeglądarki.</strong> Ta strona nie ładuje żadnego skryptu i niczego nie liczy; sprawdzarka działa lokalnie i zlicza tylko anonimowo, na Twoim urządzeniu, że sprawdzenie się odbyło, nigdy treści faktury.</p>
<p class="support">Free to use and source available. Bezpłatne i z otwartym kodem: <a href="LICENSE" rel="noopener">kod na licencji FSL-1.1-MIT</a>; <a href="https://github.com/sponsors/Duncan-Haywood">GitHub Sponsors</a> jest dobrowolny i nie zmienia działania narzędzia.</p>
</footer>
</main>
</body></html>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL("./bledy-faktury-ksef.html", import.meta.url), renderPage());
  console.log("wrote bledy-faktury-ksef.html");
}
