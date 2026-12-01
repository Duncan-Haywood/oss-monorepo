// @ts-check
// The client's upload page (/app/upload#t=<link secret>): a firm's client drops its invoices here,
// without an account; each file is checked and lands in that client's history in the firm's
// workspace. Proprietary (see ../../LICENSE, part 2). No dependencies; DOM built with textContent
// only, so nothing a server or a file name returns is ever parsed as HTML.

/** Files per request: the API takes up to 20; smaller steps keep each request short on slow links. */
export const STEP = 5;

/** @type {Record<string, Record<string, string>>} */
export const STRINGS = {
  en: {
    title: "Send invoices to your accountant",
    forFirm: "For {firm}, client file: {client}",
    intro: "Drop your e-invoices (XRechnung, ZUGFeRD / Factur-X, UBL or CII XML, or PDF) here. Each one is checked against the e-invoicing rules and sent to your accountant's workspace.",
    drop: "Drop invoice files here, or choose them",
    choose: "Choose files",
    sending: "Sending {done} of {total}…",
    done: "Sent: {n} file(s). {passed} passed the checks.",
    pass: "passed",
    fail: "needs attention",
    blocking: "{n} error(s)",
    tooBig: "{file} is larger than {mb} MB and was not sent.",
    invalid: "This upload link is not valid any more. Ask your accountant for a new one.",
    missing: "This page needs the full link your accountant sent, including the part after #.",
    failed: "Sending failed: {message}",
    expires: "This link works until {date}.",
    privacy: "Your files are checked and not stored: your accountant sees each file's name, result and rule codes. Results come only from the listed checks and are not tax or legal advice.",
    note: "A file that needs attention is still sent; your accountant will look at it.",
  },
  de: {
    title: "Rechnungen an Ihre Kanzlei senden",
    forFirm: "Für {firm}, Mandant: {client}",
    intro: "Legen Sie Ihre E-Rechnungen (XRechnung, ZUGFeRD / Factur-X, UBL- oder CII-XML oder PDF) hier ab. Jede wird gegen die E-Rechnungsregeln geprüft und an den Arbeitsbereich Ihrer Kanzlei gesendet.",
    drop: "Rechnungsdateien hier ablegen oder auswählen",
    choose: "Dateien auswählen",
    sending: "Sende {done} von {total} …",
    done: "Gesendet: {n} Datei(en). {passed} ohne Beanstandung.",
    pass: "in Ordnung",
    fail: "prüfen",
    blocking: "{n} Fehler",
    tooBig: "{file} ist größer als {mb} MB und wurde nicht gesendet.",
    invalid: "Dieser Upload-Link gilt nicht mehr. Bitten Sie Ihre Kanzlei um einen neuen.",
    missing: "Diese Seite braucht den vollständigen Link Ihrer Kanzlei, einschließlich des Teils nach #.",
    failed: "Senden fehlgeschlagen: {message}",
    expires: "Dieser Link gilt bis {date}.",
    privacy: "Ihre Dateien werden geprüft und nicht gespeichert: Ihre Kanzlei sieht Dateiname, Ergebnis und Regelcodes. Die Ergebnisse stammen nur aus den aufgeführten Prüfungen und sind keine Steuer- oder Rechtsberatung.",
    note: "Auch eine beanstandete Datei wird gesendet; Ihre Kanzlei sieht sie sich an.",
  },
  fr: {
    title: "Envoyer vos factures à votre cabinet",
    forFirm: "Pour {firm}, dossier client : {client}",
    intro: "Déposez ici vos factures électroniques (Factur-X, UBL ou CII XML, XRechnung ou PDF). Chacune est contrôlée selon les règles de la facturation électronique et envoyée à l'espace de votre cabinet.",
    drop: "Déposez les fichiers ici ou choisissez-les",
    choose: "Choisir des fichiers",
    sending: "Envoi de {done} sur {total}…",
    done: "Envoyé : {n} fichier(s). {passed} sans anomalie.",
    pass: "conforme",
    fail: "à vérifier",
    blocking: "{n} erreur(s)",
    tooBig: "{file} dépasse {mb} Mo et n'a pas été envoyé.",
    invalid: "Ce lien de dépôt n'est plus valable. Demandez-en un nouveau à votre cabinet.",
    missing: "Cette page a besoin du lien complet envoyé par votre cabinet, y compris la partie après #.",
    failed: "Échec de l'envoi : {message}",
    expires: "Ce lien est valable jusqu'au {date}.",
    privacy: "Vos fichiers sont contrôlés et non conservés : votre cabinet voit le nom, le résultat et les codes de règle de chaque fichier. Les résultats proviennent uniquement des contrôles listés et ne constituent pas un conseil fiscal ou juridique.",
    note: "Un fichier à vérifier est tout de même envoyé ; votre cabinet l'examinera.",
  },
  nl: {
    title: "Facturen naar uw boekhouder sturen",
    forFirm: "Voor {firm}, klantdossier: {client}",
    intro: "Zet uw e-facturen (UBL of CII XML, Peppol BIS, Factur-X of PDF) hier neer. Elke factuur wordt getoetst aan de e-factureringsregels en naar de werkomgeving van uw boekhouder gestuurd.",
    drop: "Zet factuurbestanden hier neer of kies ze",
    choose: "Bestanden kiezen",
    sending: "Bezig met {done} van {total}…",
    done: "Verstuurd: {n} bestand(en). {passed} zonder opmerkingen.",
    pass: "in orde",
    fail: "nakijken",
    blocking: "{n} fout(en)",
    tooBig: "{file} is groter dan {mb} MB en is niet verstuurd.",
    invalid: "Deze uploadlink is niet meer geldig. Vraag uw boekhouder om een nieuwe.",
    missing: "Deze pagina heeft de volledige link van uw boekhouder nodig, ook het deel na #.",
    failed: "Versturen mislukt: {message}",
    expires: "Deze link is geldig tot {date}.",
    privacy: "Uw bestanden worden gecontroleerd en niet bewaard: uw boekhouder ziet per bestand de naam, het resultaat en de regelcodes. De resultaten komen alleen uit de vermelde controles en zijn geen fiscaal of juridisch advies.",
    note: "Een bestand met opmerkingen wordt toch verstuurd; uw boekhouder bekijkt het.",
  },
};

/** The page's language: `?lang=` first, then the browser's, else English. @param {string} search @param {readonly string[]} browser */
export function pickLang(search, browser) {
  const asked = new URLSearchParams(search).get("lang") ?? "";
  if (STRINGS[asked]) return asked;
  for (const l of browser) {
    const base = String(l).slice(0, 2).toLowerCase();
    if (STRINGS[base]) return base;
  }
  return "en";
}

/** The link secret from the fragment (`#t=...`), or null. @param {string} hash */
export function tokenFromHash(hash) {
  const t = new URLSearchParams(hash.replace(/^#/, "")).get("t") ?? "";
  return /^[\w-]{40,64}$/.test(t) ? t : null;
}

/** @param {string} lang @param {string} key @param {Record<string, string | number>} [vars] */
export function tr(lang, key, vars = {}) {
  const s = STRINGS[lang]?.[key] ?? STRINGS.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

/** @template T @param {T[]} items @param {number} size @returns {T[][]} */
export function chunks(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** @param {ArrayBuffer} buf */
function base64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** @param {string} path @param {unknown} body */
async function post(path, body) {
  const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error?.message ?? `HTTP ${res.status}`), { code: data?.error?.code ?? "" });
  return data;
}

/** @param {string} tag @param {Record<string, string>} [attrs] @param {...(Node | string)} kids */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const kid of kids) el.append(kid);
  return el;
}

async function main() {
  const root = /** @type {HTMLElement} */ (document.getElementById("upload"));
  const lang = pickLang(location.search, navigator.languages ?? [navigator.language ?? "en"]);
  document.documentElement.lang = lang;
  document.title = tr(lang, "title");
  const t = (/** @type {string} */ k, /** @type {Record<string, string | number>} */ v = {}) => tr(lang, k, v);
  root.replaceChildren(h("h1", {}, t("title")));
  const token = tokenFromHash(location.hash);
  if (!token) {
    root.append(h("p", { class: "error" }, t("missing")));
    return;
  }
  let info;
  try {
    info = await post("/v1/upload/info", { token });
  } catch (e) {
    const err = /** @type {any} */ (e);
    root.append(h("p", { class: "error" }, err.code === "link_invalid" ? t("invalid") : t("failed", { message: err.message })));
    return;
  }
  const expires = new Date(info.expiresAt).toLocaleDateString(lang);
  const input = /** @type {HTMLInputElement} */ (h("input", { type: "file", multiple: "", class: "visually-hidden", id: "files", accept: ".xml,.pdf,application/xml,text/xml,application/pdf" }));
  const drop = h("label", { class: "drop", for: "files" }, h("span", {}, t("drop")), h("span", { class: "button" }, t("choose")));
  const status = h("p", { role: "status", "aria-live": "polite" });
  const list = h("ul", { class: "findings" });
  root.append(
    h("p", { class: "tagline" }, t("forFirm", { firm: info.firm, client: info.client })),
    h("section", { class: "card" }, h("p", {}, t("intro")), input, drop, status, list, h("p", { class: "small" }, t("note"))),
    h("p", { class: "small" }, t("expires", { date: expires })),
    h("footer", {}, h("p", { class: "small" }, t("privacy"))),
  );

  /** @param {File[]} files */
  async function send(files) {
    const mb = Math.round(info.maxFileBytes / 1_048_576);
    const ok = [];
    for (const f of files) {
      if (f.size > info.maxFileBytes) list.append(h("li", { class: "finding blocking" }, t("tooBig", { file: f.name, mb })));
      else ok.push(f);
    }
    let done = 0;
    let passed = 0;
    for (const group of chunks(ok, Math.min(STEP, info.maxFiles))) {
      status.textContent = t("sending", { done, total: ok.length });
      const documents = await Promise.all(group.map(async (f) => ({ name: f.name, content: base64(await f.arrayBuffer()), encoding: "base64" })));
      try {
        const out = await post(`/v1/upload?lang=${lang}`, { token, documents });
        for (const r of out.files) {
          const good = r.status === "pass";
          if (good) passed++;
          const detail = good ? "" : ` · ${t("blocking", { n: r.blocking })}${r.rules.length ? ` · ${r.rules.join(", ")}` : ""}`;
          list.append(h("li", { class: good ? "finding" : "finding blocking" }, h("span", { class: `badge ${good ? "ok" : "bad"}` }, good ? t("pass") : t("fail")), ` ${r.file}${detail}`));
        }
        done += group.length;
      } catch (e) {
        const err = /** @type {any} */ (e);
        status.textContent = err.code === "link_invalid" ? t("invalid") : t("failed", { message: err.message });
        return;
      }
    }
    status.textContent = t("done", { n: done, passed });
  }

  input.addEventListener("change", () => {
    if (input.files?.length) send([...input.files]).finally(() => (input.value = ""));
  });
  drop.addEventListener("dragover", (e) => {
    e.preventDefault();
    drop.classList.add("over");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    const files = [...(e.dataTransfer?.files ?? [])];
    if (files.length) send(files);
  });
}

if (typeof document !== "undefined") main();
