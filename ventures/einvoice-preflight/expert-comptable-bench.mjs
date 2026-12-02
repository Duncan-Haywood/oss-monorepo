// Facture électronique, pour les experts-comptables: the mistakes measured on the five French pages,
// gathered in one table and sorted by who sees them. Each row is a case another bench already runs
// (mentions-2026, micro-entrepreneur, avoir, facture-btp, facture-acompte); this file picks the
// cases whose own page calls the invoice wrong, and classes each one:
//
//   officielle   the official EN 16931 Schematron or FNFE-MPE's BR-FR rules report a blocking error
//   integree     only this tool's built-in rules (profile "france") report a blocking error
//   avertissement  only a warning, from either set; the file passes
//   aucune       nothing at all: the file passes every rule, and only a person reading it can see it
//
// It measures what facture-electronique-expert-comptable.html says.
//
//   npm i --no-save slimdom fontoxpath   # the official rules; without them `official` is null
//   node expert-comptable-bench.mjs      # prints the table and the counts quoted on the page
//
// An observation about generated files, not a legal validity claim: a plateforme agréée decides
// what it rejects. Which cases are mistakes is each source page's reading, quoted there.
import { pathToFileURL } from "node:url";
import * as mentions from "./mentions-2026-bench.mjs";
import * as micro from "./micro-entrepreneur-bench.mjs";
import * as avoir from "./avoir-bench.mjs";
import * as btp from "./facture-btp-bench.mjs";
import * as acompte from "./facture-acompte-bench.mjs";

/** The five source pages: their file, the name the table prints, and the mistakes picked from them. */
export const SOURCES = [
  {
    key: "mentions", page: "nouvelles-mentions-obligatoires-facture-2026.html", name: "Nouvelles mentions 2026",
    rows: () => mentions.caseTable(),
    picks: [
      "SIREN du client absent (BT-47)",
      "SIREN du client absent, note BAR « B2B » présente",
      "SIRET du client (14 chiffres) au lieu du SIREN",
      "cadre de facturation absent (BT-23)",
      "B1 (biens seuls) au lieu de M1 pour fourniture et pose",
      "option pour les débits non codée (BT-8 absent)",
      "BT-8 à 72 (encaissements) alors que l'entreprise a opté",
      "BT-8 à 4 (code hors liste)",
      "adresse de livraison absente (BT-75 à BT-80)",
      "pays de livraison seul (BT-80, sans rue ni ville)",
      "adresse de livraison sans pays",
    ],
  },
  {
    key: "micro", page: "facture-electronique-micro-entrepreneur.html", name: "Micro-entrepreneur",
    rows: () => micro.caseTable(),
    picks: [
      "sans numéro de TVA intracommunautaire",
      "sans SIREN du vendeur (BT-30)",
      "SIRET (14 chiffres) au lieu du SIREN",
      "mention « TVA non applicable » absente (catégorie E sans motif ni code)",
      "TVA à 0 % en catégorie S au lieu de E",
      "pénalités de retard non codées (PMD)",
      "indemnité de 40 euros absente (PMT)",
      "mode de facturation absent (BT-23)",
      "adresse électronique du client absente (BT-49)",
    ],
  },
  {
    key: "avoir", page: "avoir-facture-electronique.html", name: "Avoirs",
    rows: () => avoir.caseTable(),
    picks: [
      "Avoir (381) sans référence à la facture d'origine (BT-25 absent)",
      "Avoir (381) avec le numéro mais sans la date de la facture d'origine (BT-26 absente)",
      "Avoir (381) aux montants négatifs (double négatif)",
      "Annulation par une facture (380) aux montants négatifs, sans référence",
      "Facture rectificative (384) sans référence",
      "Fichier CreditNote en UBL avec le code 380",
      "Fichier Invoice en UBL avec le code 381",
    ],
  },
  {
    key: "btp", page: "facture-electronique-btp.html", name: "BTP",
    rows: () => btp.caseTable(),
    picks: [
      "AE sans aucune mention (ni texte ni code)",
      "entreprise principale sans n° de TVA ni SIREN",
      "TVA à 20 % facturée quand même (catégorie S)",
      "AE avec 20 % au lieu de 0 %",
      "exonérée (E) au lieu de AE, mention « Autoliquidation »",
      "heures écrites « h » au lieu de HUR",
      "mètres linéaires écrits « ml » au lieu de MTR",
      "fournitures écrites « forfait » au lieu de LS",
      "retenue de garantie de 5 % saisie comme remise sur la facture",
    ],
  },
  {
    key: "acompte", page: "facture-acompte-electronique.html", name: "Acompte et solde",
    rows: async () => [...(await acompte.codeTable()), ...(await acompte.finalTable())],
    picks: [
      "326, France, UBL",
      "875, France, UBL",
      "Acompte ni déduit ni cité : le prix total redemandé",
      "Facture d'acompte citée, rien de déduit",
      "Déjà payé renseigné, mais net à payer (BT-115) non diminué",
      "Acompte déduit pour son montant HT seulement (3 600,00)",
    ],
  },
];

/** Who sees a case, from its two checks. `null` when the official rules did not run. */
export function seenBy(result) {
  if (!result.official) return null;
  if (result.official.blocking.length) return "officielle";
  if (result.builtin.blocking.length) return "integree";
  if (result.official.other.length || result.builtin.other.length) return "avertissement";
  return "aucune";
}

const strip = (r) => r.replace(/ \([a-z]+\)$/, "");

/** Every picked case, in SOURCES order, with its rules and who sees it. */
export async function gather() {
  const out = [];
  for (const s of SOURCES) {
    const rows = await s.rows();
    const by = new Map(rows.map((r) => [r.label, r]));
    for (const label of s.picks) {
      const r = by.get(label);
      if (!r) throw new Error(`${s.key}: no case labelled "${label}" (the source bench changed)`);
      if (!r.result) throw new Error(`${s.key}: "${label}" has no file to check`);
      out.push({
        source: s.key, page: s.page, name: s.name, label,
        official: r.result.official ? r.result.official.blocking : null,
        builtin: r.result.builtin.blocking,
        warnings: [...new Set([...(r.result.official?.other ?? []), ...r.result.builtin.other].map(strip))],
        seen: seenBy(r.result),
      });
    }
  }
  return out;
}

/** Counts by class, overall and per source. */
export function counts(rows) {
  const zero = () => ({ officielle: 0, integree: 0, avertissement: 0, aucune: 0, total: 0 });
  const all = zero();
  const per = Object.fromEntries(SOURCES.map((s) => [s.key, zero()]));
  for (const r of rows) {
    for (const c of [all, per[r.source]]) { c[r.seen] += 1; c.total += 1; }
  }
  return { all, per };
}

export const SEEN_FR = {
  officielle: "rejetée par les règles officielles",
  integree: "signalée par notre contrôle seulement",
  avertissement: "avertissement seulement, le fichier passe",
  aucune: "passe toutes les règles",
};

/** The cell the page prints for a row's rules. */
export function rulesCell(r) {
  const list = r.official.length ? r.official : r.builtin.length ? r.builtin : r.warnings;
  return list.join(", ") || "–";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = await gather();
  console.log("source | case | seen by | official | built-in | warnings");
  for (const r of rows) console.log(`${r.source} | ${r.label} | ${r.seen} | ${r.official?.join(", ") ?? "n/a"} | ${r.builtin.join(", ") || "-"} | ${r.warnings.join(", ") || "-"}`);
  const { all, per } = counts(rows);
  console.log("\ncounts", JSON.stringify(all));
  for (const [k, v] of Object.entries(per)) console.log(k, JSON.stringify(v));
}
