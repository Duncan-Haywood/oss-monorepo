// The creator's messages (generate.mjs) in French, for creer-facture-factur-x.html. Matched on the
// English text, as create-messages-de.mjs does, so a message changed in generate.mjs falls back to
// English until it is added here; creer-facture-factur-x.test.mjs fails when a message the French
// form can produce (France and EN 16931 profiles) has no French text. Croatian, XRechnung and
// Peppol-only messages are left out: the French page offers none of those profiles.

const ROLE = { seller: "Vendeur", buyer: "Client" };
const OF = { seller: "du vendeur", buyer: "du client" };
const KIND = { charge: "Une majoration", allowance: "Une remise" };

/** [pattern, French text or function of the match]. Patterns are anchored on the whole message. */
export const FR_MESSAGES = [
  [/^Currency must be a 3-letter ISO 4217 code such as EUR\.$/, "La devise est un code ISO 4217 à trois lettres, comme EUR."],
  [/^Invoice number is required\.$/, "Le numéro de facture manque."],
  [/^Issue date must be a real date as YYYY-MM-DD\.$/, "La date de facture doit être une date valide."],
  [/^Due date must be a real date as YYYY-MM-DD\.$/, "La date d'échéance doit être une date valide."],
  [/^Due date is before the issue date\.$/, "La date d'échéance précède la date de facture."],
  [/^The (seller|buyer)'s name is required\.$/, (m) => `Le nom ${OF[m[1]]} manque.`],
  [/^The (seller|buyer)'s country must be a 2-letter ISO code such as DE\.$/, (m) => `Le pays ${OF[m[1]]} est un code ISO à deux lettres, comme FR.`],
  [/^The seller's city is required\.$/, "La ville du vendeur manque."],
  [/^The seller needs a VAT ID or a national tax number \(EN 16931 rule BR-CO-9 \/ BT-31 or BT-32\)\. A SIREN alone is not enough/, "Le vendeur a besoin d'un numéro de TVA intracommunautaire (BT-31) ou d'un identifiant fiscal (BT-32) (EN 16931, BR-CO-9). Le SIREN seul ne suffit pas : les règles de chaque catégorie de TVA (BR-S-02, BR-E-02…) le demandent aussi, y compris en franchise en base (art. 293 B du CGI). Demandez à votre plateforme agréée ou à votre expert-comptable quel identifiant elle attend."],
  [/^The seller needs a VAT ID or a national tax number \(EN 16931 rule BR-CO-9 \/ BT-31 or BT-32\)\.$/, "Le vendeur a besoin d'un numéro de TVA intracommunautaire (BT-31) ou d'un identifiant fiscal (BT-32) (EN 16931, BR-CO-9)."],
  [/^VAT ID should start with a 2-letter country prefix, e\.g\. DE136695976\.$/, "Le numéro de TVA commence par le code pays, par exemple FR11123456782."],
  [/^At least one line is required\.$/, "La facture doit avoir au moins une ligne."],
  [/^VAT percent must be a number from 0 to 100\.$/, "Le taux de TVA est un nombre de 0 à 100."],
  [/^VAT category must be one of (.+)\.$/, (m) => `La catégorie de TVA est l'une de ${m[1]}.`],
  [/^Standard-rated \(S\) needs a rate above 0\./, "La catégorie S (taux normal ou réduit) demande un taux supérieur à 0. Pour 0 %, choisissez Z, E, AE, K, G ou O."],
  [/^Category (\w+) is a 0% category; set tax_percent to 0\.$/, (m) => `La catégorie ${m[1]} est une catégorie à 0 % : mettez le taux à 0.`],
  [/^Category (\w+) needs an exemption reason/, (m) => `La catégorie ${m[1]} demande un motif d'exonération (BT-120), par exemple « Autoliquidation, art. 283-2 nonies du CGI » (AE), « Exonération de TVA, art. 262 ter I du CGI » (K) ou « TVA non applicable, art. 293 B du CGI » (E).`],
  [/^Exemption reason code "(.*)" is not a VATEX code/, (m) => `Le code d'exonération « ${m[1]} » n'est pas un code VATEX (par exemple VATEX-EU-AE, VATEX-FR-FRANCHISE).`],
  [/^Line description is required\.$/, "La désignation de la ligne manque."],
  [/^Quantity must be a non-zero number\.$/, "La quantité doit être un nombre différent de 0."],
  [/^Unit price must be a number, 0 or more/, "Le prix unitaire est un nombre positif ou nul (pour un remboursement, établissez un avoir)."],
  [/^Unknown unit "(.*)"\./, (m) => `Unité inconnue « ${m[1]} ». Choisissez une unité de la liste.`],
  [/^The (charge|allowance) amount must be a number above 0\.$/, (m) => `Le montant de ${m[1] === "charge" ? "la majoration" : "la remise"} doit être supérieur à 0.`],
  [/^A document-level (charge|allowance) needs a reason/, (m) => `${KIND[m[1]]} sur toute la facture demande un motif, par exemple « ${m[1] === "charge" ? "Frais de port" : "Remise commerciale"} » (${m[1] === "charge" ? "BR-38" : "BR-33"}).`],
  [/^VAT category (\w+) ([\d.]+) % has more than one exemption reason code/, (m) => `La catégorie de TVA ${m[1]} ${m[2]} % porte plusieurs codes d'exonération ; une ligne du récapitulatif de TVA n'en porte qu'un (BT-121) : répartissez sur des factures distinctes.`],
  [/^The allowances in VAT category (\w+) ([\d.]+) % are larger than/, (m) => `Les remises de la catégorie ${m[1]} ${m[2]} % dépassent les lignes et majorations de cette catégorie : la base d'imposition serait négative.`],
  [/^Prepaid amount must be a number, 0 or more\.$/, "Le montant déjà payé est un nombre positif ou nul."],
  [/^Prepaid amount is larger than the invoice total\.$/, "Le montant déjà payé dépasse le total de la facture."],
  [/^Note subject "(.*)" should be a 3-letter UNTDID 4451 code/, (m) => `Le code de la mention « ${m[1]} » doit être un code UNTDID 4451 à trois lettres, comme PMD, PMT, AAB ou REG.`],
  [/^A credit note should name the invoice it corrects \(BT-25\)\.$/, "Un avoir doit citer la facture qu'il corrige (BT-25), avec sa date (BT-26) : les règles BR-FR le demandent (BR-FR-CO-05)."],
  [/^France requires the corrected invoice's date \(BT-26\)/, "Sur un avoir, la date de la facture corrigée (BT-26) doit accompagner son numéro (BR-FR-CO-05)."],
  [/^The original invoice's date must be a real date/, "La date de la facture d'origine doit être une date valide."],
  [/^Period start and end must be real dates/, "Le début et la fin de la période doivent être des dates valides."],
  [/^Period end is before its start\.$/, "La fin de la période précède son début."],
  [/^Delivery date must be a real date/, "La date de livraison ou de prestation doit être une date valide."],
  [/^A line not subject to VAT \(O\) cannot share an invoice/, "Une ligne hors champ de la TVA (O) ne peut pas figurer sur une facture avec d'autres catégories (BR-O-11, BR-O-12) : répartissez sur des factures distinctes."],
  [/^An invoice whose lines are not subject to VAT \(O\) must not carry the (seller|buyer)'s VAT ID/, (m) => `Une facture hors champ de la TVA (O) ne doit pas porter le numéro de TVA ${OF[m[1]]} (BR-O-02).${m[1] === "seller" ? " Indiquez plutôt le SIREN." : ""}`],
  [/^With no VAT ID \(category O\), identify the seller/, "Sans numéro de TVA (catégorie O), le vendeur doit être identifié par son SIREN ou un autre identifiant (BR-CO-26)."],
  [/^With no VAT ID, EN 16931 still needs a seller identifier/, "Sans numéro de TVA, la norme EN 16931 demande quand même un identifiant du vendeur (BR-CO-26 : BT-29, BT-30 ou BT-31) : le SIREN convient."],
  [/^A deliver-to address needs its country/, "L'adresse de livraison demande son pays, un code ISO à deux lettres (BT-80, BR-57)."],
  [/^A deliver-to address needs at least the street \(BT-75\) or the city \(BT-77\)\.$/, "L'adresse de livraison demande au moins la rue (BT-75) ou la ville (BT-77)."],
  [/^Deliver-to country must be a 2-letter ISO code/, "Le pays de livraison est un code ISO à deux lettres (BT-80)."],
  [/^delivery_country and delivery_address\.country differ/, "Le pays de livraison et le pays de l'adresse de livraison diffèrent : indiquez le pays une seule fois, dans l'adresse de livraison."],
  [/^An intra-community supply \(K\) needs the delivery date or the invoicing period/, "Une livraison intracommunautaire (K) demande la date de livraison ou la période de facturation (BR-IC-11)."],
  [/^France requires the billing mode \(cadre de facturation, BT-23, BR-FR-08\)/, "Le cadre de facturation (BT-23, BR-FR-08) manque ou n'est pas reconnu : B1 pour des biens, S1 pour des services, M1 pour les deux, sur une facture ordinaire pas encore payée."],
  [/^France allows at most 35 characters in the invoice number/, "Le numéro de facture compte au plus 35 caractères : lettres, chiffres et + - _ / seulement, sans espace (BR-FR-01, BR-FR-02)."],
  [/^France requires the seller's SIREN \(BT-30, BR-FR-10\)/, "Le SIREN du vendeur est obligatoire (BT-30, BR-FR-10) : les 9 chiffres de votre Kbis ou de votre avis de situation INSEE."],
  [/^The seller's SIREN must be exactly 9 digits \(BR-FR-10\)/, "Le SIREN du vendeur compte exactement 9 chiffres (BR-FR-10) ; un SIRET à 14 chiffres n'est pas accepté ici."],
  [/^The seller's SIREN fails its check digit/, "La clé de contrôle du SIREN du vendeur est fausse : recopiez-le depuis le Kbis ou l'avis de situation INSEE."],
  [/^A French buyer's SIREN \(BT-47\) is how a platform routes the invoice/, "Le SIREN du client (BT-47) sert à la plateforme pour lui acheminer la facture : demandez-le à votre client."],
  [/^The buyer's legal id \(BT-47\) is the 9-digit SIREN, not a 14-digit SIRET \(BR-FR-32\): use (\d{9})/, (m) => `L'identifiant du client (BT-47) est le SIREN à 9 chiffres, pas le SIRET à 14 chiffres (BR-FR-32) : indiquez ${m[1]}, les 9 premiers chiffres du SIRET.`],
  [/^The buyer's SIREN must be 9 digits with a valid check digit \(BR-FR-32\)/, "Le SIREN du client compte 9 chiffres avec une clé valide (BR-FR-32) : recopiez-le depuis le Kbis de votre client ou l'annuaire."],
  [/^France requires a note with subject code (\w+) \(BR-FR-05\)/, (m) => `La mention codée ${m[1]} est obligatoire (BR-FR-05) : ${{ PMD: "les pénalités de retard", PMT: "l'indemnité forfaitaire de 40 euros pour frais de recouvrement", AAB: "les conditions d'escompte" }[m[1]] || "voir la section France"}.`],
  [/^France requires the seller's electronic address \(BT-34, BR-FR-13\)/, "L'adresse électronique du vendeur est obligatoire (BT-34, BR-FR-13) : celle que votre plateforme a enregistrée pour vous dans l'annuaire."],
  [/^France requires the buyer's electronic address \(BT-49, BR-FR-12\)/, "L'adresse électronique du client est obligatoire (BT-49, BR-FR-12) : cherchez-la dans l'annuaire, ou demandez-la à votre client ou à votre plateforme."],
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
const FIELD = {
  number: "Numéro de facture", issue_date: "Date de facture", due_date: "Échéance", currency: "Devise",
  buyer_reference: "Référence client", payment: "Paiement", lines: "Lignes", prepaid: "Déjà payé",
  original_invoice: "Facture d'origine", original_invoice_date: "Date de la facture d'origine",
  period: "Période", delivery_date: "Date de livraison", delivery_country: "Pays de livraison",
  delivery_address: "Adresse de livraison", allowances: "Remises", charges: "Majorations", format: "Format",
  billing_mode: "Cadre de facturation", notes: "Mentions", vat_on_debits: "TVA d'après les débits",
  name: "Nom", city: "Ville", street: "Rue", postal_code: "Code postal", country: "Pays", vat_id: "N° de TVA",
  company_id: "Identifiant", legal_id: "SIREN", contact: "Contact", endpoint: "Adresse électronique",
  description: "Désignation", quantity: "Quantité", unit: "Unité", unit_price: "Prix unitaire",
  tax_percent: "Taux de TVA", tax_category: "Catégorie de TVA", tax_reason: "Motif d'exonération",
  tax_reason_code: "Code d'exonération", amount: "Montant", reason: "Motif", subject: "Code",
};
export function pathFr(path) {
  return String(path).split(".").map((part) => {
    const m = /^(\w+)\[(\d+)\]$/.exec(part);
    if (m) return `${{ lines: "Ligne", allowances: "Remise", charges: "Majoration", notes: "Mention" }[m[1]] || m[1]} ${Number(m[2]) + 1}`;
    return ROLE[part] || FIELD[part] || part;
  }).join(" · ");
}
