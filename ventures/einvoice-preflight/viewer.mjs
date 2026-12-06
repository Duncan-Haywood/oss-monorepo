// Readable view of an e-invoice, in German (xrechnung-anzeigen.html) or French
// (visualiser-facture-electronique.html): `renderInvoiceHtml(invoice, { lang: "fr" })`.
//
// Takes the invoice model ubl.mjs / cii.mjs already produce (the same one the
// checker reads) and returns an HTML string. Every value from the file is
// escaped: an invoice is untrusted input. Amounts are formatted from their
// decimal text, never through floating point, so 0.1 + 0.2 stays out of it and
// a unit price with four decimals keeps them.
//
// It shows what the file says. It does not recompute or judge anything; the
// checker (index.html) does that.

import { decodeXmlRefs } from "./xmlvalues.mjs";

// The readers keep text as written in the XML, references included, so
// "Müller &amp; Söhne" is decoded once (one pass: `&amp;lt;` shows as `&lt;`)
// and then escaped for HTML.
const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function esc(value) {
  return decodeXmlRefs(String(value ?? "")).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

// UNTDID 1001, the codes EN 16931 allows most often (BT-3).
export const DOCUMENT_TYPES = {
  "380": "Rechnung",
  "381": "Gutschrift (Rechnungskorrektur mit negativem Betrag)",
  "383": "Belastungsanzeige",
  "384": "Rechnungskorrektur",
  "386": "Vorauszahlungsrechnung",
  "389": "Selbst ausgestellte Rechnung (Gutschriftsverfahren)",
  "326": "Teilrechnung",
  // KoSIT BR-DE-17: 875 Partial construction invoice, 876 Partial final construction invoice.
  "875": "Abschlagsrechnung (Bau)",
  "876": "Teilschlussrechnung (Bau)",
  "877": "Schlussrechnung (Bau)",
};

// UNTDID 4461 (BT-81), the codes German invoices use.
export const PAYMENT_MEANS = {
  "1": "nicht angegeben",
  "10": "Barzahlung",
  "20": "Scheck",
  "30": "Überweisung",
  "31": "Überweisung (Auslandszahlung)",
  "42": "Zahlung auf Bankkonto",
  "48": "Bankkarte",
  "49": "Lastschrift",
  "54": "Kreditkarte",
  "55": "Debitkarte",
  "57": "Dauerauftrag",
  "58": "SEPA-Überweisung",
  "59": "SEPA-Lastschrift",
  "97": "Verrechnung",
  "ZZZ": "vereinbart (andere Zahlungsart)",
};

// UNCL 5305 as EN 16931 uses it (BT-118 / BT-151).
export const TAX_CATEGORIES = {
  S: "Normalsatz oder ermäßigter Satz",
  Z: "Nullsatz",
  E: "steuerbefreit",
  AE: "Steuerschuldnerschaft des Leistungsempfängers (Reverse Charge)",
  K: "innergemeinschaftliche Lieferung",
  G: "Ausfuhr außerhalb der EU",
  O: "nicht steuerbar",
  L: "IGIC (Kanarische Inseln)",
  M: "IPSI (Ceuta und Melilla)",
};

// The same code lists in French, for visualiser-facture-electronique.html.
export const DOCUMENT_TYPES_FR = {
  "380": "Facture",
  "381": "Avoir",
  "383": "Note de débit",
  "384": "Facture rectificative",
  "386": "Facture d'acompte",
  "389": "Autofacture",
  "326": "Facture partielle",
  "875": "Situation de travaux (facture partielle)",
  "876": "Situation de travaux (facture partielle finale)",
  "877": "Facture finale de travaux",
};

export const PAYMENT_MEANS_FR = {
  "1": "non précisé",
  "10": "espèces",
  "20": "chèque",
  "30": "virement",
  "31": "virement (paiement international)",
  "42": "paiement sur compte bancaire",
  "48": "carte bancaire",
  "49": "prélèvement",
  "54": "carte de crédit",
  "55": "carte de débit",
  "57": "ordre permanent",
  "58": "virement SEPA",
  "59": "prélèvement SEPA",
  "97": "compensation",
  "ZZZ": "convenu entre les parties (autre moyen)",
};

export const TAX_CATEGORIES_FR = {
  S: "taux normal ou réduit",
  Z: "taux zéro",
  E: "exonéré",
  AE: "autoliquidation",
  K: "livraison intracommunautaire",
  G: "exportation hors de l'UE",
  O: "hors champ de la TVA",
  L: "IGIC (îles Canaries)",
  M: "IPSI (Ceuta et Melilla)",
};

// France's billing frameworks (cadre de facturation, BT-23; BR-FR-08 lists the codes,
// generate.mjs FR_BILLING_MODES). Named here are the nine the French creator page offers, with its
// wording; any other code is shown as written, to be read in FNFE-MPE's list.
const FR_FRAMEWORK_KIND = { B: "livraison de biens", S: "prestation de services", M: "biens et services" };
const FR_FRAMEWORK_STEP = {
  "1": "",
  "2": "déjà payée",
  "4": "facture définitive après acompte",
};

// Words for each language. German is the default, as the viewer started there.
const WORDS = {
  de: {
    types: DOCUMENT_TYPES, means: PAYMENT_MEANS, categories: TAX_CATEGORIES,
    invoice: "Rechnung", creditNote: "Gutschrift", number: "Nr.", none: "nicht angegeben",
    issueDate: "Rechnungsdatum", dueDate: "Fällig am", period: "Leistungszeitraum",
    buyerRef: "Käuferreferenz (Leitweg-ID)", orderRef: "Bestellnummer", original: "Bezieht sich auf Rechnung",
    despatchRef: "Lieferschein", receivingRef: "Wareneingang", contractRef: "Vertrag", projectRef: "Projekt",
    kind: "Rechnungsart", currency: "Währung", framework: null,
    vatId: "USt-IdNr.", taxNumber: "Steuernummer", legalId: null, endpoint: "Elektronische Adresse",
    contact: "Kontakt", phone: "Telefon", email: "E-Mail",
    seller: "Rechnungssteller (Verkäufer)", buyer: "Rechnungsempfänger (Käufer)",
    payee: "Zahlungsempfänger, abweichend vom Verkäufer",
    charge: "Zuschlag", allowance: "Nachlass", of: "von", per: "je",
    linesCaption: "Positionen", pos: "Pos.", description: "Bezeichnung", quantity: "Menge", unitPrice: "Einzelpreis",
    tax: "USt", net: "Netto", noLines: "Keine Positionen in der Datei.",
    sumNet: "Summe netto", taxRow: "Umsatzsteuer", on: "auf", gross: "Gesamtbetrag brutto", prepaid: "bereits gezahlt",
    rounding: "Rundung", payable: "Zahlbetrag", exemption: "Steuerbefreiungsgrund laut Datei",
    payment: "Zahlung", paymentMeans: "Zahlungsart", remittance: "Verwendungszweck", mandate: "Mandatsreferenz",
    terms: "Zahlungsziel", days: "Tage", termsNote: null, notes: "Bemerkungen", spec: "Spezifikation",
    noInvoice: "Keine Rechnung zum Anzeigen.",
  },
  fr: {
    types: DOCUMENT_TYPES_FR, means: PAYMENT_MEANS_FR, categories: TAX_CATEGORIES_FR,
    invoice: "Facture", creditNote: "Avoir", number: "N°", none: "non renseigné",
    issueDate: "Date de facture", dueDate: "Échéance", period: "Période de prestation",
    buyerRef: "Référence acheteur (BT-10)", orderRef: "Bon de commande", original: "Facture d'origine",
    despatchRef: "Bon de livraison", receivingRef: "Avis de réception", contractRef: "Contrat", projectRef: "Projet",
    kind: "Type de document", currency: "Devise", framework: "Cadre de facturation (BT-23)",
    vatId: "N° de TVA", taxNumber: "Identifiant fiscal", legalId: "Identifiant légal", endpoint: "Adresse électronique",
    contact: "Contact", phone: "Téléphone", email: "E-mail",
    seller: "Vendeur (émetteur)", buyer: "Client (acheteur)",
    payee: "Bénéficiaire du paiement, autre que le vendeur",
    charge: "Frais", allowance: "Remise", of: "de", per: "par",
    linesCaption: "Lignes", pos: "N°", description: "Désignation", quantity: "Quantité", unitPrice: "Prix unitaire",
    tax: "TVA", net: "Montant HT", noLines: "Aucune ligne dans le fichier.",
    sumNet: "Total HT", taxRow: "TVA", on: "sur", gross: "Total TTC", prepaid: "déjà payé",
    rounding: "Arrondi", payable: "Net à payer", exemption: "Motif d'exonération indiqué dans le fichier",
    payment: "Paiement", paymentMeans: "Moyen de paiement", remittance: "Référence du paiement", mandate: "Référence du mandat",
    terms: "Délai de paiement", days: "jours", termsNote: "Conditions de paiement", notes: "Mentions et notes", spec: "Spécification",
    noInvoice: "Aucune facture à afficher.",
  },
};

function words(lang) {
  return Object.hasOwn(WORDS, lang) ? WORDS[lang] : WORDS.de;
}

// French notes in UBL carry their subject code in front: "#PMD#Pénalités ...".
const FR_NOTE_SUBJECTS = {
  PMD: "Pénalités de retard",
  PMT: "Indemnité forfaitaire de recouvrement",
  AAB: "Escompte",
  BAR: "Type de traitement",
};

function frNote(note) {
  const m = /^#([A-Z]{3})#([\s\S]*)$/.exec(String(note));
  if (!m) return esc(note);
  const label = Object.hasOwn(FR_NOTE_SUBJECTS, m[1]) ? FR_NOTE_SUBJECTS[m[1]] : "";
  return `${label ? `<strong>${esc(label)}</strong> ` : ""}<span class="code">(${esc(m[1])})</span> ${esc(m[2])}`;
}

// The billing framework in words: "S1" -> "prestation de services", "B4" -> "livraison de biens,
// facture définitive après acompte"; "" for a code not named here.
export function describeFrameworkFr(code) {
  const text = String(code ?? "").trim().toUpperCase();
  const m = /^([BSM])([124])$/.exec(text);
  if (!m) return "";
  const step = FR_FRAMEWORK_STEP[m[2]];
  return step ? `${FR_FRAMEWORK_KIND[m[1]]}, ${step}` : FR_FRAMEWORK_KIND[m[1]];
}

// SIREN (ICD 0002) and SIRET (0009) by name; other schemes by their code.
function legalIdLabel(legal, w) {
  const scheme = String(legal.scheme ?? "").trim();
  if (scheme === "0002") return "SIREN";
  if (scheme === "0009") return "SIRET";
  return w.legalId;
}

// "1234.5" -> "1.234,50" (at least `minDecimals`, never fewer than the file gave).
// `group` is the thousands separator: "." in German, a narrow no-break space in French.
export function formatDecimal(value, minDecimals = 2, group = ".") {
  if (value === null || value === undefined || value === "") return "";
  let text = String(value).trim();
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return esc(text);
    // Numbers arrive from parseDecimal; toString gives the shortest exact form.
    text = value.toString();
    if (/e/i.test(text)) text = value.toFixed(Math.max(minDecimals, 0));
  }
  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(text);
  if (!match) return esc(text);
  const [, sign, intRaw, fracRaw = ""] = match;
  const intPart = (intRaw.replace(/^0+(?=\d)/, "") || "0").replace(/\B(?=(\d{3})+(?!\d))/g, group);
  let frac = fracRaw;
  while (frac.length < minDecimals) frac += "0";
  const negative = sign === "-" && /[1-9]/.test(intRaw + fracRaw);
  return `${negative ? "−" : ""}${intPart}${frac ? `,${frac}` : ""}`;
}

export function formatMoney(value, currency, group = ".") {
  const number = formatDecimal(value, 2, group);
  if (!number) return "";
  return currency ? `${number} ${esc(currency)}` : number;
}

// "2026-08-24" -> "24.08.2026" (German) or "24/08/2026" (French); anything else is shown as written.
export function formatDate(value, sep = ".") {
  const text = String(value ?? "").trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return match ? `${match[3]}${sep}${match[2]}${sep}${match[1]}` : esc(text);
}

// "DE02120300000000202051" -> "DE02 1203 0000 0000 2020 51"
export function formatIban(value) {
  const compact = String(value ?? "").replace(/\s+/g, "").toUpperCase();
  return esc(compact.replace(/(.{4})(?=.)/g, "$1 "));
}

// Own entries only: a file's code "constructor" or "toString" must not reach Object.prototype.
function ownLabel(table, key) {
  if (Object.hasOwn(table, key.toUpperCase())) return table[key.toUpperCase()];
  if (Object.hasOwn(table, key)) return table[key];
  return "";
}

function codeLabel(table, code) {
  const key = String(code ?? "").trim();
  if (!key) return "";
  const label = ownLabel(table, key);
  return label ? `${esc(label)} <span class="code">(${esc(key)})</span>` : `<span class="code">Code ${esc(key)}</span>`;
}

export function documentTitle(invoice, { lang = "de" } = {}) {
  const w = words(lang);
  const code = String(invoice.document_code ?? "").trim();
  const label = code ? ownLabel(w.types, code) : "";
  if (label) return label.replace(/ \(.*\)$/, "");
  if (invoice.document_type === "credit_note") return w.creditNote;
  return w.invoice;
}

function partyBlock(title, party, w) {
  if (!party || typeof party !== "object") return "";
  const rows = [];
  if (party.name) rows.push(`<strong>${esc(party.name)}</strong>`);
  if (party.street) rows.push(esc(party.street));
  const place = [party.postal_code, party.city].filter(Boolean).map(esc).join(" ");
  if (place || party.country) rows.push([place, party.country ? esc(party.country) : ""].filter(Boolean).join(", "));
  const facts = [];
  if (w.legalId && party.legal_id && typeof party.legal_id === "object" && party.legal_id.id) {
    facts.push([legalIdLabel(party.legal_id, w), esc(party.legal_id.id)]);
  }
  if (party.vat_id) facts.push([w.vatId, esc(party.vat_id)]);
  if (party.tax_number) facts.push([w.taxNumber, esc(party.tax_number)]);
  if (party.endpoint && party.endpoint.id) {
    facts.push([w.endpoint, `${esc(party.endpoint.id)}${party.endpoint.scheme ? ` <span class="code">(${esc(party.endpoint.scheme)})</span>` : ""}`]);
  }
  const contact = party.contact || {};
  if (contact.name) facts.push([w.contact, esc(contact.name)]);
  if (contact.phone) facts.push([w.phone, esc(contact.phone)]);
  if (contact.email) facts.push([w.email, esc(contact.email)]);
  return `<div class="party"><h3>${esc(title)}</h3><p>${rows.join("<br>") || `<em>${esc(w.none)}</em>`}</p>${facts.length ? `<dl>${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>` : ""}</div>`;
}

function taxCell(line, group) {
  const percent = line.tax_percent === "" || line.tax_percent === undefined ? "" : `${formatDecimal(line.tax_percent, 0, group)} %`;
  const category = line.tax_category && line.tax_category !== "S" ? ` <span class="code">${esc(line.tax_category)}</span>` : "";
  return `${percent}${category}`;
}

function adjustmentLabel(row, w, group) {
  const kind = row.kind === "charge" ? w.charge : w.allowance;
  const reason = row.reason ? `: ${esc(row.reason)}` : "";
  const percent = row.percent !== undefined && row.percent !== "" ? ` (${formatDecimal(row.percent, 0, group)} %${row.base !== undefined ? ` ${w.of} ${formatDecimal(row.base, 2, group)}` : ""})` : "";
  return `${kind}${reason}${percent}`;
}

// The whole readable invoice. `source` names where it came from
// ("XRechnung (UBL)", "ZUGFeRD-PDF, eingebettete CII-XML"), shown in the header.
// `lang` is "de" (default) or "fr".
export function renderInvoiceHtml(invoice, { source = "", lang = "de" } = {}) {
  const w = words(lang);
  if (!invoice || typeof invoice !== "object") throw new Error(w.noInvoice);
  const fr = w === WORDS.fr;
  const colon = fr ? "\u00a0:" : ":";
  const group = fr ? " " : ".";
  const dateSep = fr ? "/" : ".";
  const num = (v, d = 2) => formatDecimal(v, d, group);
  const money = (v, c) => formatMoney(v, c, group);
  const date = (v) => formatDate(v, dateSep);
  const cur = invoice.currency || "";
  const parts = [];
  const title = documentTitle(invoice, { lang });
  parts.push(`<header class="inv-head"><div><p class="inv-kind">${esc(title)}</p><h2>${w.number} ${esc(invoice.invoice_number || "—")}</h2>${source ? `<p class="fine">${esc(source)}</p>` : ""}</div>`);
  const meta = [[w.issueDate, date(invoice.issue_date)]];
  if (invoice.due_date) meta.push([w.dueDate, date(invoice.due_date)]);
  if (invoice.period && (invoice.period.start || invoice.period.end)) {
    meta.push([w.period, `${date(invoice.period.start || "")} – ${date(invoice.period.end || "")}`]);
  }
  if (invoice.buyer_reference) meta.push([w.buyerRef, esc(invoice.buyer_reference)]);
  if (invoice.order_reference) meta.push([w.orderRef, esc(invoice.order_reference)]);
  // BT-16, BT-15, BT-12, BT-11 (2026-12-06): the buyer matches the invoice to them as to the order.
  for (const [field, label] of [["despatch_reference", w.despatchRef], ["receiving_reference", w.receivingRef], ["contract_reference", w.contractRef], ["project_reference", w.projectRef]]) {
    if (invoice[field] && label) meta.push([label, esc(invoice[field])]);
  }
  if (invoice.original_invoice) meta.push([w.original, esc(invoice.original_invoice)]);
  if (invoice.document_code) meta.push([w.kind, codeLabel(w.types, invoice.document_code)]);
  if (w.framework && invoice.profile_id) {
    const words_ = describeFrameworkFr(invoice.profile_id);
    meta.push([w.framework, words_ ? `${esc(words_)} <span class="code">(${esc(invoice.profile_id)})</span>` : `<span class="code">${esc(invoice.profile_id)}</span>`]);
  }
  if (cur) meta.push([w.currency, esc(cur)]);
  parts.push(`<dl class="inv-meta">${meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl></header>`);

  parts.push(`<div class="parties">${partyBlock(w.seller, invoice.supplier, w)}${partyBlock(w.buyer, invoice.customer, w)}</div>`);
  if (invoice.payee_party && invoice.payee_party.name) parts.push(`<p class="fine">${esc(w.payee)}${colon} ${esc(invoice.payee_party.name)}</p>`);

  const lines = Array.isArray(invoice.lines) ? invoice.lines : [];
  const lineRows = lines.map((line, i) => {
    const adj = Array.isArray(line.adjustments) && line.adjustments.length
      ? `<div class="fine">${line.adjustments.map((a) => `${a.kind === "charge" ? w.charge : w.allowance} ${money(a.amount, cur)}`).join("; ")}</div>` : "";
    const reason = line.tax_reason ? `<div class="fine">${esc(line.tax_reason)}</div>` : "";
    const base = line.price_base_quantity !== undefined && String(line.price_base_quantity) !== "1" ? ` <span class="fine">${w.per} ${num(line.price_base_quantity, 0)}</span>` : "";
    return `<tr><td>${i + 1}</td><td>${esc(line.description || "")}${adj}${reason}</td><td class="num">${num(line.quantity, 0)}</td><td class="num">${num(line.unit_price)}${base}</td><td class="num">${taxCell(line, group)}</td><td class="num">${num(line.net)}</td></tr>`;
  }).join("");
  parts.push(`<div class="table-wrap"><table class="lines"><caption>${w.linesCaption} (${lines.length})</caption><thead><tr><th scope="col">${w.pos}</th><th scope="col">${w.description}</th><th scope="col" class="num">${w.quantity}</th><th scope="col" class="num">${w.unitPrice}</th><th scope="col" class="num">${w.tax}</th><th scope="col" class="num">${w.net}${cur ? ` (${esc(cur)})` : ""}</th></tr></thead><tbody>${lineRows || `<tr><td colspan="6"><em>${w.noLines}</em></td></tr>`}</tbody></table></div>`);

  const totals = invoice.totals || {};
  const sums = [];
  for (const row of Array.isArray(invoice.adjustments) ? invoice.adjustments : []) {
    sums.push([adjustmentLabel(row, w, group), money(row.kind === "charge" ? row.amount : `-${String(row.amount ?? "").replace(/^-/, "")}`, cur)]);
  }
  if (totals.net !== undefined && totals.net !== "") sums.push([w.sumNet, money(totals.net, cur)]);
  for (const row of Array.isArray(invoice.tax_breakdown) ? invoice.tax_breakdown : []) {
    const rate = row.tax_percent !== undefined && row.tax_percent !== "" ? `${num(row.tax_percent, 0)} %` : "";
    const cat = row.tax_category && row.tax_category !== "S" ? ` ${codeLabel(w.categories, row.tax_category)}` : "";
    const base = row.taxable !== undefined ? ` ${w.on} ${money(row.taxable, cur)}` : "";
    sums.push([`${w.taxRow} ${rate}${cat}${base}`, money(row.tax ?? "", cur)]);
  }
  if (!(invoice.tax_breakdown || []).length && totals.tax !== undefined && totals.tax !== "") sums.push([w.taxRow, money(totals.tax, cur)]);
  if (totals.gross !== undefined && totals.gross !== "") sums.push([w.gross, money(totals.gross, cur)]);
  if (totals.prepaid !== undefined && totals.prepaid !== "" && Number(totals.prepaid) !== 0) sums.push([w.prepaid, money(`-${String(totals.prepaid).replace(/^-/, "")}`, cur)]);
  if (totals.rounding !== undefined && totals.rounding !== "" && Number(totals.rounding) !== 0) sums.push([w.rounding, money(totals.rounding, cur)]);
  const payable = totals.payable !== undefined && totals.payable !== "" ? totals.payable : totals.due;
  const sumRows = sums.map(([k, v]) => `<tr><th scope="row">${k}</th><td class="num">${v}</td></tr>`).join("");
  const payableRow = payable !== undefined && payable !== "" ? `<tr class="payable"><th scope="row">${w.payable}</th><td class="num">${money(payable, cur)}</td></tr>` : "";
  parts.push(`<table class="sums">${sumRows}${payableRow}</table>`);
  if (invoice.tax_exemption_reason) parts.push(`<p class="fine">${esc(w.exemption)}${colon} ${esc(invoice.tax_exemption_reason)}</p>`);

  const pay = invoice.payment || {};
  const payFacts = [];
  if (pay.means) payFacts.push([w.paymentMeans, codeLabel(w.means, pay.means)]);
  if (pay.iban) payFacts.push(["IBAN", formatIban(pay.iban)]);
  if (pay.bic) payFacts.push(["BIC", esc(pay.bic)]);
  if (pay.remittance) payFacts.push([w.remittance, esc(pay.remittance)]);
  if (pay.mandate) payFacts.push([w.mandate, esc(pay.mandate)]);
  if (pay.terms_days) payFacts.push([w.terms, `${esc(pay.terms_days)} ${w.days}`]);
  if (w.termsNote && pay.terms_note) payFacts.push([w.termsNote, esc(pay.terms_note)]);
  if (payFacts.length) parts.push(`<div class="pay"><h3>${w.payment}</h3><dl>${payFacts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl></div>`);

  const notes = Array.isArray(invoice.notes) ? invoice.notes.filter(Boolean) : [];
  if (notes.length) parts.push(`<div class="notes"><h3>${w.notes}</h3>${notes.map((n) => `<p>${fr ? frNote(n) : esc(n)}</p>`).join("")}</div>`);

  const spec = invoice.specification_id ? String(invoice.specification_id) : "";
  if (spec) parts.push(`<p class="fine">${w.spec}${colon} <span class="code">${esc(spec)}</span>${/xrechnung/i.test(spec) ? " (XRechnung)" : ""}</p>`);
  return parts.join("\n");
}

// Which standard a file follows, in words, from its specification id (BT-24).
export function describeSpecification(spec) {
  const text = String(spec || "");
  if (/xrechnung/i.test(text)) {
    const version = /xrechnung_(\d+\.\d+)/i.exec(text);
    return `XRechnung${version ? ` ${version[1]}` : ""}`;
  }
  if (/factur-x\.eu:1p0:extended|zugferd.*extended/i.test(text)) return "ZUGFeRD / Factur-X EXTENDED";
  if (/basicwl/i.test(text)) return "ZUGFeRD / Factur-X BASIC WL";
  if (/factur-x\.eu:1p0:minimum/i.test(text)) return "ZUGFeRD / Factur-X MINIMUM";
  if (/peppol/i.test(text)) return "Peppol BIS Billing 3.0";
  if (/en16931/i.test(text)) return "EN 16931";
  return "";
}
