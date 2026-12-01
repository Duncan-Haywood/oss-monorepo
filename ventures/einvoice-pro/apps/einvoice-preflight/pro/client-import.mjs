// @ts-check
// Import a firm's client list from a CSV file, so an accountant with forty clients does not type
// forty forms. Reads what an accounting program or a spreadsheet exports: a header row naming the
// columns in English, German, French, Dutch or Polish (DATEV's "Mandantennummer" and "Mandant"
// included), separated by commas, semicolons or tabs, with or without a byte order mark. The
// workspace's own dashboard CSV reads back too (its client, country, VAT ID and reference columns).
// Pure: no store, no network. `pro/server.mjs` (`POST /v1/clients/import`) applies the plan.
// Proprietary (see ../LICENSE, part 2).

/** @typedef {"name" | "country" | "vatId" | "reference" | "size"} Field */
/** @typedef {{ line: number, name: string, country: string, vatId: string, reference: string, size: string }} ImportRow */
/** @typedef {{ line: number, code: string, message: string }} ImportError */

/** Most rows one import takes (the largest plan holds 100 clients; this leaves room for updates). */
export const MAX_ROWS = 1000;
/** Most bytes of CSV text one import takes. */
export const MAX_CSV_BYTES = 512 * 1024;

/**
 * Header names, folded (lowercase, accents and punctuation removed), per field. Exact matches
 * only: a column called "Kundenname des Ansprechpartners" is not a client name.
 * @type {Record<Field, string[]>}
 */
const HEADERS = {
  name: [
    "name", "client", "clientname", "company", "companyname", "customer", "customername", "businessname",
    "mandant", "mandantenname", "mandantname", "firma", "firmenname", "unternehmen", "name1", "kunde", "kundenname",
    "nom", "nomduclient", "raisonsociale", "societe", "entreprise", "denomination",
    "klant", "klantnaam", "bedrijf", "bedrijfsnaam", "naam",
    "klient", "nazwa", "nazwaklienta", "nazwafirmy", "firmaklienta",
  ],
  country: ["country", "countrycode", "land", "landeskennzeichen", "laenderkennzeichen", "landercode", "pays", "codepays", "landcode", "kraj", "kodkraju"],
  vatId: [
    "vatid", "vat", "vatnumber", "vatno", "vatregistrationnumber", "taxid",
    "ustidnr", "ustid", "ustidnummer", "umsatzsteueridentifikationsnummer", "umsatzsteuerid",
    "ntva", "numerotva", "tva", "tvaintracommunautaire", "numerodetvaintracommunautaire", "notva",
    "btwnummer", "btwnr", "btw", "btwidentificatienummer", "ondernemingsnummer",
    "nip", "nipnrvat", "nrvat", "numervat", "nipnumervat",
  ],
  reference: [
    "reference", "ref", "yourreference", "clientnumber", "clientno", "customernumber", "customerno", "accountnumber", "id",
    "referenz", "mandantennummer", "mandantennr", "mandantnr", "kundennummer", "kundennr", "beraternummer",
    "numeroclient", "codeclient", "nclient",
    "referentie", "klantnummer", "klantnr", "dossiernummer",
    "numerreferencyjny", "numerklienta", "nrklienta", "identyfikator",
  ],
  size: ["size", "sizeclass", "companysize", "grosse", "groesse", "unternehmensgrosse", "unternehmensgroesse", "grossenklasse", "groessenklasse", "taille", "tailleentreprise", "categorie", "grootte", "omvang", "wielkosc", "wielkoscfirmy"],
};

/** Values read as a size class (folded). Anything else in a size column is reported, not guessed. */
const SIZE_WORDS = {
  large: ["large", "big", "l", "gross", "grosses", "grossunternehmen", "grande", "grandeentreprise", "ge", "eti", "groot", "grote", "duza", "duzy", "duze"],
  small: ["small", "s", "klein", "kleines", "kleinunternehmen", "kmu", "petite", "petiteentreprise", "pme", "kleinbedrijf", "mkb", "mala", "maly", "male"],
  // Poland's smallest KSeF wave (pro/mandate.mjs); elsewhere "micro" reads as "small".
  micro: ["micro", "microentreprise", "tpe", "kleinst", "kleinstunternehmen", "microonderneming", "mikro", "mikroprzedsiebiorstwo", "mikrofirma"],
};

/**
 * VAT id prefixes that are not the ISO country code (Greece writes EL; Northern Ireland XI is a
 * UK VAT number under the EU scheme, so the client's country is GB).
 */
const VAT_PREFIX_COUNTRY = { EL: "GR", XI: "GB" };
/** The countries whose VAT numbers start with their code (EU, plus GB, CH, NO). */
const VAT_PREFIXES = new Set(["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "EL", "ES", "FI", "FR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK", "GB", "XI", "CH", "NO"]);

/** Country names an export may write instead of a code (folded). */
const COUNTRY_NAMES = {
  DE: ["germany", "deutschland", "allemagne", "duitsland", "niemcy"],
  FR: ["france", "frankreich", "frankrijk", "francja"],
  BE: ["belgium", "belgien", "belgique", "belgie", "belgia"],
  NL: ["netherlands", "niederlande", "paysbas", "nederland", "holandia", "holland"],
  AT: ["austria", "oesterreich", "osterreich", "autriche", "oostenrijk"],
  CH: ["switzerland", "schweiz", "suisse", "zwitserland", "szwajcaria"],
  LU: ["luxembourg", "luxemburg", "luksemburg"],
  PL: ["poland", "polen", "pologne", "polska"],
  ES: ["spain", "spanien", "espagne", "spanje", "hiszpania", "espana"],
  IT: ["italy", "italien", "italie", "wlochy", "italia"],
  GB: ["unitedkingdom", "uk", "greatbritain", "grossbritannien", "royaumeuni", "verenigdkoninkrijk", "wielkabrytania"],
};

/** @param {string} s */
const fold = (s) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[łŁ]/g, "l")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/**
 * Split CSV text into rows of cells (RFC 4180 quoting, CRLF or LF, a quoted cell may span lines).
 * Each row keeps the line it started on.
 * @param {string} text @param {string} sep @returns {{ line: number, cells: string[] }[]}
 */
function splitCsv(text, sep) {
  /** @type {{ line: number, cells: string[] }[]} */
  const rows = [];
  let cells = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else {
        if (ch === "\n") line++;
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (ch === sep) {
      cells.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      cells.push(cell);
      rows.push({ line: start, cells });
      cells = [];
      cell = "";
      line++;
      start = line;
    } else cell += ch;
  }
  if (cell !== "" || cells.length) {
    cells.push(cell);
    rows.push({ line: start, cells });
  }
  return rows.filter((r) => r.cells.some((c) => c.trim() !== ""));
}

/** The separator the header line uses most: semicolon (German and French Excel), tab, or comma. @param {string} text */
function guessSeparator(text) {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const counts = [";", "\t", ","].map((s) => [s, first.split(s).length - 1]);
  counts.sort((a, b) => Number(b[1]) - Number(a[1]));
  return Number(counts[0][1]) > 0 ? String(counts[0][0]) : ",";
}

/** @param {string} h @returns {Field | null} */
function fieldOf(h) {
  const f = fold(h);
  if (!f) return null;
  for (const [field, names] of Object.entries(HEADERS)) if (names.includes(f)) return /** @type {Field} */ (field);
  return null;
}

/** A country code from a cell: an ISO alpha-2 code or a country name; "" if neither. @param {string} v */
export function countryOf(v) {
  const s = v.trim();
  if (/^[A-Za-z]{2}$/.test(s)) {
    const up = s.toUpperCase();
    return VAT_PREFIX_COUNTRY[/** @type {keyof typeof VAT_PREFIX_COUNTRY} */ (up)] ?? up;
  }
  const f = fold(s);
  for (const [code, names] of Object.entries(COUNTRY_NAMES)) if (names.includes(f)) return code;
  return "";
}

/** The country a European VAT id names by its prefix ("DE123456789" -> "DE", "EL..." -> "GR"); "" if none. @param {string} vat */
export function countryFromVat(vat) {
  const p = vat.replace(/[\s.-]/g, "").slice(0, 2).toUpperCase();
  if (!VAT_PREFIXES.has(p)) return "";
  return VAT_PREFIX_COUNTRY[/** @type {keyof typeof VAT_PREFIX_COUNTRY} */ (p)] ?? p;
}

/** "large", "small", "micro", "" (empty cell) or null (a value we will not guess at). @param {string} v */
export function sizeWord(v) {
  const f = fold(v);
  if (!f) return "";
  if (SIZE_WORDS.large.includes(f)) return "large";
  if (SIZE_WORDS.small.includes(f)) return "small";
  if (SIZE_WORDS.micro.includes(f)) return "micro";
  return null;
}

/**
 * Parse a client list. Rows with no name are reported, never invented; a row whose country cell is
 * empty takes the country from its VAT id's prefix. Values are trimmed and cut to the lengths the
 * client form accepts (name 200, VAT id 30, reference 100).
 * @param {string} text
 * @returns {{ rows: ImportRow[], errors: ImportError[], columns: Partial<Record<Field, string>>, separator: string }}
 */
export function parseClientCsv(text) {
  /** @type {ImportError[]} */
  const errors = [];
  const src = String(text ?? "").replace(/^\uFEFF/, "");
  if (new TextEncoder().encode(src).length > MAX_CSV_BYTES) {
    return { rows: [], errors: [{ line: 0, code: "too_large", message: `The file is larger than ${MAX_CSV_BYTES / 1024} KiB.` }], columns: {}, separator: "," };
  }
  const separator = guessSeparator(src);
  const all = splitCsv(src, separator);
  if (!all.length) return { rows: [], errors: [{ line: 0, code: "empty", message: "The file has no rows." }], columns: {}, separator };
  const [head, ...body] = all;
  /** @type {Partial<Record<Field, number>>} */
  const at = {};
  /** @type {Partial<Record<Field, string>>} */
  const columns = {};
  head.cells.forEach((h, i) => {
    const f = fieldOf(h);
    if (f && at[f] === undefined) {
      at[f] = i;
      columns[f] = h.trim();
    }
  });
  if (at.name === undefined) {
    return {
      rows: [],
      errors: [{ line: head.line, code: "no_name_column", message: 'No column for the client name: the first row must name it (for example "Name", "Mandant", "Nom", "Naam" or "Nazwa").' }],
      columns,
      separator,
    };
  }
  if (body.length > MAX_ROWS) {
    return { rows: [], errors: [{ line: 0, code: "too_many_rows", message: `At most ${MAX_ROWS} clients per import.` }], columns, separator };
  }
  /** @type {ImportRow[]} */
  const rows = [];
  for (const r of body) {
    /** @param {Field} f */
    const cell = (f) => (at[f] === undefined ? "" : String(r.cells[/** @type {number} */ (at[f])] ?? "").trim());
    const name = cell("name").slice(0, 200);
    if (!name) {
      errors.push({ line: r.line, code: "no_name", message: "No client name in this row." });
      continue;
    }
    const vatId = cell("vatId").replace(/\s+/g, "").slice(0, 30);
    const rawCountry = cell("country");
    let country = rawCountry ? countryOf(rawCountry) : countryFromVat(vatId);
    if (rawCountry && !country) {
      errors.push({ line: r.line, code: "country", message: `"${rawCountry.slice(0, 40)}" is not a two-letter country code; the client is imported without a country.` });
      country = countryFromVat(vatId);
    }
    const rawSize = cell("size");
    let size = sizeWord(rawSize);
    if (size === null) {
      errors.push({ line: r.line, code: "size", message: `"${rawSize.slice(0, 40)}" is not a size class (large, small or micro); the client is imported without one.` });
      size = "";
    }
    rows.push({ line: r.line, name, country, vatId, reference: cell("reference").slice(0, 100), size });
  }
  return { rows, errors, columns, separator };
}

/**
 * Match parsed rows to the account's clients: by reference when both have one, otherwise by name
 * (case and accents ignored), unless both carry different references. A row matching a row above
 * it is a duplicate and skipped.
 * @param {ImportRow[]} rows
 * @param {{ id: string, name: string, reference?: string }[]} existing
 * @returns {{ row: ImportRow, match: string | null, duplicate: boolean }[]}
 */
export function matchClients(rows, existing) {
  const byRef = new Map();
  /** @type {Map<string, { id: string, reference: string }>} */
  const byName = new Map();
  for (const c of existing) {
    if (c.reference) byRef.set(fold(c.reference), c.id);
    if (!byName.has(fold(c.name))) byName.set(fold(c.name), { id: c.id, reference: fold(c.reference ?? "") });
  }
  const seen = new Set();
  return rows.map((row) => {
    const key = row.reference ? `r:${fold(row.reference)}` : `n:${fold(row.name)}`;
    const duplicate = seen.has(key);
    seen.add(key);
    // Two clients may share a name (two "Müller GmbH"): when both carry a reference and the
    // references differ, they are different clients.
    const ref = fold(row.reference);
    const named = byName.get(fold(row.name));
    const match = (ref && byRef.get(ref)) || (named && (!ref || !named.reference || named.reference === ref) ? named.id : null) || null;
    return { row, match, duplicate };
  });
}
