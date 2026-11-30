// The creator's messages (generate.mjs) in French, for creer-facture-electronique.html. Matched on
// the English text, so a message changed in generate.mjs falls back to English until it is added
// here; creer-facture-electronique.test.mjs fails when a message the French form can produce has no
// French text. Croatian messages are left out: the French page does not offer that profile.

import { AMBIGUOUS_UNITS } from "./units.mjs";

const OF = { seller: "du vendeur", buyer: "du client" };
const KIND = { charge: "Une majoration", allowance: "Une remise" };

/** [pattern, French text or function of the match]. Patterns are anchored on the whole message. */
export const FR_MESSAGES = [
  [/^Currency must be a 3-letter ISO 4217 code such as EUR\.$/, "La devise est un code ISO 4217 à trois lettres, comme EUR."],
  [/^Invoice number is required\.$/, "Le numéro de facture manque."],
  [/^Issue date must be a real date as YYYY-MM-DD\.$/, "La date de facture doit être une date valide."],
  [/^Due date must be a real date as YYYY-MM-DD\.$/, "La date d'échéance doit être une date valide."],
  [/^Due date is before the issue date\.$/, "La date d'échéance est antérieure à la date de facture."],
  [/^The (seller|buyer)'s name is required\.$/, (m) => `Le nom ${OF[m[1]]} manque.`],
  [/^The (seller|buyer)'s country must be a 2-letter ISO code such as DE\.$/, (m) => `Le pays ${OF[m[1]]} est un code ISO à deux lettres, comme FR.`],
  [/^The seller's city is required\.$/, "La ville du vendeur manque."],
  [/^The seller needs a VAT ID or a national tax number \(EN 16931 rule BR-CO-9 \/ BT-31 or BT-32\)\. A SIREN alone is not enough/, "Le vendeur doit indiquer un numéro de TVA intracommunautaire ou un identifiant fiscal (EN 16931, BR-CO-9 : BT-31 ou BT-32). Le SIREN seul ne suffit pas : les règles EN 16931 de chaque catégorie de TVA (BR-S-02, BR-E-02 et les autres) les demandent aussi, même en franchise en base (art. 293 B du CGI). Demandez à votre plateforme agréée ou à votre expert-comptable quel identifiant elle attend."],
  [/^The seller needs a VAT ID or a national tax number \(EN 16931 rule BR-CO-9 \/ BT-31 or BT-32\)\.$/, "Le vendeur doit indiquer un numéro de TVA intracommunautaire ou un identifiant fiscal (EN 16931, BR-CO-9 : BT-31 ou BT-32)."],
  [/^VAT ID should start with a 2-letter country prefix, e\.g\. DE136695976\.$/, "Le numéro de TVA commence par le code du pays, par exemple FR11123456782."],
  [/^Peppol BIS requires a buyer reference or an order reference/, "Peppol BIS demande une référence acheteur ou un numéro de bon de commande (PEPPOL-EN16931-R003)."],
  [/^Peppol and XRechnung require the seller's electronic address \(BT-34\)/, "L'adresse électronique du vendeur (BT-34) est demandée, par exemple le schéma 0225 avec votre SIREN."],
  [/^Peppol and XRechnung require the buyer's electronic address \(BT-49\)/, "L'adresse électronique du client (BT-49) est demandée, par exemple le schéma 0225 avec son SIREN."],
  [/^At least one line is required\.$/, "La facture doit contenir au moins une ligne."],
  [/^VAT percent must be a number from 0 to 100\.$/, "Le taux de TVA est un nombre de 0 à 100."],
  [/^VAT category must be one of (.+)\.$/, (m) => `La catégorie de TVA est l'une de ${m[1]}.`],
  [/^Standard-rated \(S\) needs a rate above 0\./, "La catégorie S (taux normal, intermédiaire ou réduit) demande un taux supérieur à 0. Pour 0 %, choisissez Z, E, AE, K, G ou O."],
  [/^Category (\w+) is a 0% category; set tax_percent to 0\.$/, (m) => `La catégorie ${m[1]} est une catégorie à 0 % : mettez le taux à 0.`],
  [/^Category (\w+) needs an exemption reason/, (m) => `La catégorie ${m[1]} demande un motif d'exonération (BT-120), par exemple « Autoliquidation » (AE), « Exonération de TVA, art. 262 ter I du CGI » (K) ou « TVA non applicable, art. 293 B du CGI » (E).`],
  [/^Line description is required\.$/, "Le libellé de la ligne manque."],
  [/^Quantity must be a non-zero number\.$/, "La quantité doit être un nombre différent de 0."],
  [/^Unit price must be a number, 0 or more/, "Le prix unitaire est un nombre positif ou nul (pour un remboursement, émettez un avoir)."],
  [/^Unknown unit "(.*)"\./, (m) => {
    const a = Object.hasOwn(AMBIGUOUS_UNITS, m[1].toLowerCase()) ? AMBIGUOUS_UNITS[m[1].toLowerCase()] : null;
    return a ? `Unité « ${m[1]} » ambiguë : écrivez ${a.fr}.` : `Unité inconnue « ${m[1]} ». Choisissez une unité de la liste.`;
  }],
  [/^The (charge|allowance) amount must be a number above 0\.$/, (m) => `Le montant ${m[1] === "charge" ? "de la majoration" : "de la remise"} doit être supérieur à 0.`],
  [/^A document-level (charge|allowance) needs a reason/, (m) => `${KIND[m[1]]} sur toute la facture demande un motif, par exemple « ${m[1] === "charge" ? "Frais de port" : "Remise commerciale"} » (${m[1] === "charge" ? "BR-38" : "BR-33"}).`],
  [/^VAT category (\w+) ([\d.]+) % has more than one exemption reason code/, (m) => `La catégorie ${m[1]} à ${m[2]} % porte plusieurs codes d'exonération ; une ligne du récapitulatif de TVA n'en porte qu'un (BT-121) : répartissez-les sur plusieurs factures.`],
  [/^The allowances in VAT category (\w+) ([\d.]+) % are larger than/, (m) => `Les remises de la catégorie ${m[1]} à ${m[2]} % dépassent les lignes et majorations de cette catégorie : la base imposable serait négative.`],
  [/^Prepaid amount must be a number, 0 or more\.$/, "L'acompte déjà versé est un nombre positif ou nul."],
  [/^Prepaid amount is larger than the invoice total\.$/, "L'acompte déjà versé dépasse le montant de la facture."],
  [/^A credit note is written with type code 381/, "Un avoir porte toujours le code 381 ; laissez le type vide."],
  [/^Type code "(.*)" is not one this creator writes\./, (m) => `Le créateur n'écrit pas le code « ${m[1]} ». Codes possibles : 380 (facture), 386 (facture d'acompte) et, hors de France, 326, 875, 876 et 877.`],
  [/^France rejects type code (\d+) \(BR-FR-04\)\./, (m) => `La France rejette le code ${m[1]} (BR-FR-04). Une facture d'acompte porte le code 386 ; la facture de solde est une facture 380 qui déduit ce qui a été payé (BT-113) et cite les factures d'acompte (BT-25).`],
  [/^You name earlier invoices \(BT-25\) but deduct nothing/, "Vous citez des factures précédentes (BT-25) sans rien déduire : si ce sont des factures d'acompte payées, indiquez le montant payé TTC (BT-113), sinon le client se voit redemander le prix total."],
  [/^You deduct an amount already paid \(BT-113\)/, "Vous déduisez un montant déjà payé (BT-113) : citez les factures d'acompte qu'il solde (BT-25, avec leur date), pour que le client les rapproche."],
  [/^A prepayment invoice \(386\) bills the deposit itself/, "Une facture d'acompte (386) facture l'acompte lui-même ; un montant déjà payé (BT-113) va sur la facture de solde."],
  [/^preceding_invoices must be a list/, "Les factures précédentes sont une liste de numéros (avec leur date)."],
  [/^Each preceding invoice needs its number \(BT-25\)\.$/, "Chaque facture précédente citée a besoin de son numéro (BT-25)."],
  [/^A preceding invoice's date must be a real date/, "La date d'une facture précédente citée doit être une date valide."],
  [/^France requires the corrected invoice's date \(BT-26\)/, "Sur un avoir, la date de la facture corrigée (BT-26) doit accompagner son numéro (BR-FR-CO-05)."],
  [/^A credit note should name the invoice it corrects \(BT-25\)\.$/, "Un avoir doit citer la facture qu'il corrige (BT-25)."],
  [/^The original invoice's date must be a real date/, "La date de la facture d'origine doit être une date valide."],
  [/^Period start and end must be real dates/, "Le début et la fin de la période doivent être des dates valides."],
  [/^Period end is before its start\.$/, "La fin de la période est antérieure à son début."],
  [/^Delivery date must be a real date/, "La date de livraison ou d'exécution doit être une date valide."],
  [/^A line not subject to VAT \(O\) cannot share an invoice/, "Une ligne hors champ de la TVA (O) ne peut pas figurer avec des lignes d'autres catégories (BR-O-11, BR-O-12) : faites des factures séparées."],
  [/^An invoice whose lines are not subject to VAT \(O\) must not carry the (seller|buyer)'s VAT ID/, (m) => `Une facture hors champ de la TVA (O) ne doit pas porter le numéro de TVA ${OF[m[1]]} (BR-O-02).${m[1] === "seller" ? " Indiquez plutôt le SIREN." : ""}`],
  [/^With no VAT ID \(category O\), identify the seller/, "Sans numéro de TVA (catégorie O), le vendeur doit être identifié par son SIREN ou un autre identifiant (BR-CO-26)."],
  [/^With no VAT ID, EN 16931 still needs a seller identifier/, "Sans numéro de TVA, la norme EN 16931 demande quand même un identifiant du vendeur (BR-CO-26 : BT-29, BT-30 ou BT-31) : indiquez le SIREN."],
  [/^Reverse charge \(AE\) needs the buyer's VAT ID/, "En autoliquidation (AE), la norme EN 16931 demande le numéro de TVA de l'acheteur (BT-48) ou son identifiant légal (BT-47) (BR-AE-02) : demandez à votre client son numéro de TVA intracommunautaire, ou indiquez son SIREN."],
  [/^A deliver-to address needs its country/, "L'adresse de livraison doit indiquer son pays, un code ISO à deux lettres (BT-80, BR-57)."],
  [/^A deliver-to address needs at least the street \(BT-75\) or the city \(BT-77\)\.$/, "L'adresse de livraison doit indiquer au moins la rue (BT-75) ou la ville (BT-77)."],
  [/^Deliver-to country must be a 2-letter ISO code/, "Le pays de livraison est un code ISO à deux lettres (BT-80)."],
  [/^delivery_country and delivery_address\.country differ/, "Le pays de livraison et le pays de l'adresse de livraison diffèrent : indiquez-le une seule fois, dans l'adresse de livraison."],
  [/^An intra-community supply \(K\) needs the delivery date or the invoicing period/, "Une livraison intracommunautaire (K) demande la date de livraison ou la période de facturation (BR-IC-11)."],
  [/^France requires the billing mode \(cadre de facturation, BT-23, BR-FR-08\)/, "Le cadre de facturation (BT-23) est obligatoire (BR-FR-08) : B1 pour des biens, S1 pour des services, M1 pour les deux, sur une facture ordinaire pas encore payée."],
  [/^France allows at most 35 characters in the invoice number/, "Le numéro de facture compte au plus 35 caractères : lettres, chiffres et + - _ / seulement, sans espace (BR-FR-01, BR-FR-02)."],
  [/^France requires the seller's SIREN \(BT-30, BR-FR-10\)/, "Le SIREN du vendeur (BT-30) est obligatoire (BR-FR-10) : les 9 chiffres de votre Kbis ou de votre avis de situation INSEE."],
  [/^The seller's SIREN must be exactly 9 digits/, "Le SIREN du vendeur compte exactement 9 chiffres (BR-FR-10) ; un SIRET de 14 chiffres n'est pas accepté ici."],
  [/^The seller's SIREN fails its check digit/, "La clé de contrôle du SIREN du vendeur est fausse : recopiez-le depuis le Kbis ou l'avis de situation INSEE."],
  [/^A French buyer's SIREN \(BT-47\) is how a platform routes the invoice/, "Le SIREN d'un client français (BT-47) permet à la plateforme d'acheminer la facture : demandez-le à votre client."],
  [/^The buyer's legal id \(BT-47\) is the 9-digit SIREN, not a 14-digit SIRET \(BR-FR-32\): use (\d{9})/, (m) => `L'identifiant du client (BT-47) est le SIREN à 9 chiffres, pas le SIRET à 14 chiffres (BR-FR-32) : indiquez ${m[1]}, les 9 premiers chiffres du SIRET.`],
  [/^The buyer's SIREN must be 9 digits with a valid check digit/, "Le SIREN du client compte 9 chiffres avec une clé valide (BR-FR-32) : recopiez-le depuis son Kbis ou l'annuaire."],
  [/^France requires a note with subject code (\w+) \(BR-FR-05\)/, (m) => `La mention codée ${m[1]} est obligatoire (BR-FR-05) : ${{ PMD: "les pénalités de retard", PMT: "l'indemnité forfaitaire de 40 euros pour frais de recouvrement", AAB: "l'escompte ou son absence" }[m[1]] || "une note avec ce code"}.`],
  [/^France requires the seller's electronic address \(BT-34, BR-FR-13\)/, "L'adresse électronique du vendeur (BT-34) est obligatoire (BR-FR-13) : celle que votre plateforme a inscrite pour vous dans l'annuaire."],
  [/^France requires the buyer's electronic address \(BT-49, BR-FR-12\)/, "L'adresse électronique du client (BT-49) est obligatoire (BR-FR-12) : cherchez-la dans l'annuaire, ou demandez-la à votre client ou à votre plateforme."],
  [/^Format must be "ubl" or "cii"\.$/, "Le format est UBL ou CII."],
];

/** The message in French, or the English text when there is none. */
export function messageFr(message) {
  for (const [re, fr] of FR_MESSAGES) {
    const m = re.exec(message);
    if (m) return typeof fr === "function" ? fr(m) : fr;
  }
  return message;
}

/** A message path (seller.city, lines[0].unit_price) as French field names. */
const ROLE = { seller: "Vendeur", buyer: "Client" };
const FIELD = {
  number: "Numéro de facture", issue_date: "Date de facture", due_date: "Échéance", currency: "Devise",
  buyer_reference: "Référence acheteur", payment: "Paiement", lines: "Lignes", prepaid: "Acompte versé",
  original_invoice: "Facture d'origine", original_invoice_date: "Date de la facture d'origine",
  period: "Période", delivery_date: "Date de livraison", delivery_country: "Pays de livraison",
  delivery_address: "Adresse de livraison", allowances: "Remises", charges: "Majorations", format: "Format",
  type_code: "Type", preceding_invoices: "Factures précédentes",
  billing_mode: "Cadre de facturation", notes: "Mentions", legal_id: "SIREN",
  name: "Nom", city: "Ville", street: "Rue", postal_code: "Code postal", country: "Pays", vat_id: "N° de TVA",
  company_id: "Identifiant", contact: "Contact", endpoint: "Adresse électronique",
  description: "Libellé", quantity: "Quantité", unit: "Unité", unit_price: "Prix unitaire",
  tax_percent: "Taux de TVA", tax_category: "Catégorie de TVA", tax_reason: "Motif d'exonération", amount: "Montant", reason: "Motif",
};
export function pathFr(path) {
  return String(path).split(".").map((part) => {
    const m = /^(\w+)\[(\d+)\]$/.exec(part);
    if (m) return `${{ lines: "Ligne", allowances: "Remise", charges: "Majoration", preceding_invoices: "Facture précédente" }[m[1]] || m[1]} ${Number(m[2]) + 1}`;
    return ROLE[part] || FIELD[part] || part;
  }).join(" · ");
}
