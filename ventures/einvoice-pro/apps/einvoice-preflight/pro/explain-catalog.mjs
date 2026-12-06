// @ts-check
// Deterministic plain-language explanations, one per rule id, in German, French and English, in
// Dutch for every rule but the KSeF ones (explain-catalog-nl.mjs), and in Polish for Poland's KSeF
// FA(3) rules (explain-catalog-ksef.mjs); both are merged in below.
// Proprietary (see ../LICENSE, part 2).
//
// Each entry is [title, action] per language: the title says what is wrong and why it matters,
// the action says what to change. Placeholders: {n} (a line or breakdown row number), {value}
// (the value the checker computed), {party} (supplier/customer/seller/buyer). A segment in
// [brackets] is dropped when a placeholder inside it has no value. The checker's own English
// message and fix are always returned beside the template, so no detail is lost.
//
// These texts explain; they never decide. Whether an invoice passes is the checker's verdict.

import { KSEF_TEMPLATES } from "./explain-catalog-ksef.mjs";
import { NL_TEXTS } from "./explain-catalog-nl.mjs";

/** @typedef {"de" | "fr" | "en" | "nl" | "pl"} Lang */
/** @typedef {[string, string]} Pair */
/**
 * Every template has en, de and fr. nl and pl are optional: every rule but the KSeF ones has nl,
 * the KSeF rules have pl; a request in a language a template lacks gets the English text, marked
 * (explain.mjs, templateExplanation).
 * @typedef {{ en: Pair, de: Pair, fr: Pair, nl?: Pair, pl?: Pair }} Template
 */

/** @type {Record<string, Template>} */
export const TEMPLATES = {
  // --- Core structure (EN 16931 basics) ---
  "INV-001": {
    en: ["A required part of the invoice is missing, so no receiver can process it.", "Add the missing field named in the detail and export the invoice again."],
    de: ["Ein Pflichtbestandteil der Rechnung fehlt; kein Empfänger kann sie so verarbeiten.", "Ergänzen Sie das in der Meldung genannte Feld und exportieren Sie die Rechnung erneut."],
    fr: ["Un élément obligatoire de la facture manque ; aucun destinataire ne peut la traiter.", "Ajoutez le champ indiqué dans le détail et exportez de nouveau la facture."],
  },
  "INV-002": {
    en: ["The invoice number (BT-1) is empty. Every invoice needs a unique number.", "Enter the invoice number from your numbering sequence."],
    de: ["Die Rechnungsnummer (BT-1) ist leer. Jede Rechnung braucht eine eindeutige Nummer (§ 14 UStG).", "Tragen Sie die Rechnungsnummer aus Ihrem Nummernkreis ein."],
    fr: ["Le numéro de facture (BT-1) est vide. Chaque facture doit porter un numéro unique.", "Saisissez le numéro issu de votre séquence de facturation."],
  },
  "INV-003": {
    en: ["The issue date is not written as YYYY-MM-DD, the only date format e-invoices accept.", "Write the issue date as YYYY-MM-DD, for example 2026-08-24."],
    de: ["Das Rechnungsdatum steht nicht im Format JJJJ-MM-TT, dem einzigen Datumsformat, das E-Rechnungen zulassen.", "Schreiben Sie das Rechnungsdatum als JJJJ-MM-TT, z. B. 2026-08-24 statt 24.08.2026."],
    fr: ["La date d'émission n'est pas au format AAAA-MM-JJ, le seul accepté dans une facture électronique.", "Écrivez la date d'émission au format AAAA-MM-JJ, par exemple 2026-08-24 au lieu de 24/08/2026."],
  },
  "INV-004": {
    en: ["The invoice currency is not a three-letter ISO 4217 code in capitals.", "Use the capitalised ISO code, for example EUR."],
    de: ["Die Rechnungswährung ist kein dreibuchstabiger ISO-4217-Code in Großbuchstaben.", "Verwenden Sie den ISO-Code in Großbuchstaben, z. B. EUR."],
    fr: ["La devise de la facture n'est pas un code ISO 4217 de trois lettres majuscules.", "Utilisez le code ISO en majuscules, par exemple EUR."],
  },
  "INV-005": {
    en: ["The [{party} ]identifier is missing, so the receiver cannot match the party to its records.", "Add the party's identifier (customer number, GLN, VAT or registration number) from your system."],
    de: ["Die Kennung des [{party}s ]fehlt; der Empfänger kann die Partei nicht seinen Stammdaten zuordnen.", "Ergänzen Sie eine Kennung der Partei (Kundennummer, GLN, USt-IdNr. oder Registernummer)."],
    fr: ["L'identifiant [du {party} ]manque ; le destinataire ne peut pas rapprocher la partie de ses données.", "Ajoutez un identifiant de la partie (numéro client, GLN, numéro de TVA ou SIREN)."],
  },
  "INV-006": {
    en: ["The [{party} ]name is missing; an invoice must name both parties.", "Enter the full legal name of the party."],
    de: ["Der Name des [{party}s ]fehlt; eine Rechnung muss beide Parteien benennen (§ 14 Abs. 4 UStG).", "Tragen Sie den vollständigen Namen der Partei ein."],
    fr: ["Le nom [du {party} ]manque ; une facture doit nommer les deux parties.", "Saisissez la dénomination complète de la partie."],
  },
  "INV-007": {
    en: ["The invoice has no lines. An invoice must list what was supplied.", "Add at least one invoice line with description, quantity and price."],
    de: ["Die Rechnung hat keine Positionen. Sie muss die gelieferten Waren oder Leistungen aufführen.", "Fügen Sie mindestens eine Position mit Bezeichnung, Menge und Preis hinzu."],
    fr: ["La facture ne comporte aucune ligne. Elle doit détailler ce qui a été fourni.", "Ajoutez au moins une ligne avec désignation, quantité et prix."],
  },
  "INV-008": {
    en: ["Line[ {n}] has no description of what was supplied.", "Describe the goods or service on that line."],
    de: ["Position[ {n}] hat keine Bezeichnung der Ware oder Leistung.", "Beschreiben Sie die Ware oder Leistung in dieser Position."],
    fr: ["La ligne[ {n}] ne décrit pas le bien ou le service fourni.", "Indiquez la désignation du bien ou du service sur cette ligne."],
  },
  "INV-009": {
    en: ["The quantity on line[ {n}] is missing or not a number.", "Enter the quantity as a plain number, with a dot as decimal separator."],
    de: ["Die Menge in Position[ {n}] fehlt oder ist keine Zahl.", "Geben Sie die Menge als Zahl mit Punkt als Dezimaltrennzeichen an (1.5 statt 1,5)."],
    fr: ["La quantité de la ligne[ {n}] manque ou n'est pas un nombre.", "Indiquez la quantité en chiffres, avec un point comme séparateur décimal (1.5 et non 1,5)."],
  },
  "INV-010": {
    en: ["The unit price on line[ {n}] is missing or not a number.", "Enter the net unit price as a number, with a dot as decimal separator."],
    de: ["Der Einzelpreis in Position[ {n}] fehlt oder ist keine Zahl.", "Geben Sie den Netto-Einzelpreis als Zahl mit Punkt als Dezimaltrennzeichen an."],
    fr: ["Le prix unitaire de la ligne[ {n}] manque ou n'est pas un nombre.", "Indiquez le prix unitaire HT en chiffres, avec un point comme séparateur décimal."],
  },
  "INV-011": {
    en: ["The VAT rate on line[ {n}] is missing or invalid.", "Enter the VAT percentage for that line (for example 19, 7 or 0)."],
    de: ["Der Steuersatz in Position[ {n}] fehlt oder ist ungültig.", "Geben Sie den Umsatzsteuersatz der Position an (z. B. 19, 7 oder 0)."],
    fr: ["Le taux de TVA de la ligne[ {n}] manque ou n'est pas valable.", "Indiquez le taux de TVA de la ligne (par exemple 20, 10, 5.5 ou 0)."],
  },
  "INV-012": {
    en: ["The net amount of line[ {n}] is not quantity times unit price.", "Recalculate the line net amount[ (expected {value})] or correct quantity or price."],
    de: ["Der Nettobetrag von Position[ {n}] ist nicht Menge mal Einzelpreis.", "Berechnen Sie den Positionsbetrag neu[ (erwartet: {value})] oder korrigieren Sie Menge oder Preis."],
    fr: ["Le montant HT de la ligne[ {n}] n'est pas égal à quantité × prix unitaire.", "Recalculez le montant de la ligne[ (attendu : {value})] ou corrigez la quantité ou le prix."],
  },
  "INV-013": {
    en: ["The invoice net total is missing or not a number.", "Enter the sum of the line net amounts as the net total."],
    de: ["Die Netto-Gesamtsumme fehlt oder ist keine Zahl.", "Tragen Sie die Summe der Positionsbeträge als Nettosumme ein."],
    fr: ["Le total HT de la facture manque ou n'est pas un nombre.", "Indiquez la somme des montants HT des lignes comme total HT."],
  },
  "INV-014": {
    en: ["The net total does not equal the sum of the lines (after document-level discounts and charges).", "Set the net total[ to {value}] or correct the lines."],
    de: ["Die Nettosumme entspricht nicht der Summe der Positionen (nach Nachlässen und Zuschlägen auf Belegebene).", "Setzen Sie die Nettosumme[ auf {value}] oder korrigieren Sie die Positionen."],
    fr: ["Le total HT n'est pas égal à la somme des lignes (après remises et frais au niveau du document).", "Fixez le total HT[ à {value}] ou corrigez les lignes."],
  },
  "INV-015": {
    en: ["The VAT total is missing or not a number.", "Enter the total VAT amount of the invoice."],
    de: ["Die Umsatzsteuer-Gesamtsumme fehlt oder ist keine Zahl.", "Tragen Sie den Gesamtbetrag der Umsatzsteuer ein."],
    fr: ["Le total de TVA manque ou n'est pas un nombre.", "Indiquez le montant total de TVA de la facture."],
  },
  "INV-016": {
    en: ["The gross total (amount including VAT) is missing or not a number.", "Enter net total plus VAT as the gross total."],
    de: ["Die Bruttosumme fehlt oder ist keine Zahl.", "Tragen Sie Nettosumme plus Umsatzsteuer als Bruttosumme ein."],
    fr: ["Le total TTC manque ou n'est pas un nombre.", "Indiquez le total HT plus la TVA comme total TTC."],
  },
  "INV-017": {
    en: ["The gross total is not net total plus VAT; receivers reject invoices whose totals do not add up.", "Set the gross total[ to {value}] or correct net and VAT."],
    de: ["Die Bruttosumme ist nicht Nettosumme plus Umsatzsteuer; Empfänger weisen Rechnungen mit unstimmigen Summen zurück.", "Setzen Sie die Bruttosumme[ auf {value}] oder korrigieren Sie Netto und Steuer."],
    fr: ["Le total TTC n'est pas égal au total HT plus la TVA ; les destinataires rejettent les factures dont les totaux ne concordent pas.", "Fixez le total TTC[ à {value}] ou corrigez le HT et la TVA."],
  },
  "INV-018": {
    en: ["The VAT total does not match the VAT rates applied to the lines.", "Set the VAT total[ to {value}] or correct the line rates and amounts."],
    de: ["Die Steuersumme passt nicht zu den Steuersätzen der Positionen.", "Setzen Sie die Steuersumme[ auf {value}] oder korrigieren Sie Sätze und Beträge der Positionen."],
    fr: ["Le total de TVA ne correspond pas aux taux appliqués aux lignes.", "Fixez le total de TVA[ à {value}] ou corrigez les taux et montants des lignes."],
  },
  "INV-019": {
    en: ["The same invoice number appears twice in this batch. Invoice numbers must be unique.", "Give each invoice its own number, or remove the duplicate file."],
    de: ["Dieselbe Rechnungsnummer kommt in diesem Stapel zweimal vor. Rechnungsnummern müssen einmalig sein.", "Vergeben Sie jeder Rechnung eine eigene Nummer oder entfernen Sie die doppelte Datei."],
    fr: ["Le même numéro de facture figure deux fois dans ce lot. Les numéros doivent être uniques.", "Attribuez un numéro propre à chaque facture ou retirez le fichier en double."],
  },
  "INV-020": {
    en: ["The due date is not written as YYYY-MM-DD.", "Write the due date as YYYY-MM-DD, for example 2026-09-23."],
    de: ["Das Fälligkeitsdatum steht nicht im Format JJJJ-MM-TT.", "Schreiben Sie das Fälligkeitsdatum als JJJJ-MM-TT, z. B. 2026-09-23."],
    fr: ["La date d'échéance n'est pas au format AAAA-MM-JJ.", "Écrivez la date d'échéance au format AAAA-MM-JJ, par exemple 2026-09-23."],
  },
  "INV-021": {
    en: ["The due date is before the issue date, which is almost always a typing error.", "Set the due date on or after the issue date."],
    de: ["Das Fälligkeitsdatum liegt vor dem Rechnungsdatum; das ist fast immer ein Tippfehler.", "Setzen Sie das Fälligkeitsdatum auf das Rechnungsdatum oder später."],
    fr: ["La date d'échéance précède la date d'émission, ce qui est presque toujours une erreur de saisie.", "Fixez l'échéance à la date d'émission ou après."],
  },
  "INV-022": {
    en: ["A VAT number has a country prefix or length that no EU VAT number has.", "Copy the VAT number exactly from the party's documents, including its two-letter country prefix."],
    de: ["Eine USt-IdNr. hat ein Länderkürzel oder eine Länge, die es bei keiner EU-USt-IdNr. gibt.", "Übernehmen Sie die USt-IdNr. genau aus den Unterlagen der Partei, mit zweistelligem Länderkürzel (z. B. DE)."],
    fr: ["Un numéro de TVA porte un préfixe pays ou une longueur qu'aucun numéro de TVA de l'UE ne possède.", "Recopiez exactement le numéro de TVA de la partie, avec son préfixe pays (par exemple FR)."],
  },
  "INV-023": {
    en: ["A VAT number fails its national check digit, so it is almost certainly mistyped.", "Check the VAT number against the party's documents or the EU VIES service."],
    de: ["Eine USt-IdNr. besteht die Prüfziffernprüfung nicht und ist damit fast sicher falsch abgetippt.", "Prüfen Sie die USt-IdNr. anhand der Unterlagen der Partei oder über das EU-VIES-System bzw. das BZSt."],
    fr: ["Un numéro de TVA ne passe pas le contrôle de clé : il est très probablement mal saisi.", "Vérifiez le numéro de TVA dans les documents de la partie ou via le service VIES de l'UE."],
  },
  "INV-024": {
    en: ["The IBAN for payment is empty.", "Enter the IBAN of the account that should receive the payment, or remove the empty field."],
    de: ["Die IBAN für die Zahlung ist leer.", "Tragen Sie die IBAN des Empfängerkontos ein oder entfernen Sie das leere Feld."],
    fr: ["L'IBAN de paiement est vide.", "Indiquez l'IBAN du compte bénéficiaire ou supprimez le champ vide."],
  },
  "INV-025": {
    en: ["The IBAN fails its check digits; a payment to it would bounce.", "Copy the IBAN again from the bank statement."],
    de: ["Die IBAN besteht die Prüfziffernprüfung nicht; eine Zahlung darauf würde zurückkommen.", "Übernehmen Sie die IBAN erneut vom Kontoauszug."],
    fr: ["L'IBAN ne passe pas le contrôle de clé ; un virement serait rejeté.", "Recopiez l'IBAN depuis un relevé bancaire."],
  },
  "INV-026": {
    en: ["The bank identifier (BIC) is empty or malformed.", "Enter the BIC from the bank details, or leave it out (it is optional for SEPA payments)."],
    de: ["Die Bankkennung (BIC) ist leer oder fehlerhaft.", "Tragen Sie die BIC aus den Bankdaten ein oder lassen Sie sie weg (bei SEPA-Zahlungen optional)."],
    fr: ["L'identifiant bancaire (BIC) est vide ou mal formé.", "Indiquez le BIC des coordonnées bancaires ou omettez-le (facultatif pour les paiements SEPA)."],
  },
  "INV-027": {
    en: ["The BIC or bank code belongs to a different country or bank than the IBAN.", "Use the BIC that belongs to the IBAN's bank."],
    de: ["BIC oder Bankleitzahl gehören zu einem anderen Land oder einer anderen Bank als die IBAN.", "Verwenden Sie die BIC der Bank, zu der die IBAN gehört."],
    fr: ["Le BIC ou le code banque correspond à un autre pays ou une autre banque que l'IBAN.", "Utilisez le BIC de la banque qui tient l'IBAN."],
  },
  "INV-028": {
    en: ["The prepaid amount is invalid or larger than the invoice total.", "Enter the amount already paid, at most the gross total."],
    de: ["Der bereits gezahlte Betrag ist ungültig oder größer als die Bruttosumme.", "Tragen Sie den bereits gezahlten Betrag ein, höchstens die Bruttosumme."],
    fr: ["Le montant déjà payé n'est pas valable ou dépasse le total TTC.", "Indiquez le montant déjà réglé, au plus égal au total TTC."],
  },
  "INV-029": {
    en: ["The amount due is not gross total minus the amount already paid.", "Set the amount due[ to {value}] or correct the prepaid amount."],
    de: ["Der Zahlbetrag ist nicht Bruttosumme minus bereits gezahlter Betrag.", "Setzen Sie den Zahlbetrag[ auf {value}] oder korrigieren Sie die Anzahlung."],
    fr: ["Le net à payer n'est pas égal au total TTC moins les acomptes.", "Fixez le net à payer[ à {value}] ou corrigez le montant des acomptes."],
  },
  "INV-030": {
    en: ["The invoice gives an IBAN but no payment reference, so the payment will be hard to match.", "Add a remittance reference (usually the invoice number) for the payer to quote."],
    de: ["Die Rechnung nennt eine IBAN, aber keinen Verwendungszweck; die Zahlung lässt sich schwer zuordnen.", "Ergänzen Sie einen Verwendungszweck (meist die Rechnungsnummer)."],
    fr: ["La facture indique un IBAN mais aucune référence de paiement ; le virement sera difficile à rapprocher.", "Ajoutez une référence de paiement (souvent le numéro de facture)."],
  },
  "INV-031": {
    en: ["The payment reference is empty, too long for a bank transfer, or not a valid structured reference.", "Use a short reference of at most 140 characters, a valid RF creditor reference, or a Belgian structured communication +++123/4567/89002+++ whose last two digits are the first ten modulo 97 (97 for 0)."],
    de: ["Der Verwendungszweck ist leer, für eine Überweisung zu lang oder keine gültige strukturierte Referenz.", "Verwenden Sie höchstens 140 Zeichen, eine gültige RF-Gläubigerreferenz oder eine belgische strukturierte Mitteilung +++123/4567/89002+++, deren letzte zwei Ziffern die ersten zehn modulo 97 sind (97 statt 0)."],
    fr: ["La référence de paiement est vide, trop longue pour un virement ou n'est pas une référence structurée valable.", "Utilisez au plus 140 caractères, une référence créancier RF valable, ou une communication structurée belge +++123/4567/89002+++ dont les deux derniers chiffres sont les dix premiers modulo 97 (97 pour 0)."],
  },
  "INV-032": {
    en: ["The document type code is not a known invoice, credit note or debit note code.", "Use 380 for an invoice or 381 for a credit note, unless your network names another code."],
    de: ["Der Dokumenttyp-Code ist kein bekannter Code für Rechnung, Gutschrift oder Belastungsanzeige.", "Verwenden Sie 380 für eine Rechnung oder 381 für eine Gutschrift (Rechnungskorrektur)."],
    fr: ["Le code de type de document n'est pas un code connu de facture, d'avoir ou de note de débit.", "Utilisez 380 pour une facture ou 381 pour un avoir."],
  },
  "INV-033": {
    en: ["A credit or debit note must name the invoice it corrects.", "Add the number (and ideally the date) of the original invoice."],
    de: ["Eine Gutschrift oder Rechnungskorrektur muss die ursprüngliche Rechnung nennen.", "Ergänzen Sie Nummer (und möglichst Datum) der ursprünglichen Rechnung."],
    fr: ["Un avoir ou une note de débit doit mentionner la facture qu'il rectifie.", "Ajoutez le numéro (et si possible la date) de la facture d'origine."],
  },
  "INV-034": {
    en: ["This credit note names itself as the invoice it corrects.", "Reference the original invoice's number, not the credit note's own number."],
    de: ["Diese Gutschrift nennt sich selbst als korrigierte Rechnung.", "Verweisen Sie auf die Nummer der ursprünglichen Rechnung, nicht auf die eigene."],
    fr: ["Cet avoir se cite lui-même comme facture rectifiée.", "Indiquez le numéro de la facture d'origine, pas celui de l'avoir."],
  },
  "INV-035": {
    en: ["A line with 0% or exempt VAT has no exemption reason, which networks require.", "Add the exemption reason or code (for example reverse charge, intra-EU supply)."],
    de: ["Eine Position mit 0 % oder steuerfrei hat keinen Befreiungsgrund; Netzwerke verlangen ihn (§ 14a UStG).", "Ergänzen Sie Befreiungsgrund oder -code (z. B. Reverse Charge, innergemeinschaftliche Lieferung)."],
    fr: ["Une ligne à 0 % ou exonérée n'indique pas le motif d'exonération exigé.", "Ajoutez le motif ou le code d'exonération (par exemple autoliquidation, livraison intracommunautaire, art. 262 ter I CGI)."],
  },
  "INV-036": {
    en: ["A reference field is present but empty.", "Fill in the reference or remove the empty element."],
    de: ["Ein Referenzfeld ist vorhanden, aber leer.", "Füllen Sie die Referenz aus oder entfernen Sie das leere Element."],
    fr: ["Un champ de référence est présent mais vide.", "Renseignez la référence ou supprimez l'élément vide."],
  },
  "INV-037": {
    en: ["The invoice uses several VAT rates but has no VAT breakdown per rate.", "Add one VAT breakdown row per rate with its taxable amount and VAT."],
    de: ["Die Rechnung verwendet mehrere Steuersätze, aber keine Aufschlüsselung je Satz.", "Fügen Sie je Steuersatz eine Zeile mit Bemessungsgrundlage und Steuerbetrag hinzu."],
    fr: ["La facture utilise plusieurs taux de TVA sans ventilation par taux.", "Ajoutez une ligne de ventilation par taux, avec base et montant de TVA."],
  },
  "INV-038": {
    en: ["VAT breakdown row[ {n}] does not add up: its VAT is not the taxable amount times the rate.", "Set that row's VAT[ to {value}] or correct its taxable amount or rate."],
    de: ["Steuerzeile[ {n}] ist unstimmig: der Steuerbetrag ist nicht Bemessungsgrundlage mal Satz.", "Setzen Sie den Steuerbetrag dieser Zeile[ auf {value}] oder korrigieren Sie Grundlage oder Satz."],
    fr: ["La ligne de ventilation TVA[ {n}] est incohérente : la TVA n'est pas égale à la base multipliée par le taux.", "Fixez la TVA de cette ligne[ à {value}] ou corrigez la base ou le taux."],
  },
  "INV-039": {
    en: ["An electronic address (Peppol endpoint) has no recognised scheme code.", "Add the scheme code of the address, for example 0088 for a GLN or 9930 for a German VAT number."],
    de: ["Eine elektronische Adresse (Peppol-Endpunkt) hat keinen anerkannten Schema-Code.", "Ergänzen Sie den Schema-Code, z. B. 0204 für eine Leitweg-ID, 9930 für eine deutsche USt-IdNr. oder 0088 für eine GLN."],
    fr: ["Une adresse électronique (point de terminaison Peppol) n'a pas de code de schéma reconnu.", "Ajoutez le code de schéma, par exemple 0009 pour un SIRET, 0225 pour l'annuaire français ou 0088 pour un GLN."],
  },
  "INV-040": {
    en: ["An electronic address is empty, so the invoice cannot be routed.", "Enter the party's electronic address."],
    de: ["Eine elektronische Adresse ist leer; die Rechnung kann nicht zugestellt werden.", "Tragen Sie die elektronische Adresse der Partei ein."],
    fr: ["Une adresse électronique est vide ; la facture ne peut pas être acheminée.", "Indiquez l'adresse électronique de la partie."],
  },
  "INV-041": {
    en: ["An electronic address does not have the shape its scheme requires.", "Check the address against the party's registration (digits, length, check digit)."],
    de: ["Eine elektronische Adresse hat nicht die Form, die ihr Schema verlangt.", "Prüfen Sie die Adresse anhand der Registrierung der Partei (Ziffern, Länge, Prüfziffer)."],
    fr: ["Une adresse électronique n'a pas la forme exigée par son schéma.", "Vérifiez l'adresse auprès de la partie (chiffres, longueur, clé de contrôle)."],
  },
  "INV-042": {
    en: ["The invoicing period is incomplete or malformed.", "Write each date as YYYY-MM-DD. One date alone is allowed (an open-ended contract has a start and no end), so that case is only a warning; give the other date if it is known."],
    de: ["Der Leistungszeitraum ist unvollständig oder fehlerhaft.", "Schreiben Sie jedes Datum als JJJJ-MM-TT. Ein Datum allein ist erlaubt (eine Dauerrechnung hat einen Beginn und kein Ende), dann ist es nur eine Warnung; geben Sie das andere Datum an, wenn es feststeht."],
    fr: ["La période de facturation est incomplète ou mal formée.", "Écrivez chaque date au format AAAA-MM-JJ. Une seule date est admise (un contrat à durée indéterminée a un début sans fin) : ce cas n'est qu'un avertissement ; ajoutez l'autre date si elle est connue."],
  },
  "INV-043": {
    en: ["The invoicing period ends before it starts.", "Swap or correct the start and end dates."],
    de: ["Der Leistungszeitraum endet, bevor er beginnt.", "Vertauschen oder korrigieren Sie Beginn und Ende."],
    fr: ["La période de facturation se termine avant de commencer.", "Inversez ou corrigez les dates de début et de fin."],
  },
  "INV-044": {
    en: ["The payment means code is empty or not a UNCL 4461 code.", "Use a standard code, for example 58 for a SEPA credit transfer or 59 for a SEPA direct debit."],
    de: ["Der Zahlungsart-Code ist leer oder kein UNCL-4461-Code.", "Verwenden Sie einen Standardcode, z. B. 58 für SEPA-Überweisung oder 59 für SEPA-Lastschrift."],
    fr: ["Le code de moyen de paiement est vide ou n'appartient pas à la liste UNCL 4461.", "Utilisez un code standard, par exemple 58 pour un virement SEPA ou 59 pour un prélèvement SEPA."],
  },
  "INV-045": {
    en: ["The invoice asks for a bank transfer but gives no IBAN to pay into.", "Add the IBAN, or change the payment means if the invoice is paid another way."],
    de: ["Die Rechnung verlangt eine Überweisung, nennt aber keine IBAN.", "Ergänzen Sie die IBAN oder ändern Sie die Zahlungsart, wenn anders gezahlt wird."],
    fr: ["La facture demande un virement mais n'indique aucun IBAN.", "Ajoutez l'IBAN, ou changez le moyen de paiement si la facture est réglée autrement."],
  },
  "INV-046": {
    en: ["The payment means is cash, cheque or card, yet an IBAN is given; the two contradict each other.", "Remove the IBAN or change the payment means to a transfer."],
    de: ["Als Zahlungsart ist bar, Scheck oder Karte angegeben, aber zugleich eine IBAN; das widerspricht sich.", "Entfernen Sie die IBAN oder ändern Sie die Zahlungsart auf Überweisung."],
    fr: ["Le moyen de paiement est espèces, chèque ou carte alors qu'un IBAN est indiqué ; c'est contradictoire.", "Supprimez l'IBAN ou passez le moyen de paiement au virement."],
  },
  "INV-047": {
    en: ["The buyer reference is empty or a placeholder.", "Enter the reference the buyer gave you (for public buyers in Germany, the Leitweg-ID)."],
    de: ["Die Käuferreferenz ist leer oder ein Platzhalter.", "Tragen Sie die vom Käufer genannte Referenz ein (bei öffentlichen Auftraggebern die Leitweg-ID)."],
    fr: ["La référence acheteur est vide ou fictive.", "Indiquez la référence fournie par l'acheteur (pour l'État, le code service Chorus Pro)."],
  },
  "INV-048": {
    en: ["The purchase-order reference is empty or a placeholder.", "Enter the buyer's order number, or leave the field out."],
    de: ["Die Bestellreferenz ist leer oder ein Platzhalter.", "Tragen Sie die Bestellnummer des Käufers ein oder lassen Sie das Feld weg."],
    fr: ["La référence de bon de commande est vide ou fictive.", "Indiquez le numéro de commande de l'acheteur, ou supprimez le champ."],
  },
  "INV-049": {
    en: ["The purchase-order reference repeats the invoice number, so the buyer cannot match it to an order.", "Enter the buyer's real order number, or leave the field out."],
    de: ["Die Bestellreferenz wiederholt die Rechnungsnummer; der Käufer kann keine Bestellung zuordnen.", "Tragen Sie die echte Bestellnummer des Käufers ein oder lassen Sie das Feld weg."],
    fr: ["La référence de commande reprend le numéro de facture ; l'acheteur ne peut pas la rapprocher d'une commande.", "Indiquez le vrai numéro de commande de l'acheteur, ou supprimez le champ."],
  },
  "INV-050": {
    en: ["A document-level discount or charge is malformed.", "Give each discount or charge a kind (allowance or charge), an amount and a reason."],
    de: ["Ein Nachlass oder Zuschlag auf Belegebene ist fehlerhaft aufgebaut.", "Geben Sie für jeden Nachlass oder Zuschlag Art, Betrag und Grund an."],
    fr: ["Une remise ou des frais au niveau du document sont mal formés.", "Indiquez pour chaque remise ou frais sa nature, son montant et son motif."],
  },
  "INV-051": {
    en: ["A document-level discount or charge amount does not match its percentage of the base.", "Recalculate the amount from base and percentage[ ({value})], or correct them."],
    de: ["Der Betrag eines Nachlasses oder Zuschlags passt nicht zu seinem Prozentsatz der Basis.", "Berechnen Sie den Betrag aus Basis und Prozentsatz neu[ ({value})] oder korrigieren Sie diese."],
    fr: ["Le montant d'une remise ou de frais ne correspond pas à son pourcentage de la base.", "Recalculez le montant à partir de la base et du pourcentage[ ({value})], ou corrigez-les."],
  },
  "INV-052": {
    en: ["A document-level discount or charge has no usable reason.", "State a short reason, for example 'early payment discount' or 'freight'."],
    de: ["Ein Nachlass oder Zuschlag hat keinen brauchbaren Grund.", "Geben Sie einen kurzen Grund an, z. B. „Skonto“ oder „Fracht“."],
    fr: ["Une remise ou des frais n'ont pas de motif exploitable.", "Indiquez un motif court, par exemple « escompte » ou « frais de port »."],
  },
  "INV-053": {
    en: ["The payment terms in days are not a positive whole number.", "Enter the number of days, for example 30."],
    de: ["Das Zahlungsziel in Tagen ist keine positive ganze Zahl.", "Geben Sie die Anzahl Tage an, z. B. 30."],
    fr: ["Le délai de paiement en jours n'est pas un nombre entier positif.", "Indiquez le nombre de jours, par exemple 30."],
  },
  "INV-054": {
    en: ["The due date does not match the issue date plus the stated payment terms.", "Make the due date and the payment terms agree."],
    de: ["Das Fälligkeitsdatum passt nicht zu Rechnungsdatum plus Zahlungsziel.", "Bringen Sie Fälligkeitsdatum und Zahlungsziel in Übereinstimmung."],
    fr: ["La date d'échéance ne correspond pas à la date d'émission plus le délai indiqué.", "Mettez en accord la date d'échéance et le délai de paiement."],
  },
  "INV-056": {
    en: ["The credit note is in a different currency from the invoice it corrects.", "Issue the credit note in the original invoice's currency."],
    de: ["Die Gutschrift lautet auf eine andere Währung als die korrigierte Rechnung.", "Stellen Sie die Gutschrift in der Währung der ursprünglichen Rechnung aus."],
    fr: ["L'avoir est dans une autre devise que la facture rectifiée.", "Émettez l'avoir dans la devise de la facture d'origine."],
  },
  "INV-057": {
    en: ["Credit notes in this batch against one invoice add up to more than that invoice.", "Check for a duplicated credit note or a wrong reference."],
    de: ["Die Gutschriften dieses Stapels zu einer Rechnung übersteigen deren Betrag.", "Prüfen Sie auf eine doppelte Gutschrift oder einen falschen Rechnungsbezug."],
    fr: ["Les avoirs de ce lot sur une même facture dépassent son montant.", "Vérifiez s'il y a un avoir en double ou une mauvaise référence."],
  },
  "INV-058": {
    en: ["The credit note and the invoice it corrects come from different sellers.", "Check that the credit note references the right invoice."],
    de: ["Gutschrift und korrigierte Rechnung stammen von verschiedenen Verkäufern.", "Prüfen Sie, ob die Gutschrift auf die richtige Rechnung verweist."],
    fr: ["L'avoir et la facture rectifiée émanent de vendeurs différents.", "Vérifiez que l'avoir cite la bonne facture."],
  },
  "INV-059": {
    en: ["The VAT total in the VAT accounting currency differs from the document VAT total although the currencies are the same.", "Make both VAT totals equal, or remove the duplicate total."],
    de: ["Die Steuersumme in der Steuerwährung weicht von der Beleg-Steuersumme ab, obwohl beide Währungen gleich sind.", "Gleichen Sie beide Steuersummen an oder entfernen Sie die doppelte Angabe."],
    fr: ["Le total de TVA en devise de comptabilisation diffère du total du document alors que les devises sont identiques.", "Alignez les deux totaux de TVA ou supprimez le total en double."],
  },
  "INV-060": {
    en: ["A line's price extension amounts (VAT or gross) do not add up.", "Recalculate the line's VAT and gross from its net amount."],
    de: ["Die Preiserweiterungsbeträge einer Position (Steuer oder Brutto) sind unstimmig.", "Berechnen Sie Steuer und Brutto der Position aus dem Nettobetrag neu."],
    fr: ["Les montants complémentaires d'une ligne (TVA ou TTC) sont incohérents.", "Recalculez la TVA et le TTC de la ligne à partir de son HT."],
  },
  "INV-061": {
    en: ["An electronic address does not match the format Peppol checks for its scheme (a warning).", "Check the address against the party's registration."],
    de: ["Eine elektronische Adresse entspricht nicht dem Format, das Peppol für ihr Schema prüft (Warnung).", "Prüfen Sie die Adresse anhand der Registrierung der Partei."],
    fr: ["Une adresse électronique ne respecte pas le format que Peppol contrôle pour son schéma (avertissement).", "Vérifiez l'adresse auprès de la partie."],
  },
  "INV-062": {
    en: ["An identifier does not match the format Peppol rejects on.", "Correct the identifier to its scheme's format; Peppol access points reject this file as it is."],
    de: ["Eine Kennung entspricht nicht dem Format, bei dem Peppol ablehnt.", "Korrigieren Sie die Kennung gemäß ihrem Schema; Peppol-Zugangspunkte weisen die Datei sonst zurück."],
    fr: ["Un identifiant ne respecte pas le format sur lequel Peppol rejette.", "Corrigez l'identifiant selon son schéma ; sinon les points d'accès Peppol rejettent le fichier."],
  },
  "INV-063": {
    en: ["An identifier does not match the format Peppol checks (a warning).", "Check the identifier against its scheme's format."],
    de: ["Eine Kennung entspricht nicht dem Format, das Peppol prüft (Warnung).", "Prüfen Sie die Kennung anhand ihres Schemas."],
    fr: ["Un identifiant ne respecte pas le format contrôlé par Peppol (avertissement).", "Vérifiez l'identifiant selon son schéma."],
  },
  "INV-064": {
    en: ["A Dutch VAT number is not written as NL + nine digits + B + two digits.", "Write the Dutch VAT number in its standard form, for example NL123456789B01."],
    de: ["Eine niederländische USt-IdNr. ist nicht als NL + neun Ziffern + B + zwei Ziffern geschrieben.", "Schreiben Sie sie in der Standardform, z. B. NL123456789B01."],
    fr: ["Un numéro de TVA néerlandais n'est pas écrit NL + neuf chiffres + B + deux chiffres.", "Écrivez-le sous sa forme standard, par exemple NL123456789B01."],
  },
  "INV-065": {
    en: ["A number, date or time contains a space or invisible character, so it is not valid XML data.", "Remove the space or invisible character from that value."],
    de: ["Eine Zahl, ein Datum oder eine Uhrzeit enthält ein Leer- oder unsichtbares Zeichen und ist damit kein gültiger XML-Wert.", "Entfernen Sie das Leer- oder unsichtbare Zeichen aus dem Wert."],
    fr: ["Un nombre, une date ou une heure contient une espace ou un caractère invisible : ce n'est pas une valeur XML valable.", "Supprimez l'espace ou le caractère invisible de cette valeur."],
  },
  "INV-066": {
    en: ["This credit note's total is negative. Its type code already makes it a credit, so negative amounts cancel out and the buyer's system books it as a charge (a warning: the official rules let it pass).", "Write the credit note's amounts as positive numbers, or send a corrected invoice (384) if more is owed."],
    de: ["Der Gesamtbetrag dieser Gutschriftsanzeige ist negativ. Der Typcode macht sie bereits zur Gutschrift; negative Beträge heben das auf, und das System des Käufers bucht sie als Forderung (eine Warnung: die offiziellen Regeln lassen sie durch).", "Geben Sie die Beträge der Gutschriftsanzeige positiv an, oder senden Sie eine korrigierte Rechnung (384), wenn mehr geschuldet ist."],
    fr: ["Le total de cet avoir est négatif. Son code type en fait déjà un avoir : des montants négatifs l'annulent et le système de l'acheteur l'enregistre comme une créance (un avertissement : les règles officielles le laissent passer).", "Indiquez les montants de l'avoir en positif, ou envoyez une facture rectificative (384) si un complément est dû."],
  },
  "INV-067": {
    en: ["This ZUGFeRD / Factur-X file uses the MINIMUM or BASIC WL profile. Between businesses in Germany the tax administration does not count these two profiles as an E-Rechnung (UStAE 14.1 (14), BMF letter of 15 October 2025), so the file is an \"other invoice\", allowed only during the transition (supplies to 31 December 2026, or 2027 for an issuer with prior-year turnover up to 800 thousand euro) and, as a file, only with the buyer's consent (a warning: the file is still valid Factur-X).", "Send the invoice as ZUGFeRD EN 16931 (COMFORT), EXTENDED or XRECHNUNG, or as an XRechnung."],
    de: ["Diese ZUGFeRD-Datei hat das Profil MINIMUM oder BASIC WL. Zwischen inländischen Unternehmen gelten diese beiden Profile laut Finanzverwaltung nicht als E-Rechnung (Abschnitt 14.1 Abs. 14 UStAE, BMF-Schreiben vom 15. Oktober 2025). Die Datei ist damit eine sonstige Rechnung: nur in der Übergangszeit zulässig (Leistungen bis 31. Dezember 2026, bei höchstens 800.000 Euro Vorjahresumsatz des Ausstellers bis 2027) und als Datei nur mit Zustimmung des Empfängers (eine Warnung: die Datei ist ein gültiges ZUGFeRD).", "Stellen Sie die Rechnung als ZUGFeRD im Profil EN 16931 (COMFORT), EXTENDED oder XRECHNUNG oder als XRechnung aus; die meisten Rechnungsprogramme bieten diese Profile an."],
    fr: ["Ce fichier Factur-X / ZUGFeRD utilise le profil MINIMUM ou BASIC WL. Entre entreprises établies en Allemagne, l'administration fiscale allemande ne considère pas ces deux profils comme une E-Rechnung (UStAE 14.1 (14), lettre du BMF du 15 octobre 2025) : c'est une « autre facture », admise seulement pendant la période transitoire (livraisons jusqu'au 31 décembre 2026, ou 2027 si le chiffre d'affaires de l'émetteur de l'année précédente ne dépasse pas 800 000 euros) et, sous forme de fichier, avec l'accord de l'acheteur (un avertissement : le fichier reste un Factur-X valable).", "Émettez la facture en Factur-X EN 16931 (COMFORT), EXTENDED ou XRECHNUNG, ou en XRechnung."],
  },
  "INV-068": {
    en: ["This is a reverse-charge invoice (VAT category AE; in Germany § 13b UStG, for example construction work for another builder), but it names no VAT ID or legal registration ID for the buyer, or no VAT ID or tax number for the seller. The official EN 16931 rules (BR-AE-02 to BR-AE-04) reject it: the buyer owes the VAT, so the invoice has to say who they are for tax purposes.", "Ask your customer for their VAT ID and add it as the buyer's VAT ID (BT-48), or add their company register number (e.g. HRB 12345) as the buyer's legal registration ID (BT-47). For the seller, give your VAT ID or tax number."],
    de: ["Dies ist eine Rechnung mit Steuerschuldnerschaft des Leistungsempfängers (Kategorie AE; in Deutschland § 13b UStG, etwa eine Bauleistung an ein anderes Bauunternehmen), aber sie nennt keine USt-IdNr. oder Handelsregisternummer des Kunden oder keine USt-IdNr. oder Steuernummer des Verkäufers. Die offiziellen Regeln der EN 16931 (BR-AE-02 bis BR-AE-04) weisen sie ab: Der Kunde schuldet die Steuer, also muss die Rechnung ihn steuerlich bezeichnen.", "Fragen Sie Ihren Kunden nach seiner USt-IdNr. und tragen Sie sie als USt-IdNr. des Käufers ein (BT-48), oder geben Sie seine Handelsregisternummer (z. B. HRB 12345) als rechtliche Registrierung an (BT-47). Für den Verkäufer genügt Ihre USt-IdNr. oder Steuernummer."],
    fr: ["Cette facture est en autoliquidation (catégorie AE ; en Allemagne § 13b UStG, par exemple des travaux de construction pour une autre entreprise du bâtiment), mais elle n'indique ni numéro de TVA ni identifiant légal (immatriculation) de l'acheteur, ou ni numéro de TVA ni numéro fiscal du vendeur. Les règles officielles EN 16931 (BR-AE-02 à BR-AE-04) la rejettent : c'est l'acheteur qui doit la TVA, la facture doit donc l'identifier fiscalement.", "Demandez à votre client son numéro de TVA intracommunautaire et indiquez-le comme numéro de TVA de l'acheteur (BT-48), ou indiquez son numéro d'immatriculation comme identifiant légal (BT-47). Pour le vendeur, indiquez votre numéro de TVA ou votre numéro fiscal."],
  },
  "INV-069": {
    en: ["A line's unit of measure (BT-130, or BT-150 for the price base quantity) is not a UN/ECE Recommendation 20/21 code, for example \"Std\", \"m2\", \"lfm\" or \"psch\" as written on a paper invoice. The official EN 16931 rules (BR-CL-23) reject the file.", "Write the code instead of the abbreviation: HUR for an hour, MTK for a square metre, MTR for a metre, C62 for a piece, LS for a lump sum."],
    de: ["Die Mengeneinheit einer Position (BT-130, bzw. BT-150 für die Basismenge des Preises) ist kein Code nach UN/ECE-Empfehlung 20/21, zum Beispiel \"Std\", \"m2\", \"lfm\" oder \"psch\" wie auf der Papierrechnung. Die offiziellen Regeln der EN 16931 (BR-CL-23) weisen die Datei ab.", "Schreiben Sie den Code statt der Abkürzung: HUR für Stunde, MTK für Quadratmeter, MTR für Meter, C62 für Stück, LS für pauschal."],
    fr: ["L'unité de mesure d'une ligne (BT-130, ou BT-150 pour la quantité de base du prix) n'est pas un code de la recommandation UN/ECE 20/21, par exemple « h », « m2 », « ml » ou « forfait » comme sur une facture papier. Les règles officielles EN 16931 (BR-CL-23) rejettent le fichier.", "Écrivez le code au lieu de l'abréviation : HUR pour une heure, MTK pour un mètre carré, MTR pour un mètre, C62 pour une pièce, LS pour un forfait."],
  },  "INV-070": {
    en: ["The tax exemption reason says reverse charge (autoliquidation, § 13b UStG or the code VATEX-EU-AE), but no line or VAT breakdown row has category AE. The file puts the right words on the wrong category, usually E (exempt) or O (outside scope). No official rule compares the two, so the file passes; the receiver's books then record an exempt supply instead of VAT they owe themselves.", "If the buyer owes the VAT (for example construction work for another builder), set category AE at 0 % on those lines and in the VAT breakdown, with the reason and the code VATEX-EU-AE. If the supply really is exempt or outside scope, change the reason so it says why. Which treatment applies is for you and your tax adviser."],
    de: ["Der Befreiungsgrund spricht von Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG, Reverse Charge, Autoliquidation oder Code VATEX-EU-AE), aber keine Position und keine Zeile der Steueraufschlüsselung hat die Kategorie AE. Die Datei setzt den richtigen Hinweis auf die falsche Kategorie, meist E (steuerfrei) oder O (nicht steuerbar). Keine offizielle Regel vergleicht beides, die Datei besteht also; beim Kunden wird dann eine steuerfreie Leistung gebucht statt der Steuer, die er selbst schuldet.", "Schuldet der Kunde die Steuer (etwa bei einer Bauleistung an ein anderes Bauunternehmen), setzen Sie auf diesen Positionen und in der Steueraufschlüsselung die Kategorie AE mit 0 %, mit dem Hinweis und dem Code VATEX-EU-AE. Ist die Leistung wirklich steuerfrei oder nicht steuerbar, ändern Sie den Hinweis so, dass er den Grund nennt. Welche Behandlung gilt, klären Sie mit Ihrer Steuerberatung."],
    fr: ["Le motif d'exonération parle d'autoliquidation (reverse charge, § 13b UStG ou code VATEX-EU-AE), mais aucune ligne ni aucune ligne du récapitulatif de TVA n'a la catégorie AE. Le fichier met la bonne mention sur la mauvaise catégorie, le plus souvent E (exonérée) ou O (hors champ). Aucune règle officielle ne compare les deux : le fichier passe, et le client enregistre une opération exonérée au lieu de la TVA qu'il doit autoliquider.", "Si c'est le client qui doit la TVA (par exemple en sous-traitance BTP), mettez la catégorie AE à 0 % sur ces lignes et dans le récapitulatif de TVA, avec la mention et le code VATEX-EU-AE. Si l'opération est vraiment exonérée ou hors champ, changez le motif pour qu'il dise pourquoi. Le traitement qui s'applique, voyez-le avec votre expert-comptable."],
  },
  "INV-071": {
    en: ["The file names a VAT accounting currency (BT-6) but gives no VAT total in that currency (BT-111), or BT-6 is not a three-letter ISO 4217 code in capitals. The official EN 16931 rules reject it (BR-53, BR-CL-05). It happens when an invoice in US dollars or Swiss francs has EUR set as its tax currency in the software's master data, but no exchange rate was entered, so no euro VAT amount was written.", "Add the VAT total converted to the tax currency, with currencyID set to that code and rounded to two decimals, next to the VAT total in the invoice currency; or remove BT-6 if no second figure is needed. Write the code in capitals, for example EUR."],
    de: ["Die Datei nennt eine Steuerwährung (BT-6), gibt aber keinen Umsatzsteuerbetrag in dieser Währung an (BT-111), oder BT-6 ist kein dreistelliger ISO-4217-Code in Großbuchstaben. Die offiziellen Regeln der EN 16931 weisen sie ab (BR-53, BR-CL-05). Das passiert, wenn bei einer Rechnung in US-Dollar oder Franken in den Stammdaten EUR als Steuerwährung steht, aber kein Kurs erfasst wurde und deshalb kein Euro-Betrag geschrieben wird.", "Ergänzen Sie den in die Steuerwährung umgerechneten Umsatzsteuerbetrag mit currencyID dieser Währung, auf zwei Nachkommastellen gerundet, neben dem Betrag in der Rechnungswährung; oder entfernen Sie BT-6, wenn kein zweiter Betrag nötig ist. Schreiben Sie den Code in Großbuchstaben, etwa EUR."],
    fr: ["Le fichier indique une devise de comptabilisation de la TVA (BT-6) mais aucun montant total de TVA dans cette devise (BT-111), ou BT-6 n'est pas un code ISO 4217 de trois lettres majuscules. Les règles officielles EN 16931 le rejettent (BR-53, BR-CL-05). Cela arrive quand une facture en dollars ou en francs suisses a EUR comme devise de TVA dans le logiciel, sans taux de change saisi, si bien qu'aucun montant de TVA en euros n'est écrit.", "Ajoutez le montant total de TVA converti dans cette devise, avec currencyID égal à ce code et arrondi à deux décimales, à côté du montant dans la devise de la facture ; ou supprimez BT-6 si aucun second montant n'est requis. Écrivez le code en majuscules, par exemple EUR."],
  },
  "INV-072": {
    en: ["The file gives a second VAT total in another currency (BT-111) but no VAT accounting currency (BT-6). The official rules let it through (a warning), but nothing in the file says the second figure is the VAT total for tax purposes, so the receiver's software may ignore it.", "Add the VAT accounting currency code (BT-6, TaxCurrencyCode) for that currency, or remove the second VAT total."],
    de: ["Die Datei gibt einen zweiten Umsatzsteuerbetrag in einer anderen Währung an (BT-111), nennt aber keine Steuerwährung (BT-6). Die offiziellen Regeln lassen das durch (eine Warnung), aber nichts in der Datei sagt, dass der zweite Betrag der Steuerbetrag für die Umsatzsteuer ist; die Software des Empfängers kann ihn übergehen.", "Ergänzen Sie den Code der Steuerwährung (BT-6, TaxCurrencyCode) für diese Währung, oder entfernen Sie den zweiten Steuerbetrag."],
    fr: ["Le fichier donne un second montant total de TVA dans une autre devise (BT-111) mais aucune devise de comptabilisation de la TVA (BT-6). Les règles officielles le laissent passer (un avertissement), mais rien dans le fichier ne dit que ce second montant est la TVA à déclarer, et le logiciel du destinataire peut l'ignorer.", "Ajoutez le code de la devise de TVA (BT-6, TaxCurrencyCode) pour cette devise, ou supprimez le second montant de TVA."],
  },
  "INV-073": {
    en: ["An attached supporting document (BG-24, such as a time sheet, measurement sheet or delivery note) breaks a rule the official rules enforce: a MIME code outside the six EN 16931 allows (BR-CL-24; image/jpg, application/PDF, Word and ZIP are refused), an embedded file with no MIME code or file name, a document with no reference (BR-52), or, in an XRechnung, two files with the same name (BR-DE-22). The whole invoice is rejected, not just the attachment.", "Save reports and photos as PDF, unpack a ZIP into separate files, write the MIME code exactly (application/pdf, image/png, image/jpeg, text/csv or a spreadsheet type, in lower case), and give every attachment its own reference and file name."],
    de: ["Ein Anhang (BG-24, etwa Stundenzettel, Aufmaß oder Lieferschein) verletzt eine Regel, die die offiziellen Regeln prüfen: ein MIME-Typ außerhalb der sechs, die die EN 16931 erlaubt (BR-CL-24; image/jpg, application/PDF, Word und ZIP werden abgewiesen), eine eingebettete Datei ohne MIME-Typ oder Dateinamen, ein Beleg ohne Kennung (BR-52) oder in der XRechnung zwei Dateien mit demselben Namen (BR-DE-22). Abgewiesen wird die ganze Rechnung, nicht nur der Anhang.", "Speichern Sie Berichte und Fotos als PDF, lösen Sie ein ZIP in einzelne Dateien auf, schreiben Sie den MIME-Typ genau (application/pdf, image/png, image/jpeg, text/csv oder ein Tabellenformat, klein geschrieben) und geben Sie jedem Anhang eine eigene Kennung und einen eigenen Dateinamen."],
    fr: ["Une pièce jointe (BG-24, par exemple un relevé d'heures, un métré ou un bon de livraison) enfreint une règle que les règles officielles contrôlent : un type MIME hors des six autorisés par l'EN 16931 (BR-CL-24 ; image/jpg, application/PDF, Word et ZIP sont rejetés), un fichier intégré sans type MIME ou sans nom de fichier, un justificatif sans référence (BR-52) ou, en XRechnung, deux fichiers du même nom (BR-DE-22). C'est toute la facture qui est rejetée, pas seulement la pièce jointe.", "Enregistrez rapports et photos en PDF, décompressez un ZIP en fichiers séparés, écrivez le type MIME exactement (application/pdf, image/png, image/jpeg, text/csv ou un format de tableur, en minuscules) et donnez à chaque pièce jointe sa propre référence et son propre nom de fichier."],
  },
  "INV-074": {
    en: ["An attachment problem no official rule sees, because no rule opens the file (a warning): content that is not valid base64, content whose first bytes do not match its MIME code (for example a Word file sent as application/pdf), two file names that differ only in case, or, in CII, a supporting document without TypeCode 916. The file passes, but the receiver may not be able to open or even see the attachment.", "Re-attach the file from its original and open the finished invoice's attachment once yourself; give names that differ in more than case; in CII add TypeCode 916."],
    de: ["Ein Problem mit einem Anhang, das keine offizielle Regel sieht, weil keine Regel die Datei öffnet (eine Warnung): Inhalt, der kein gültiges Base64 ist, Inhalt, dessen erste Bytes nicht zum MIME-Typ passen (etwa eine Word-Datei als application/pdf), zwei Dateinamen, die sich nur in Groß- und Kleinschreibung unterscheiden, oder in CII ein Beleg ohne Typcode 916. Die Datei besteht, aber der Empfänger kann den Anhang womöglich nicht öffnen oder gar nicht sehen.", "Hängen Sie die Datei aus dem Original neu an und öffnen Sie den Anhang der fertigen Rechnung einmal selbst; wählen Sie Namen, die sich nicht nur in der Schreibweise unterscheiden; ergänzen Sie in CII den Typcode 916."],
    fr: ["Un problème de pièce jointe qu'aucune règle officielle ne voit, car aucune règle n'ouvre le fichier (un avertissement) : un contenu qui n'est pas du base64 valide, un contenu dont les premiers octets ne correspondent pas au type MIME (par exemple un fichier Word envoyé en application/pdf), deux noms de fichier qui ne diffèrent que par la casse ou, en CII, un justificatif sans TypeCode 916. Le fichier passe, mais le destinataire risque de ne pas pouvoir ouvrir, voire voir, la pièce jointe.", "Joignez à nouveau le fichier depuis l'original et ouvrez une fois vous-même la pièce jointe de la facture finale ; choisissez des noms qui diffèrent autrement que par la casse ; en CII, ajoutez le TypeCode 916."],
  },
  "INV-075": {
    en: ["The VAT exemption reason code (BT-121) looks like a VATEX code but is not on the list EN 16931 accepts, for example \"VATEX-DE-4-14\" made up for § 4 Nr. 14 UStG, or a correct code with a space inside. The official rules (BR-CL-22) reject the whole file. A listed code in lower case is a warning only: BR-CL-22 compares it in capitals, so the file passes, but software that compares the code as written may not recognise it.", "Use a code from the CEF VATEX list: for an exemption under Article 132 of the EU VAT Directive, VATEX-EU-132-1A to -1Q (medical care by the medical professions is VATEX-EU-132-1C, education VATEX-EU-132-1I). If you are unsure which applies, leave the code out and give the reason as text (BT-120), which the rules also accept."],
    de: ["Der Code des Befreiungsgrunds (BT-121) sieht aus wie ein VATEX-Code, steht aber nicht auf der Liste, die die EN 16931 annimmt, zum Beispiel ein selbst gebildetes \"VATEX-DE-4-14\" für § 4 Nr. 14 UStG oder ein richtiger Code mit Leerzeichen darin. Die offiziellen Regeln (BR-CL-22) weisen die ganze Datei ab. Ein Code der Liste in Kleinbuchstaben ist nur eine Warnung: BR-CL-22 vergleicht in Großbuchstaben, die Datei besteht, aber Software, die den Code so vergleicht, wie er geschrieben ist, erkennt ihn womöglich nicht.", "Nehmen Sie einen Code aus der VATEX-Liste: für eine Befreiung nach Artikel 132 der Mehrwertsteuer-Systemrichtlinie VATEX-EU-132-1A bis -1Q (Heilbehandlung durch ärztliche und arztähnliche Berufe ist VATEX-EU-132-1C, Unterricht VATEX-EU-132-1I). Sind Sie unsicher, lassen Sie den Code weg und nennen den Grund als Text (BT-120); das nehmen die Regeln ebenfalls an."],
    fr: ["Le code de motif d'exonération (BT-121) ressemble à un code VATEX mais ne figure pas sur la liste acceptée par l'EN 16931, par exemple un « VATEX-DE-4-14 » inventé pour le § 4 Nr. 14 UStG, ou un bon code contenant une espace. Les règles officielles (BR-CL-22) rejettent tout le fichier. Un code de la liste écrit en minuscules n'est qu'un avertissement : BR-CL-22 le compare en majuscules, le fichier passe, mais un logiciel qui compare le code tel qu'il est écrit peut ne pas le reconnaître.", "Utilisez un code de la liste VATEX : pour une exonération de l'article 132 de la directive TVA, VATEX-EU-132-1A à -1Q (soins dispensés par les professions médicales : VATEX-EU-132-1C, enseignement : VATEX-EU-132-1I) ; pour la franchise en base, VATEX-FR-FRANCHISE. En cas de doute, retirez le code et donnez le motif en texte (BT-120), que les règles acceptent aussi."],
  },
  "INV-076": {
    en: ["The delivery date (BT-72) or a line period date is not a real date in the form the syntax asks for, for example 14.10.2026 where CII with format 102 wants 20261014. The official rules reject the file (CII-DT-097 in CII; the schema in UBL). It happens when a date is copied from a spreadsheet or an older program in its local format.", "Write the date as eight digits YYYYMMDD with format=\"102\" in CII, or as YYYY-MM-DD in UBL, and check the day exists (no 30 February)."],
    de: ["Das Leistungsdatum (BT-72) oder ein Datum eines Positionszeitraums ist kein gültiges Datum in der Form, die die Syntax verlangt, etwa 14.10.2026, wo CII mit format 102 die Form 20261014 erwartet. Die offiziellen Regeln weisen die Datei ab (CII-DT-097 in CII, das Schema in UBL). Das passiert, wenn ein Datum aus einer Tabelle oder einem älteren Programm im deutschen Format übernommen wird.", "Schreiben Sie das Datum in CII als acht Ziffern JJJJMMTT mit format=\"102\", in UBL als JJJJ-MM-TT, und prüfen Sie, dass es den Tag gibt (kein 30. Februar)."],
    fr: ["La date de livraison (BT-72) ou une date de période de ligne n'est pas une date valide dans la forme exigée par la syntaxe, par exemple 14.10.2026 là où le CII avec le format 102 attend 20261014. Les règles officielles rejettent le fichier (CII-DT-097 en CII ; le schéma en UBL). Cela arrive quand une date est reprise d'un tableur ou d'un ancien logiciel dans son format local.", "Écrivez la date en CII sur huit chiffres AAAAMMJJ avec format=\"102\", en UBL sous la forme AAAA-MM-JJ, et vérifiez que le jour existe (pas de 30 février)."],
  },
  "INV-087": {
    en: ["A SEPA direct-debit detail is wrong or missing (payment means 59). Blocking: the creditor identifier (BT-90, Gläubiger-ID) fails its check digits, or the customer's IBAN to collect from (BT-91) fails its checksum; no official rule refuses either typo (XRechnung only notes a bad IBAN, BR-DE-20), but the debit bounces or reaches the wrong account. A warning: the mandate reference (BT-89), the creditor identifier or the customer's IBAN is left out; no official rule asks for the mandate reference at all.", "Copy the mandate reference, your creditor identifier and the customer's IBAN from the signed SEPA mandate into the payment details, and check the creditor identifier against your bank's or the Bundesbank's letter."],
    de: ["Eine Angabe zur SEPA-Lastschrift (Zahlungsart 59) ist falsch oder fehlt. Abgewiesen: die Gläubiger-Identifikationsnummer (BT-90) hat falsche Prüfziffern oder die IBAN des Kunden, von der abgebucht wird (BT-91), eine falsche Prüfsumme; keine offizielle Regel weist einen dieser Tippfehler ab (die XRechnung gibt bei der IBAN nur einen Hinweis, BR-DE-20), aber die Lastschrift platzt oder trifft das falsche Konto. Eine Warnung: Mandatsreferenz (BT-89), Gläubiger-ID oder Kunden-IBAN fehlen; nach der Mandatsreferenz fragt keine offizielle Regel.", "Übernehmen Sie Mandatsreferenz, Ihre Gläubiger-ID und die IBAN des Kunden aus dem unterschriebenen SEPA-Mandat und gleichen Sie die Gläubiger-ID mit dem Schreiben Ihrer Bank oder der Bundesbank ab."],
    fr: ["Une donnée du prélèvement SEPA (moyen de paiement 59) est fausse ou absente. Bloquant : l'identifiant créancier SEPA (BT-90, ICS) a une clé de contrôle fausse, ou l'IBAN du client à débiter (BT-91) une somme de contrôle fausse ; aucune règle officielle ne rejette ces fautes de frappe (la XRechnung ne signale l'IBAN que par une remarque, BR-DE-20), mais le prélèvement est rejeté ou touche le mauvais compte. Un avertissement : la référence unique de mandat (BT-89), l'ICS ou l'IBAN du client manque ; aucune règle officielle ne demande la référence de mandat.", "Reprenez la référence de mandat, votre ICS et l'IBAN du client depuis le mandat SEPA signé, et vérifiez l'ICS sur le courrier de votre banque."],
  },


  "INV-086": {
    en: ["The VAT exemption reason code (BT-121) names a different VAT category from the one on the line or VAT breakdown row (a warning), for example the intra-community code VATEX-EU-IC on an export (G) line, or VATEX-EU-G on a line marked exempt (E). EN 16931 and XRechnung do not compare the two, so the file passes; Peppol BIS Billing rejects it (PEPPOL-EN16931-P0104 to P0111), and the receiver's software may read the code and the category as two different treatments.", "Make the two agree: VATEX-EU-G goes with category G, VATEX-EU-IC with K, VATEX-EU-O with O, and VATEX-EU-D, -F, -I and -J with E. Set the category to match the supply on the lines and in the VAT breakdown, or leave the code out and give the reason as text (BT-120)."],
    de: ["Der Code des Befreiungsgrunds (BT-121) nennt eine andere Steuerkategorie als die Position oder Zeile der Steueraufstellung (eine Warnung), zum Beispiel der Code der innergemeinschaftlichen Lieferung VATEX-EU-IC auf einer Ausfuhrposition (G) oder VATEX-EU-G auf einer als steuerbefreit (E) markierten Position. EN 16931 und XRechnung vergleichen die beiden nicht, die Datei besteht also; Peppol BIS Billing weist sie ab (PEPPOL-EN16931-P0104 bis P0111), und die Software des Empfängers liest Code und Kategorie womöglich als zwei verschiedene Fälle.", "Bringen Sie beides in Einklang: VATEX-EU-G gehört zur Kategorie G, VATEX-EU-IC zu K, VATEX-EU-O zu O und VATEX-EU-D, -F, -I und -J zu E. Setzen Sie die Kategorie passend zur Leistung auf den Positionen und in der Steueraufstellung, oder lassen Sie den Code weg und nennen den Grund als Text (BT-120)."],
    fr: ["Le code de motif d'exonération (BT-121) désigne une autre catégorie de TVA que celle de la ligne ou de la ligne de ventilation (un avertissement), par exemple le code de livraison intracommunautaire VATEX-EU-IC sur une ligne d'exportation (G), ou VATEX-EU-G sur une ligne marquée exonérée (E). L'EN 16931 et la XRechnung ne comparent pas les deux, le fichier passe donc ; Peppol BIS Billing le rejette (PEPPOL-EN16931-P0104 à P0111), et le logiciel du destinataire peut lire le code et la catégorie comme deux traitements différents.", "Faites-les concorder : VATEX-EU-G va avec la catégorie G, VATEX-EU-IC avec K, VATEX-EU-O avec O, et VATEX-EU-D, -F, -I et -J avec E. Mettez la catégorie qui correspond à l'opération sur les lignes et dans la ventilation de TVA, ou retirez le code et donnez le motif en texte (BT-120)."],
  },
  "INV-078": {
    en: ["A German seller's standard-rated (S) line or VAT breakdown row has a rate Germany does not have (a warning): 7 % written as the fraction 0.07, an old or foreign rate such as 5 %, or one blended rate for a line that mixes 7 % and 19 % items. The official rules check only that the rate is above zero and that the sums agree, so the file passes, but the buyer cannot deduct VAT at a rate the law does not have.", "Use 19 % or 7 % as the supply requires, written as a percentage (7, not 0.07), and split mixed items into one line per rate so the VAT breakdown has one row per rate. Only a special scheme (for example the § 24 UStG flat rates for farmers) invoices another rate; then say so on the invoice."],
    de: ["Eine Position oder Zeile der Steueraufstellung eines deutschen Verkäufers mit Normalsatz-Kategorie (S) hat einen Steuersatz, den es in Deutschland nicht gibt (eine Warnung): 7 % als Bruch 0,07 geschrieben, ein alter oder ausländischer Satz wie 5 %, oder ein Mischsatz für eine Position mit Waren zu 7 % und zu 19 %. Die offiziellen Regeln prüfen nur, dass der Satz über null liegt und die Summen stimmen; die Datei besteht, aber der Empfänger kann keine Vorsteuer zu einem Satz abziehen, den das Gesetz nicht kennt.", "Nehmen Sie 19 % oder 7 %, wie die Leistung es verlangt, als Prozentzahl (7, nicht 0,07), und teilen Sie gemischte Waren in eine Position je Steuersatz auf, damit die Steueraufstellung eine Zeile je Satz hat. Nur eine Sonderregelung (etwa die Durchschnittssätze für Land- und Forstwirte nach § 24 UStG) rechnet mit einem anderen Satz; dann vermerken Sie das auf der Rechnung."],
    fr: ["Une ligne ou une ligne de ventilation de TVA d'un vendeur allemand en catégorie taux normal (S) porte un taux qui n'existe pas en Allemagne (un avertissement) : 7 % écrit comme la fraction 0,07, un taux ancien ou étranger comme 5 %, ou un taux moyen pour une ligne mêlant des articles à 7 % et à 19 %. Les règles officielles vérifient seulement que le taux est supérieur à zéro et que les sommes concordent ; le fichier passe, mais l'acheteur ne peut pas déduire une TVA à un taux que la loi ne prévoit pas.", "Indiquez 19 % ou 7 % selon la prestation, en pourcentage (7, pas 0,07), et scindez les articles mélangés en une ligne par taux, pour que la ventilation de TVA ait une ligne par taux. Seul un régime particulier (par exemple les taux forfaitaires des agriculteurs, § 24 UStG) facture un autre taux ; mentionnez-le alors sur la facture."],
  },
  "INV-079": {
    en: ["A VAT category code on a line, in the VAT breakdown or on an allowance or charge is not one of the ten EN 16931 allows (S, Z, E, AE, K, G, O, L, M, B), or is written in lower case. The usual case is AA, the UNCL 5305 code for a lower rate, used for a reduced rate; EN 16931 has no such category, a reduced rate is S with its own percentage. The official rules reject the file (BR-CL-17, BR-CL-18).", "Use S and keep the rate in the percentage field (S with 7 for the German reduced rate), on the line and in its VAT breakdown row; write the code in capitals. Which category a supply takes is for the seller and their tax adviser."],
    de: ["Eine Umsatzsteuerkategorie an einer Position, in der Steueraufstellung oder an einem Zu- oder Abschlag ist keiner der zehn Codes, die die EN 16931 zulässt (S, Z, E, AE, K, G, O, L, M, B), oder ist kleingeschrieben. Meist ist es AA, der UNCL-5305-Code für einen ermäßigten Satz; die EN 16931 kennt diese Kategorie nicht, der ermäßigte Satz ist S mit eigenem Prozentsatz. Die offiziellen Regeln weisen die Datei ab (BR-CL-17, BR-CL-18).", "Verwenden Sie S und tragen Sie den Satz im Feld für den Prozentsatz ein (S mit 7 für den ermäßigten Satz), an der Position und in ihrer Zeile der Steueraufstellung; schreiben Sie den Code groß. Welche Kategorie ein Umsatz hat, klären Verkäufer und Steuerberatung."],
    fr: ["Un code de catégorie de TVA sur une ligne, dans la ventilation de TVA ou sur une remise ou des frais n'est pas l'un des dix codes admis par l'EN 16931 (S, Z, E, AE, K, G, O, L, M, B), ou il est écrit en minuscules. Le cas habituel est AA, le code UNCL 5305 du taux réduit, utilisé pour un taux réduit ; l'EN 16931 n'a pas cette catégorie, un taux réduit est S avec son propre pourcentage. Les règles officielles rejettent le fichier (BR-CL-17, BR-CL-18).", "Utilisez S et indiquez le taux dans le champ du pourcentage (S avec 7 pour le taux réduit allemand), sur la ligne et dans sa ligne de ventilation ; écrivez le code en majuscules. La catégorie d'une opération relève du vendeur et de son conseil."],
  },

  "INV-081": {
    en: ["A line states a price base quantity (BT-149, a price \"per 100 pieces\") that its net does not use (a warning): the line net is quantity times price as if the price were for one unit, or the base quantity's unit (BT-150) differs from the quantity's (BT-130), say kilograms against pieces. No official XRechnung rule recomputes a line net, so the file passes, but the buyer's software reads the price the other way.", "If the price is per single unit, remove the base quantity. If it is per 100 (or another number of) units, set the line net to quantity times price divided by the base quantity and correct the totals. Write the base quantity in the same unit as the quantity."],
    de: ["Eine Position nennt eine Basismenge (BT-149, ein Preis „je 100 Stück“), die ihr Positionsbetrag nicht verwendet (eine Warnung): Der Betrag ist Menge mal Preis, als gälte der Preis für eine Einheit, oder die Einheit der Basismenge (BT-150) weicht von der Einheit der Menge (BT-130) ab, etwa Kilogramm gegen Stück. Keine offizielle XRechnung-Regel rechnet den Positionsbetrag nach; die Datei besteht, aber die Software des Empfängers liest den Preis anders.", "Gilt der Preis je Einheit, entfernen Sie die Basismenge. Gilt er je 100 (oder einer anderen Zahl von) Einheiten, setzen Sie den Positionsbetrag auf Menge mal Preis geteilt durch die Basismenge und korrigieren die Summen. Geben Sie die Basismenge in derselben Einheit wie die Menge an."],
    fr: ["Une ligne indique une quantité de base du prix (BT-149, un prix « pour 100 pièces ») que son montant net n'utilise pas (un avertissement) : le montant net est la quantité fois le prix comme si le prix valait pour une unité, ou l'unité de la quantité de base (BT-150) diffère de celle de la quantité (BT-130), par exemple des kilogrammes contre des pièces. Aucune règle officielle XRechnung ne recalcule le montant net d'une ligne ; le fichier passe, mais le logiciel de l'acheteur lit le prix autrement.", "Si le prix vaut pour une unité, supprimez la quantité de base. S'il vaut pour 100 unités (ou un autre nombre), fixez le montant net à quantité fois prix divisé par la quantité de base et corrigez les totaux. Exprimez la quantité de base dans la même unité que la quantité."],
  },

  "INV-082": {
    en: ["An amount is still due, but the invoice gives neither a payment due date (BT-9) nor payment terms (BT-20) (a warning). EN 16931 asks for one of them (BR-CO-25), but the current official CEN and XRechnung rules no longer check it, so the file passes; the buyer's system then has no due date to schedule the payment by. A remark (BT-22) such as \"payable by 2 December\" or an empty terms element does not count.", "Add the due date (BT-9), or payment terms in BT-20 such as \"Payable within 30 days without deduction\". A fully paid invoice (amount due 0) needs neither."],
    de: ["Es ist noch ein Betrag fällig, aber die Rechnung nennt weder ein Fälligkeitsdatum (BT-9) noch Zahlungsbedingungen (BT-20) (eine Warnung). Die EN 16931 verlangt eins von beiden (BR-CO-25), die aktuellen offiziellen Regeln von CEN und XRechnung prüfen das aber nicht mehr; die Datei besteht, und die Software des Empfängers hat kein Datum, nach dem sie die Zahlung einplanen kann. Eine Bemerkung (BT-22) wie \"zahlbar bis 2. Dezember\" oder ein leeres Element für die Zahlungsbedingungen zählt nicht.", "Tragen Sie das Fälligkeitsdatum (BT-9) ein oder Zahlungsbedingungen in BT-20, etwa \"Zahlbar innerhalb von 30 Tagen ohne Abzug\". Eine schon vollständig bezahlte Rechnung (fälliger Betrag 0) braucht keins von beiden."],
    fr: ["Un montant reste dû, mais la facture n'indique ni date d'échéance (BT-9) ni conditions de paiement (BT-20) (un avertissement). L'EN 16931 demande l'une des deux (BR-CO-25), mais les règles officielles actuelles du CEN et de XRechnung ne le vérifient plus ; le fichier passe, et le logiciel de l'acheteur n'a aucune date pour planifier le paiement. Une note (BT-22) comme « payable au 2 décembre » ou un élément de conditions vide ne compte pas.", "Ajoutez la date d'échéance (BT-9), ou des conditions de paiement en BT-20, par exemple « Payable à 30 jours sans escompte ». Une facture déjà entièrement payée (montant dû 0) n'a besoin d'aucune des deux."],
  },
  "INV-090": {
    en: ["A despatch advice (delivery note, BT-16), receiving advice (BT-15), contract (BT-12) or project (BT-11) reference is present but empty, a placeholder or longer than 70 characters. No official XRechnung rule checks its content, so the file passes, but the buyer cannot match the invoice to the delivery note, contract or project.", "Enter the number exactly as the referenced document shows it, or leave the field out."],
    de: ["Eine Lieferschein- (BT-16), Wareneingangs- (BT-15), Vertrags- (BT-12) oder Projektreferenz (BT-11) ist vorhanden, aber leer, ein Platzhalter oder länger als 70 Zeichen. Keine offizielle XRechnung-Regel prüft ihren Inhalt; die Datei besteht, aber der Empfänger kann die Rechnung nicht dem Lieferschein, dem Vertrag oder dem Projekt zuordnen.", "Tragen Sie die Nummer genau so ein, wie sie auf dem Lieferschein, im Vertrag oder beim Projekt steht, oder lassen Sie das Feld weg."],
    fr: ["Une référence de bon de livraison (BT-16), d'avis de réception (BT-15), de contrat (BT-12) ou de projet (BT-11) est présente mais vide, fictive ou plus longue que 70 caractères. Aucune règle officielle XRechnung ne contrôle son contenu ; le fichier passe, mais l'acheteur ne peut pas rapprocher la facture du bon de livraison, du contrat ou du projet.", "Indiquez le numéro tel qu'il figure sur le document référencé, ou supprimez le champ."],
  },
  "INV-084": {
    en: ["A line or VAT breakdown row is not subject to VAT (category O) while the invoice also has lines in other categories. EN 16931 lets O stand only alone (BR-O-11, BR-O-12), so the official rules reject the file. It happens most often when an amount passed on in the customer's name, such as a court fee or a registration fee (in Germany a durchlaufender Posten), is marked O next to the taxed fee.", "Put the O amounts on an invoice of their own (without VAT IDs, BR-O-02), or write the pass-through amount as exempt (E) at 0 % with the reason as text, for example \"Durchlaufender Posten (§ 10 Abs. 1 UStG)\", and, if you like, the code VATEX-EU-79-C. Ask your tax adviser which treatment fits the amount."],
    de: ["Eine Position oder Zeile der Steueraufstellung ist nicht steuerbar (Kategorie O), die Rechnung hat aber auch Positionen anderer Kategorien. EN 16931 lässt O nur allein zu (BR-O-11, BR-O-12), daher weisen die offiziellen Regeln die Datei ab. Am häufigsten passiert das, wenn ein im Namen des Kunden verauslagter Betrag, etwa Gerichtskosten oder eine Zulassungsgebühr (ein durchlaufender Posten), neben dem steuerpflichtigen Honorar als O markiert wird.", "Stellen Sie die O-Beträge auf eine eigene Rechnung (ohne USt-IdNrn., BR-O-02), oder schreiben Sie den durchlaufenden Posten als steuerbefreit (E) mit 0 % und dem Grund als Text, etwa „Durchlaufender Posten (§ 10 Abs. 1 UStG)“, auf Wunsch mit dem Code VATEX-EU-79-C. Welche Behandlung passt, klären Sie mit Ihrer Steuerberatung."],
    fr: ["Une ligne ou une ligne de ventilation de TVA est hors champ de la TVA (catégorie O) alors que la facture contient aussi des lignes d'autres catégories. L'EN 16931 n'admet O que seule (BR-O-11, BR-O-12) : les règles officielles rejettent le fichier. Cela arrive surtout quand un débours payé au nom du client (frais de greffe, taxe d'immatriculation) est marqué O à côté des honoraires taxés.", "Mettez les montants O sur une facture à part (sans numéros de TVA, BR-O-02), ou écrivez le débours comme exonéré (E) à 0 % avec le motif en texte, par exemple « Débours payés au nom et pour le compte du client », et si vous le souhaitez le code VATEX-EU-79-C. Demandez à votre expert-comptable quel traitement convient."],
  },

  "INV-083": {
    en: ["A margin-scheme or travel-agent item (second-hand goods, works of art, collectors' items and antiques: § 25a UStG; travel agents: § 25 UStG) is coded in a way the official rules do not notice (a warning): the scheme's code (VATEX-EU-F, -I, -J, -D) or wording under a category other than E, for example AE with the reverse-charge code; a German seller's text without the wording § 14a Abs. 6 UStG asks for (\"Gebrauchtgegenstände/Sonderregelung\"); or a text naming one scheme and a code naming another. EN 16931 puts these schemes under category E at 0 %, and the margin VAT is not shown.", "Set the category to E at 0 % on the line and in the VAT breakdown, put the statutory wording in the exemption reason text (BT-120), for second-hand goods \"Gebrauchtgegenstände/Sonderregelung\", and the matching code in BT-121 (VATEX-EU-F for second-hand goods). Whether the scheme applies is for you and your tax adviser."],
    de: ["Eine differenzbesteuerte Position oder eine Reiseleistung (Gebrauchtgegenstände, Kunstgegenstände, Sammlungsstücke und Antiquitäten nach § 25a UStG; Reisebüros nach § 25 UStG) ist so codiert, dass die offiziellen Regeln es nicht bemerken (eine Warnung): der Code der Sonderregelung (VATEX-EU-F, -I, -J, -D) oder ihr Hinweis unter einer anderen Kategorie als E, etwa AE mit dem Reverse-Charge-Code; bei einem deutschen Verkäufer ein Text ohne die Angabe, die § 14a Abs. 6 UStG verlangt („Gebrauchtgegenstände/Sonderregelung“); oder ein Text, der eine andere Regelung nennt als der Code. Die EN 16931 ordnet diese Regelungen der Kategorie E mit 0 % zu; die Steuer auf die Marge wird nicht ausgewiesen.", "Setzen Sie auf der Position und in der Steueraufstellung die Kategorie E mit 0 %, schreiben Sie die gesetzliche Angabe in den Text des Befreiungsgrunds (BT-120), bei Gebrauchtwaren „Gebrauchtgegenstände/Sonderregelung“, und den passenden Code in BT-121 (VATEX-EU-F für Gebrauchtgegenstände). Ob die Sonderregelung gilt, klären Sie mit Ihrer Steuerberatung."],
    fr: ["Un article sous le régime de la marge ou une prestation d'agence de voyages (biens d'occasion, objets d'art, de collection et d'antiquité : § 25a UStG ; agences de voyages : § 25 UStG) est codé d'une façon que les règles officielles ne remarquent pas (un avertissement) : le code du régime (VATEX-EU-F, -I, -J, -D) ou sa mention sous une autre catégorie que E, par exemple AE avec le code de l'autoliquidation ; chez un vendeur allemand, un texte sans la mention exigée par le § 14a Abs. 6 UStG (« Gebrauchtgegenstände/Sonderregelung ») ; ou un texte qui nomme un autre régime que le code. L'EN 16931 place ces régimes en catégorie E à 0 %, et la TVA sur la marge n'est pas indiquée.", "Mettez la catégorie E à 0 % sur la ligne et dans la ventilation de TVA, la mention légale dans le texte du motif d'exonération (BT-120), pour les biens d'occasion « Gebrauchtgegenstände/Sonderregelung » en Allemagne, et le code correspondant en BT-121 (VATEX-EU-F pour les biens d'occasion). L'application du régime relève de vous et de votre conseil fiscal."],
  },

  // --- UBL 2.1 schema (ubl-xsd.mjs), checked before any business rule ---
  "UBL-XSD-01": {
    en: ["The file has an element the UBL 2.1 schema does not allow at this place, or one element too many. Validators check the schema first and refuse the file outright.", "Remove the element named in the detail, or move it to the block where UBL defines it."],
    de: ["Die Datei enthält an dieser Stelle ein Element, das das UBL-2.1-Schema nicht zulässt, oder ein Element zu oft. Validatoren prüfen zuerst das Schema und weisen die Datei sofort ab.", "Entfernen Sie das in der Meldung genannte Element oder setzen Sie es in den Block, in dem UBL es vorsieht."],
    fr: ["Le fichier contient à cet endroit un élément que le schéma UBL 2.1 n'autorise pas, ou un élément de trop. Les validateurs contrôlent d'abord le schéma et rejettent le fichier d'emblée.", "Supprimez l'élément indiqué dans le détail, ou déplacez-le dans le bloc où UBL le prévoit."],
  },
  "UBL-XSD-02": {
    en: ["Elements are in the wrong order. UBL fixes the order of elements inside each block, and a file out of order fails the schema.", "Reorder the elements as the detail says; most invoicing software fixes this when the export template is corrected."],
    de: ["Elemente stehen in der falschen Reihenfolge. UBL legt die Reihenfolge in jedem Block fest; eine Datei in anderer Reihenfolge besteht die Schemaprüfung nicht.", "Ordnen Sie die Elemente wie in der Meldung angegeben; meist genügt es, die Exportvorlage der Rechnungssoftware zu korrigieren."],
    fr: ["Des éléments ne sont pas dans le bon ordre. UBL fixe l'ordre des éléments dans chaque bloc, et un fichier dans un autre ordre échoue au contrôle du schéma.", "Remettez les éléments dans l'ordre indiqué ; le plus souvent, il suffit de corriger le modèle d'export du logiciel de facturation."],
  },
  "UBL-XSD-03": {
    en: ["An element the UBL 2.1 schema requires here is missing.", "Add the element named in the detail."],
    de: ["Ein Element, das das UBL-2.1-Schema hier verlangt, fehlt.", "Ergänzen Sie das in der Meldung genannte Element."],
    fr: ["Un élément que le schéma UBL 2.1 exige à cet endroit manque.", "Ajoutez l'élément indiqué dans le détail."],
  },
  "UBL-XSD-04": {
    en: ["A value cannot be read as the type the schema requires: a number, a YYYY-MM-DD date, an hh:mm:ss time, true or false, or base64 data.", "Write the value in that form, for example 1250.00 for an amount (a point, no thousands separator) or 2026-08-24 for a date."],
    de: ["Ein Wert lässt sich nicht als der vom Schema verlangte Typ lesen: Zahl, Datum JJJJ-MM-TT, Uhrzeit hh:mm:ss, true oder false oder Base64-Daten.", "Schreiben Sie den Wert in dieser Form, z. B. 1250.00 für einen Betrag (Punkt, kein Tausendertrennzeichen) oder 2026-08-24 für ein Datum."],
    fr: ["Une valeur ne peut pas être lue dans le type exigé par le schéma : nombre, date AAAA-MM-JJ, heure hh:mm:ss, true ou false, ou données base64.", "Écrivez la valeur sous cette forme, par exemple 1250.00 pour un montant (un point, sans séparateur de milliers) ou 2026-08-24 pour une date."],
  },
  "UBL-XSD-05": {
    en: ["An attribute is wrong: a required one is missing (every amount needs currencyID, every measure unitCode, every attachment mimeCode), or the element carries one the schema does not declare.", "Add the missing attribute, or remove the one the detail names."],
    de: ["Ein Attribut stimmt nicht: Ein Pflichtattribut fehlt (jeder Betrag braucht currencyID, jedes Maß unitCode, jeder Anhang mimeCode), oder das Element trägt eines, das das Schema nicht vorsieht.", "Ergänzen Sie das fehlende Attribut oder entfernen Sie das in der Meldung genannte."],
    fr: ["Un attribut est incorrect : un attribut obligatoire manque (tout montant exige currencyID, toute mesure unitCode, toute pièce jointe mimeCode), ou l'élément porte un attribut que le schéma ne prévoit pas.", "Ajoutez l'attribut manquant, ou supprimez celui indiqué dans le détail."],
  },
  "UBL-XSD-06": {
    en: ["An element is written in the wrong namespace (for example cac: where UBL uses cbc:). To a validator it is a different element, so the file fails the schema.", "Write the element with the prefix the detail names and make sure that prefix is declared."],
    de: ["Ein Element steht im falschen Namensraum (z. B. cac: statt cbc:). Für einen Validator ist es ein anderes Element; die Datei besteht die Schemaprüfung nicht.", "Schreiben Sie das Element mit dem in der Meldung genannten Präfix und deklarieren Sie dieses Präfix."],
    fr: ["Un élément est écrit dans le mauvais espace de noms (par exemple cac: au lieu de cbc:). Pour un validateur, c'est un autre élément, et le fichier échoue au contrôle du schéma.", "Écrivez l'élément avec le préfixe indiqué dans le détail et vérifiez que ce préfixe est déclaré."],
  },
  "UBL-XSD-07": {
    en: ["The XML is not well formed: a tag is never closed or closes out of order. This usually means the file was cut off or edited by hand.", "Export the file again from the invoicing software."],
    de: ["Das XML ist nicht wohlgeformt: Ein Tag wird nie oder in falscher Reihenfolge geschlossen. Meist wurde die Datei abgeschnitten oder von Hand bearbeitet.", "Exportieren Sie die Datei erneut aus der Rechnungssoftware."],
    fr: ["Le XML n'est pas bien formé : une balise n'est jamais fermée ou se ferme dans le désordre. Le plus souvent, le fichier a été tronqué ou modifié à la main.", "Exportez de nouveau le fichier depuis le logiciel de facturation."],
  },
  // --- German XRechnung (BR-DE) ---
  "XR-001": {
    en: ["The buyer reference (BT-10) is missing. XRechnung requires it; for public buyers it is the Leitweg-ID.", "Enter the Leitweg-ID or buyer reference the buyer gave you."],
    de: ["Die Käuferreferenz (BT-10) fehlt. XRechnung verlangt sie; bei öffentlichen Auftraggebern ist es die Leitweg-ID (BR-DE-15).", "Tragen Sie die Leitweg-ID bzw. die Käuferreferenz ein, die Ihnen der Auftraggeber genannt hat."],
    fr: ["La référence acheteur (BT-10) manque. XRechnung l'exige ; pour un acheteur public allemand, c'est le Leitweg-ID.", "Indiquez le Leitweg-ID ou la référence fournie par l'acheteur."],
  },
  "XR-002": {
    en: ["The buyer reference looks like a Leitweg-ID, but its check digits are wrong: the portal will reject it.", "Copy the Leitweg-ID again exactly as the buyer published it."],
    de: ["Die Käuferreferenz sieht aus wie eine Leitweg-ID, aber die Prüfziffern stimmen nicht; das Portal weist sie zurück.", "Übernehmen Sie die Leitweg-ID erneut genau so, wie der Auftraggeber sie mitgeteilt hat."],
    fr: ["La référence acheteur ressemble à un Leitweg-ID mais sa clé de contrôle est fausse : le portail la rejettera.", "Recopiez le Leitweg-ID exactement tel que l'acheteur l'a communiqué."],
  },
  "XR-003": {
    en: ["XRechnung requires payment instructions (a payment means code), and there are none.", "Add the payment means, for example 58 (SEPA transfer) with your IBAN."],
    de: ["XRechnung verlangt Zahlungsanweisungen (Zahlungsart-Code), und es gibt keine (BR-DE-1).", "Ergänzen Sie die Zahlungsart, z. B. 58 (SEPA-Überweisung) mit Ihrer IBAN."],
    fr: ["XRechnung exige des instructions de paiement (code de moyen de paiement) et il n'y en a pas.", "Ajoutez le moyen de paiement, par exemple 58 (virement SEPA) avec votre IBAN."],
  },
  "XR-004": {
    en: ["The seller contact is incomplete. XRechnung requires a contact name, phone and e-mail.", "Add the seller contact's name, phone number and e-mail address."],
    de: ["Der Verkäuferkontakt ist unvollständig. XRechnung verlangt Name, Telefon und E-Mail (BR-DE-2, -5, -6, -7).", "Ergänzen Sie Name, Telefonnummer und E-Mail-Adresse des Ansprechpartners."],
    fr: ["Le contact du vendeur est incomplet. XRechnung exige un nom, un téléphone et un e-mail.", "Ajoutez le nom, le téléphone et l'e-mail du contact vendeur."],
  },
  "XR-005": {
    en: ["The seller's city or postcode is missing; XRechnung requires both.", "Add the seller's city and postcode."],
    de: ["Ort oder Postleitzahl des Verkäufers fehlen; XRechnung verlangt beides (BR-DE-3, -4).", "Ergänzen Sie Ort und Postleitzahl des Verkäufers."],
    fr: ["La ville ou le code postal du vendeur manque ; XRechnung exige les deux.", "Ajoutez la ville et le code postal du vendeur."],
  },
  "XR-006": {
    en: ["The buyer's city or postcode is missing; XRechnung requires both.", "Add the buyer's city and postcode."],
    de: ["Ort oder Postleitzahl des Käufers fehlen; XRechnung verlangt beides (BR-DE-8, -9).", "Ergänzen Sie Ort und Postleitzahl des Käufers."],
    fr: ["La ville ou le code postal de l'acheteur manque ; XRechnung exige les deux.", "Ajoutez la ville et le code postal de l'acheteur."],
  },
  "XR-007": {
    en: ["The invoice type code is not one XRechnung accepts.", "Use an accepted code, usually 380 (invoice) or 381 (credit note)."],
    de: ["Der Rechnungstyp-Code ist keiner, den XRechnung zulässt (BR-DE-17).", "Verwenden Sie einen zulässigen Code, meist 380 (Rechnung) oder 381 (Gutschrift)."],
    fr: ["Le code de type de facture n'est pas accepté par XRechnung.", "Utilisez un code accepté, en général 380 (facture) ou 381 (avoir)."],
  },
  "XR-008": {
    en: ["The specification identifier (BT-24) does not name an XRechnung version, so the receiver applies the wrong rules.", "Set it to the XRechnung version your software produces, for example urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0."],
    de: ["Die Spezifikationskennung (BT-24) nennt keine XRechnung-Version; der Empfänger prüft gegen falsche Regeln (BR-DE-21).", "Setzen Sie die XRechnung-Version Ihrer Software, z. B. urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0."],
    fr: ["L'identifiant de spécification (BT-24) ne désigne aucune version XRechnung ; le destinataire applique de mauvaises règles.", "Indiquez la version XRechnung produite par votre logiciel, par exemple urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0."],
  },
  "XR-009": {
    en: ["The seller has neither a VAT number nor a tax number; a German invoice needs one of them.", "Add the seller's VAT number (USt-IdNr.) or tax number (Steuernummer)."],
    de: ["Der Verkäufer hat weder USt-IdNr. noch Steuernummer; eine deutsche Rechnung braucht eine davon (BR-DE-16, § 14 Abs. 4 UStG).", "Ergänzen Sie die USt-IdNr. oder die Steuernummer des Verkäufers."],
    fr: ["Le vendeur n'a ni numéro de TVA ni numéro fiscal ; une facture allemande exige l'un des deux.", "Ajoutez le numéro de TVA (USt-IdNr.) ou le numéro fiscal (Steuernummer) du vendeur."],
  },
  "XR-010": {
    en: ["A third-party payment (BG-DEX-09, XRechnung extension) is missing its type, amount or description, so the receiver cannot tell what was paid to whom.", "Give each third-party payment its type (BT-DEX-001), amount (BT-DEX-002) and a description of what it covers (BT-DEX-003)."],
    de: ["Bei einer Drittzahlung (BG-DEX-09, XRechnung-Extension) fehlen Art, Betrag oder Beschreibung (BR-DEX-10, -11, -12).", "Geben Sie jeder Drittzahlung ihre Art (BT-DEX-001), ihren Betrag (BT-DEX-002) und eine Beschreibung, wofür sie steht (BT-DEX-003)."],
    fr: ["Un paiement par un tiers (BG-DEX-09, extension XRechnung) n'a pas de type, de montant ou de description ; le destinataire ne sait pas ce qui a été payé.", "Indiquez pour chaque paiement par un tiers son type (BT-DEX-001), son montant (BT-DEX-002) et ce qu'il couvre (BT-DEX-003)."],
  },
  "XR-011": {
    en: ["A third-party payment amount (BT-DEX-002) has more than two decimals, is not a number, or is in another currency than the invoice.", "Write it with at most two decimals in the invoice currency (BT-5)."],
    de: ["Ein Drittzahlungsbetrag (BT-DEX-002) hat mehr als zwei Nachkommastellen, ist keine Zahl oder steht in einer anderen Währung als die Rechnung (BR-DEX-13, -14).", "Schreiben Sie ihn mit höchstens zwei Nachkommastellen in der Rechnungswährung (BT-5)."],
    fr: ["Le montant d'un paiement par un tiers (BT-DEX-002) a plus de deux décimales, n'est pas un nombre ou n'est pas dans la devise de la facture.", "Écrivez-le avec au plus deux décimales, dans la devise de la facture (BT-5)."],
  },
  "XR-012": {
    en: ["The buyer reference (BT-10) is a Leitweg-ID written in a non-standard form: a label such as \"Leitweg-ID:\" in front of it, spaces or dots where the hyphens belong, or the hyphens left out. Neither the EN 16931 nor the XRechnung rules check this, so the file passes them, and the receiving platform may still fail to match the invoice to the public body.", "Put only the Leitweg-ID in the buyer reference, with hyphens between its parts, exactly as the public body gave it to you. If the number is your customer's own reference and not a Leitweg-ID, ignore this note."],
    de: ["Die Käuferreferenz (BT-10) ist eine Leitweg-ID in abweichender Schreibweise: mit einem Vorsatz wie „Leitweg-ID:“, mit Leerzeichen oder Punkten statt Bindestrichen oder ganz ohne Bindestriche. Die Regeln der EN 16931 und der XRechnung prüfen das nicht; die Datei besteht sie, die Eingangsplattform kann die Rechnung aber womöglich nicht der Behörde zuordnen.", "Tragen Sie nur die Leitweg-ID in die Käuferreferenz ein, mit Bindestrichen zwischen den Teilen, genau wie der Auftraggeber sie mitgeteilt hat. Ist die Nummer keine Leitweg-ID, sondern eine eigene Referenz Ihres Kunden, können Sie den Hinweis übergehen."],
    fr: ["La référence acheteur (BT-10) est un Leitweg-ID écrit sous une forme non standard : précédé d'un libellé comme « Leitweg-ID: », avec des espaces ou des points à la place des tirets, ou sans tirets. Les règles EN 16931 et XRechnung ne le vérifient pas ; le fichier les passe, mais la plateforme de réception risque de ne pas rattacher la facture à l'organisme public.", "Indiquez seulement le Leitweg-ID dans la référence acheteur, avec des tirets entre ses parties, tel que l'organisme public vous l'a communiqué. Si le numéro est une référence propre à votre client et non un Leitweg-ID, ignorez cette remarque."],
  },

  "XR-013": {
    en: ["The payment terms (BT-20) offer Skonto, a discount for early payment, but not in the form XRechnung defines: either only in words, or as a #SKONTO# line whose leading \"#\" is missing. The XRechnung rule for Skonto (BR-DE-18) checks only lines that begin with \"#\", so the file passes it, and still the buyer's system cannot read the discount and will not apply it.", "Add one line per discount in the form #SKONTO#TAGE=10#PROZENT=2.00# (your own days and percentage, two decimals, a full stop as decimal mark, capitals, no spaces), each ended by a line break. Your own wording may stay above it."],
    de: ["Die Zahlungsbedingungen (BT-20) nennen Skonto, aber nicht in der Form, die XRechnung vorsieht: nur in Worten oder als #SKONTO#-Zeile ohne das führende „#“. Die XRechnung-Regel für Skonto (BR-DE-18) prüft nur Zeilen, die mit „#“ beginnen; die Datei besteht sie, das System des Käufers kann den Skonto aber nicht lesen und zieht ihn nicht automatisch ab.", "Ergänzen Sie je Skontostufe eine Zeile in der Form #SKONTO#TAGE=10#PROZENT=2.00# (mit Ihren eigenen Tagen und Prozenten, zwei Nachkommastellen, Punkt statt Komma, Großbuchstaben, ohne Leerzeichen), jede mit einem Zeilenumbruch abgeschlossen. Ihr eigener Text kann darüber stehen bleiben."],
    fr: ["Les conditions de paiement (BT-20) prévoient un escompte (Skonto) pour paiement anticipé, mais pas sous la forme que définit XRechnung : seulement en toutes lettres, ou en ligne #SKONTO# sans le « # » initial. La règle XRechnung sur l'escompte (BR-DE-18) ne contrôle que les lignes qui commencent par « # » ; le fichier la passe, mais le système de l'acheteur ne peut pas lire l'escompte et ne l'appliquera pas.", "Ajoutez une ligne par escompte sous la forme #SKONTO#TAGE=10#PROZENT=2.00# (vos propres jours et pourcentage, deux décimales, un point comme séparateur, en majuscules, sans espaces), chacune terminée par un saut de ligne. Votre propre texte peut rester au-dessus."],
  },

  "XR-014": {
    en: ["The invoice does not say when the goods were delivered or the service was performed: there is no delivery date (BT-72), no invoicing period (BG-14) and no period on every line (BG-26). The official XRechnung rules only add an information note (BR-DE-TMP-32), so the file passes, but German VAT law asks for the time of supply on the invoice (§ 14 (4) sentence 1 no. 6 UStG), and the buyer's tax office can question the input-VAT deduction without it.", "Add the delivery date (BT-72) or the invoicing period (BG-14). If the supply took place on the issue date, a note such as \"Leistungsdatum entspricht Rechnungsdatum\" is the usual way to say so; ask your tax adviser whether that is enough in your case."],
    de: ["Die Rechnung sagt nicht, wann geliefert oder geleistet wurde: Es fehlen Lieferdatum (BT-72), Abrechnungszeitraum (BG-14) und ein Zeitraum in jeder Position (BG-26). Die offiziellen XRechnung-Regeln geben dazu nur einen Hinweis (BR-DE-TMP-32), die Datei besteht also. Das Umsatzsteuergesetz verlangt den Zeitpunkt der Leistung aber auf der Rechnung (§ 14 Abs. 4 Satz 1 Nr. 6 UStG); ohne ihn kann das Finanzamt des Kunden den Vorsteuerabzug in Frage stellen.", "Ergänzen Sie das Lieferdatum (BT-72) oder den Abrechnungszeitraum (BG-14). War die Leistung am Rechnungsdatum, ist ein Hinweis wie „Leistungsdatum entspricht Rechnungsdatum“ üblich; ob er im Einzelfall genügt, klären Sie mit Ihrer Steuerberatung."],
    fr: ["La facture n'indique pas quand la livraison ou la prestation a eu lieu : il n'y a ni date de livraison (BT-72), ni période de facturation (BG-14), ni période sur chaque ligne (BG-26). Les règles officielles XRechnung n'émettent qu'une note d'information (BR-DE-TMP-32) et le fichier passe, mais la loi allemande sur la TVA exige la date de la prestation sur la facture (§ 14, al. 4, phrase 1, n° 6 UStG).", "Ajoutez la date de livraison (BT-72) ou la période de facturation (BG-14). Si la prestation a eu lieu à la date d'émission, une mention telle que « Leistungsdatum entspricht Rechnungsdatum » est l'usage ; vérifiez avec votre conseil fiscal qu'elle suffit dans votre cas."],
  },

  "XR-015": {
    en: ["The seller is identified only by a German tax number (Steuernummer, BT-32). German VAT law accepts that on an invoice, but the e-invoice standard EN 16931 does not count a tax number as a seller identifier: it needs a VAT ID (BT-31), a seller identifier (BT-29) or a legal registration number (BT-30), and the official rule BR-CO-26 refuses the file without one.", "Keep the tax number and add the seller's commercial register number (Handelsregisternummer, BT-30) or the supplier number your customer gave you (BT-29)."],
    de: ["Der Verkäufer ist nur mit seiner Steuernummer (BT-32) angegeben. Das Umsatzsteuergesetz lässt das auf der Rechnung zu, die Norm EN 16931 zählt die Steuernummer aber nicht als Kennung des Verkäufers: Sie verlangt eine USt-IdNr. (BT-31), eine Verkäuferkennung (BT-29) oder eine Registernummer (BT-30), und die offizielle Regel BR-CO-26 weist die Datei ohne eine davon ab.", "Lassen Sie die Steuernummer stehen und ergänzen Sie die Handelsregisternummer (BT-30) oder die Lieferantennummer, die Ihr Kunde Ihnen gegeben hat (BT-29)."],
    fr: ["Le vendeur n'est identifié que par un numéro fiscal allemand (Steuernummer, BT-32). La loi allemande l'accepte sur une facture, mais la norme EN 16931 ne le compte pas comme identifiant du vendeur : il faut un numéro de TVA (BT-31), un identifiant du vendeur (BT-29) ou un numéro d'immatriculation (BT-30), et la règle officielle BR-CO-26 rejette le fichier sans l'un d'eux.", "Gardez le numéro fiscal et ajoutez le numéro au registre du commerce (Handelsregisternummer, BT-30) ou le numéro de fournisseur que votre client vous a attribué (BT-29)."],
  },

  "XR-016": {
    en: ["The seller's or the buyer's address has no street or PO box line (BT-35 or BT-50). EN 16931 and XRechnung ask only for city, post code and country, so the file passes every official rule, but German VAT law asks for the full address of both parties on the invoice (§ 14 (4) sentence 1 no. 1 UStG).", "Add the street and house number, or a PO box, in the first address line of the party named in the finding."],
    de: ["In der Anschrift des Verkäufers oder des Käufers fehlt die Straße oder das Postfach (BT-35 bzw. BT-50). EN 16931 und XRechnung verlangen nur Ort, Postleitzahl und Land, die Datei besteht also jede offizielle Prüfung. Das Umsatzsteuergesetz verlangt aber die vollständige Anschrift beider Seiten (§ 14 Abs. 4 Satz 1 Nr. 1 UStG).", "Ergänzen Sie Straße und Hausnummer oder ein Postfach in der ersten Adresszeile der genannten Partei."],
    fr: ["L'adresse du vendeur ou de l'acheteur n'a pas de ligne de rue ni de boîte postale (BT-35 ou BT-50). EN 16931 et XRechnung ne demandent que la ville, le code postal et le pays, le fichier passe donc toutes les règles officielles, mais la loi allemande sur la TVA exige l'adresse complète des deux parties (§ 14, al. 4, phrase 1, n° 1 UStG).", "Ajoutez la rue et le numéro, ou une boîte postale, dans la première ligne d'adresse de la partie concernée."],
  },

  "XR-017": {
    en: ["The deliver-to address (BG-15), for example a building site, has no city (BT-77) or no post code (BT-78). XRechnung refuses such a file (BR-DE-10, BR-DE-11); a common cause is post code and city typed into one field.", "Give the deliver-to city and post code in their own fields, or leave the deliver-to address out when the goods go to the buyer's own address."],
    de: ["Der Lieferanschrift (BG-15), etwa einer Baustelle, fehlt der Ort (BT-77) oder die Postleitzahl (BT-78). Die XRechnung weist eine solche Datei ab (BR-DE-10, BR-DE-11); ein typischer Grund: Postleitzahl und Ort stehen zusammen in einem Feld.", "Tragen Sie Postleitzahl und Ort der Lieferanschrift in getrennte Felder ein, oder lassen Sie die Lieferanschrift weg, wenn die Ware an die Anschrift des Käufers geht."],
    fr: ["L'adresse de livraison (BG-15), par exemple un chantier, n'a pas de ville (BT-77) ou de code postal (BT-78). XRechnung refuse un tel fichier (BR-DE-10, BR-DE-11) ; une cause fréquente : le code postal et la ville saisis dans un seul champ.", "Indiquez la ville et le code postal de livraison dans des champs séparés, ou omettez l'adresse de livraison si les marchandises vont à l'adresse de l'acheteur."],
  },
  "XR-018": {
    en: ["The deliver-to address (BG-15) has no country (BT-80), or a country written as a name such as \"Deutschland\" instead of its two-letter ISO 3166 code. EN 16931 refuses both (BR-57, BR-CL-14).", "Give the deliver-to country as its two-letter code, e.g. DE, AT or FR."],
    de: ["Der Lieferanschrift (BG-15) fehlt das Land (BT-80), oder das Land steht als Name da, etwa \"Deutschland\", statt als zweistelliger ISO-3166-Code. EN 16931 weist beides ab (BR-57, BR-CL-14).", "Geben Sie das Land der Lieferanschrift als zweistelligen Code an, etwa DE, AT oder FR."],
    fr: ["L'adresse de livraison (BG-15) n'a pas de pays (BT-80), ou un pays écrit en toutes lettres, comme « Deutschland », au lieu de son code ISO 3166 à deux lettres. EN 16931 refuse les deux (BR-57, BR-CL-14).", "Indiquez le pays de livraison par son code à deux lettres, par exemple DE, AT ou FR."],
  },

  // --- Peppol BIS Billing 3.0 ---
  "PP-001": {
    en: ["The business process identifier (BT-23) is missing or not the Peppol billing process.", "Set it to urn:fdc:peppol.eu:2017:poacc:billing:01:1.0."],
    de: ["Die Geschäftsprozesskennung (BT-23) fehlt oder ist nicht der Peppol-Rechnungsprozess.", "Setzen Sie sie auf urn:fdc:peppol.eu:2017:poacc:billing:01:1.0."],
    fr: ["L'identifiant de processus métier (BT-23) manque ou n'est pas le processus de facturation Peppol.", "Fixez-le à urn:fdc:peppol.eu:2017:poacc:billing:01:1.0."],
  },
  "PP-002": {
    en: ["The specification identifier does not name Peppol BIS Billing 3.0, so access points will refuse it.", "Set it to urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0 (or the CIUS your network expects)."],
    de: ["Die Spezifikationskennung nennt nicht Peppol BIS Billing 3.0; Zugangspunkte lehnen die Datei ab.", "Setzen Sie urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0 (oder die vom Netzwerk verlangte CIUS, z. B. XRechnung)."],
    fr: ["L'identifiant de spécification ne désigne pas Peppol BIS Billing 3.0 ; les points d'accès refuseront le fichier.", "Indiquez urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0 (ou la CIUS attendue par le réseau)."],
  },
  "PP-003": {
    en: ["The seller's electronic address (BT-34) is missing; Peppol needs it to know who sent the invoice.", "Add the seller's Peppol endpoint ID with its scheme code."],
    de: ["Die elektronische Adresse des Verkäufers (BT-34) fehlt; Peppol braucht sie zur Absenderzuordnung.", "Ergänzen Sie die Peppol-Endpunkt-ID des Verkäufers mit Schema-Code."],
    fr: ["L'adresse électronique du vendeur (BT-34) manque ; Peppol en a besoin pour identifier l'émetteur.", "Ajoutez l'identifiant Peppol du vendeur avec son code de schéma."],
  },
  "PP-004": {
    en: ["The buyer's electronic address (BT-49) is missing, so the invoice cannot be delivered over Peppol.", "Add the buyer's Peppol endpoint ID with its scheme code."],
    de: ["Die elektronische Adresse des Käufers (BT-49) fehlt; die Rechnung kann über Peppol nicht zugestellt werden.", "Ergänzen Sie die Peppol-Endpunkt-ID des Käufers mit Schema-Code."],
    fr: ["L'adresse électronique de l'acheteur (BT-49) manque ; la facture ne peut pas être livrée via Peppol.", "Ajoutez l'identifiant Peppol de l'acheteur avec son code de schéma."],
  },
  "PP-005": {
    en: ["There is neither a buyer reference nor an order reference; Peppol requires one of them.", "Add the buyer's reference or purchase-order number."],
    de: ["Es gibt weder Käuferreferenz noch Bestellreferenz; Peppol verlangt eine davon.", "Ergänzen Sie die Käuferreferenz oder die Bestellnummer."],
    fr: ["Il n'y a ni référence acheteur ni référence de commande ; Peppol exige l'une des deux.", "Ajoutez la référence acheteur ou le numéro de commande."],
  },

  // --- French reform (2026-2027) ---
  "FR-001": {
    en: ["The French seller has no SIREN or SIRET on the invoice; from the 2026-2027 reform it is mandatory.", "Add the seller's SIREN (9 digits) or SIRET (14 digits) as legal registration identifier."],
    de: ["Der französische Verkäufer hat keine SIREN/SIRET auf der Rechnung; ab der Reform 2026-2027 ist sie Pflicht.", "Ergänzen Sie die SIREN (9 Ziffern) oder SIRET (14 Ziffern) des Verkäufers als Registerkennung."],
    fr: ["Le vendeur français n'a pas de SIREN ni de SIRET sur la facture ; il est obligatoire avec la réforme 2026-2027.", "Ajoutez le SIREN (9 chiffres) ou le SIRET (14 chiffres) du vendeur comme identifiant légal."],
  },
  "FR-002": {
    en: ["A SIREN or SIRET has the wrong length or fails its check digit.", "Copy the number again from the company's Kbis or the INSEE register."],
    de: ["Eine SIREN oder SIRET hat die falsche Länge oder eine falsche Prüfziffer.", "Übernehmen Sie die Nummer erneut aus dem Kbis-Auszug oder dem INSEE-Register."],
    fr: ["Un SIREN ou SIRET n'a pas la bonne longueur ou sa clé de contrôle est fausse.", "Recopiez le numéro depuis l'extrait Kbis ou le répertoire SIRENE de l'INSEE."],
  },
  "FR-003": {
    en: ["The SIREN inside the seller's French VAT number differs from the seller's SIREN.", "Check which of the two numbers is wrong; they must belong to the same company."],
    de: ["Die SIREN in der französischen USt-IdNr. des Verkäufers weicht von seiner SIREN ab.", "Prüfen Sie, welche Nummer falsch ist; beide müssen zum selben Unternehmen gehören."],
    fr: ["Le SIREN contenu dans le numéro de TVA du vendeur diffère de son SIREN.", "Vérifiez lequel des deux numéros est faux ; ils doivent désigner la même entreprise."],
  },
  "FR-004": {
    en: ["The French buyer has no SIREN or SIRET, so the platform cannot route the invoice to them.", "Add the buyer's SIREN or SIRET."],
    de: ["Der französische Käufer hat keine SIREN/SIRET; die Plattform kann ihm die Rechnung nicht zustellen.", "Ergänzen Sie die SIREN oder SIRET des Käufers."],
    fr: ["L'acheteur français n'a pas de SIREN ni de SIRET : la plateforme ne peut pas lui acheminer la facture.", "Ajoutez le SIREN ou le SIRET de l'acheteur."],
  },
  "FR-005": {
    en: ["The late-payment penalty rate is not stated, which French law requires (Code de commerce L441-10).", "Add a note with the late-payment penalty rate."],
    de: ["Der Verzugszinssatz ist nicht angegeben; französisches Recht verlangt ihn (Code de commerce L441-10).", "Ergänzen Sie einen Hinweis mit dem Verzugszinssatz."],
    fr: ["Le taux des pénalités de retard n'est pas mentionné, alors que l'article L441-10 du Code de commerce l'exige.", "Ajoutez une mention du taux des pénalités de retard."],
  },
  "FR-006": {
    en: ["The fixed 40 euro recovery indemnity is not mentioned (Code de commerce D441-5).", "Add the mention of the 40 euro fixed recovery indemnity."],
    de: ["Die pauschale Beitreibungsentschädigung von 40 Euro ist nicht erwähnt (Code de commerce D441-5).", "Ergänzen Sie den Hinweis auf die Pauschale von 40 Euro."],
    fr: ["L'indemnité forfaitaire de recouvrement de 40 euros n'est pas mentionnée (art. D441-5 du Code de commerce).", "Ajoutez la mention de l'indemnité forfaitaire de 40 euros pour frais de recouvrement."],
  },
  "FR-007": {
    en: ["The early-payment discount condition (escompte) is not stated (Code de commerce L441-9).", "Add the discount condition, or state that no discount is given for early payment."],
    de: ["Die Skontobedingung (escompte) ist nicht angegeben (Code de commerce L441-9).", "Ergänzen Sie die Skontobedingung oder den Hinweis, dass kein Skonto gewährt wird."],
    fr: ["Les conditions d'escompte ne sont pas mentionnées (art. L441-9 du Code de commerce).", "Ajoutez les conditions d'escompte, ou « pas d'escompte pour paiement anticipé »."],
  },
  "FR-008": {
    en: ["The category of the operation (goods, services or both) is not stated; the reform makes it mandatory.", "Add a note stating whether the invoice covers goods, services or both."],
    de: ["Die Art des Umsatzes (Lieferung, Leistung oder beides) ist nicht angegeben; die Reform macht sie zur Pflicht.", "Ergänzen Sie einen Hinweis, ob Lieferungen, Leistungen oder beides abgerechnet werden."],
    fr: ["La catégorie de l'opération (biens, services ou mixte) n'est pas indiquée ; la réforme la rend obligatoire.", "Ajoutez une mention précisant s'il s'agit de livraisons de biens, de prestations de services ou des deux."],
  },
  "FR-009": {
    en: ["The legal registration ID (BT-30 or BT-47, scheme 0002) is a 14-digit SIRET; the French platform rules (BR-FR-32) accept only the 9-digit SIREN there.", "Give the SIREN, the SIRET's first 9 digits. The establishment's SIRET can go in the party's identifier instead."],
    de: ["Die rechtliche Registrierung (BT-30 oder BT-47, Schema 0002) ist eine 14-stellige SIRET; die französischen Plattformregeln (BR-FR-32) nehmen dort nur die 9-stellige SIREN an.", "Geben Sie die SIREN an, die ersten 9 Ziffern der SIRET. Die SIRET der Niederlassung kann stattdessen als Kennung der Partei stehen."],
    fr: ["L'identifiant légal (BT-30 ou BT-47, schéma 0002) est un SIRET à 14 chiffres ; les règles des plateformes (BR-FR-32) n'y acceptent que le SIREN à 9 chiffres.", "Indiquez le SIREN, soit les 9 premiers chiffres du SIRET. Le SIRET de l'établissement peut figurer à la place dans l'identifiant de la partie."],
  },
  "FR-010": {
    en: ["The document type code (BT-3) is not one France accepts; the French platform rules (BR-FR-04) reject it. Codes such as 326 (partial invoice) or 875 to 877 (construction), which XRechnung allows, are among them.", "Use 380 for an invoice, 381 for a credit note, 386 for a deposit invoice or 384 for a corrected invoice."],
    de: ["Der Rechnungsartcode (BT-3) gehört nicht zu den in Frankreich zulässigen; die französischen Plattformregeln (BR-FR-04) weisen ihn ab. Dazu gehören Codes wie 326 (Teilrechnung) oder 875 bis 877 (Bau), die XRechnung erlaubt.", "Verwenden Sie 380 für eine Rechnung, 381 für eine Gutschrift, 386 für eine Anzahlungsrechnung oder 384 für eine berichtigte Rechnung."],
    fr: ["Le code de type de document (BT-3) ne fait pas partie de ceux que la France accepte ; les règles des plateformes (BR-FR-04) le rejettent. C'est le cas de 326 (facture partielle) ou de 875 à 877 (bâtiment), que XRechnung autorise.", "Utilisez 380 pour une facture, 381 pour un avoir, 386 pour une facture d'acompte ou 384 pour une facture rectificative."],
  },
  "FR-011": {
    en: ["The credit note names the invoice it corrects without that invoice's date; the French platform rules (BR-FR-CO-05) reject it.", "Add the corrected invoice's issue date next to its number (BT-26)."],
    de: ["Die Gutschrift nennt die korrigierte Rechnung ohne deren Datum; die französischen Plattformregeln (BR-FR-CO-05) weisen sie ab.", "Ergänzen Sie neben der Nummer das Datum der korrigierten Rechnung (BT-26)."],
    fr: ["L'avoir cite la facture qu'il corrige sans sa date ; les règles des plateformes (BR-FR-CO-05) le rejettent.", "Ajoutez la date de la facture d'origine à côté de son numéro (BT-26)."],
  },
  "FR-012": {
    en: ["The corrective invoice names no prior invoice; the French platform rules (BR-FR-CO-04) want exactly one, with its date.", "Add the number and date of the invoice this one corrects, or send an ordinary invoice (380)."],
    de: ["Die korrigierte Rechnung nennt keine frühere Rechnung; die französischen Plattformregeln (BR-FR-CO-04) verlangen genau eine, mit Datum.", "Ergänzen Sie Nummer und Datum der berichtigten Rechnung oder senden Sie eine gewöhnliche Rechnung (380)."],
    fr: ["La facture rectificative ne cite aucune facture antérieure ; les règles des plateformes (BR-FR-CO-04) en exigent une seule, avec sa date.", "Ajoutez le numéro et la date de la facture rectifiée, ou envoyez une facture ordinaire (380)."],
  },

  // --- Factur-X / ZUGFeRD PDF envelope ---
  "PDF-001": {
    en: ["The PDF has no PDF/A-3 marker. Many receivers accept it, but Factur-X and ZUGFeRD require PDF/A-3.", "Export the invoice as PDF/A-3 from your software (a note, not blocking)."],
    de: ["Die PDF-Datei trägt keine PDF/A-3-Kennzeichnung. Viele Empfänger nehmen sie an, ZUGFeRD verlangt aber PDF/A-3.", "Exportieren Sie die Rechnung als PDF/A-3 (Hinweis, nicht blockierend)."],
    fr: ["Le PDF ne porte pas de marqueur PDF/A-3. Beaucoup de destinataires l'acceptent, mais Factur-X exige le PDF/A-3.", "Exportez la facture en PDF/A-3 depuis votre logiciel (remarque, non bloquante)."],
  },
  "PDF-002": {
    en: ["The embedded invoice XML has a non-standard file name, so receivers may not find it.", "Name the attachment factur-x.xml (or zugferd-invoice.xml / xrechnung.xml)."],
    de: ["Die eingebettete Rechnungs-XML hat einen unüblichen Dateinamen; Empfänger finden sie eventuell nicht.", "Benennen Sie den Anhang factur-x.xml (bzw. zugferd-invoice.xml oder xrechnung.xml)."],
    fr: ["Le XML de facture intégré porte un nom non standard ; les destinataires risquent de ne pas le trouver.", "Nommez la pièce jointe factur-x.xml (ou zugferd-invoice.xml / xrechnung.xml)."],
  },
  "PDF-003": {
    en: ["The attachment does not declare its relationship to the PDF (AFRelationship).", "Let your PDF tool set AFRelationship to Data or Alternative (a note)."],
    de: ["Der Anhang deklariert seine Beziehung zur PDF nicht (AFRelationship).", "Lassen Sie Ihr PDF-Werkzeug AFRelationship auf Data oder Alternative setzen (Hinweis)."],
    fr: ["La pièce jointe ne déclare pas sa relation avec le PDF (AFRelationship).", "Faites définir AFRelationship à Data ou Alternative par votre outil PDF (remarque)."],
  },
  "PDF-004": {
    en: ["The PDF metadata names a different Factur-X profile than the embedded XML.", "Regenerate the PDF so metadata and XML name the same profile."],
    de: ["Die PDF-Metadaten nennen ein anderes ZUGFeRD-Profil als die eingebettete XML.", "Erzeugen Sie die PDF neu, sodass Metadaten und XML dasselbe Profil nennen."],
    fr: ["Les métadonnées du PDF indiquent un autre profil Factur-X que le XML intégré.", "Régénérez le PDF pour que métadonnées et XML indiquent le même profil."],
  },
  "PDF-005": {
    en: ["The embedded file has no MIME type, which PDF/A-3 expects.", "Let your PDF tool write the MIME type text/xml for the attachment (a note)."],
    de: ["Die eingebettete Datei hat keinen MIME-Typ, den PDF/A-3 erwartet.", "Lassen Sie Ihr PDF-Werkzeug den MIME-Typ text/xml setzen (Hinweis)."],
    fr: ["Le fichier intégré n'a pas de type MIME, attendu par le PDF/A-3.", "Faites écrire le type MIME text/xml par votre outil PDF (remarque)."],
  },
  "PDF-006": {
    en: ["The PDF catalogue does not list the attachment as an associated file (/AF).", "Let your PDF tool add the attachment to the /AF array (a note)."],
    de: ["Der PDF-Katalog führt den Anhang nicht als zugeordnete Datei (/AF).", "Lassen Sie Ihr PDF-Werkzeug den Anhang in das /AF-Array aufnehmen (Hinweis)."],
    fr: ["Le catalogue du PDF ne liste pas la pièce jointe comme fichier associé (/AF).", "Faites ajouter la pièce jointe au tableau /AF par votre outil PDF (remarque)."],
  },

  // --- CII schema (cii-xsd.mjs: the EN 16931 subset of UN/CEFACT D16B, and the Factur-X MINIMUM, BASIC WL and EXTENDED profile schemas) ---
  "CII-001": {
    en: ["The XML has an element the CII schema does not allow at this place, or one element too many. A validator refuses the file before any business rule runs.", "Remove the element named in the detail, or move it to the block where the schema defines it, and export again."],
    de: ["Die XML enthält ein Element, das das CII-Schema an dieser Stelle nicht zulässt, oder ein Element zu viel. Ein Validator (z. B. KoSIT) weist die Datei ab, bevor eine Geschäftsregel geprüft wird.", "Entfernen Sie das in der Meldung genannte Element oder verschieben Sie es in den Block, in dem das Schema es vorsieht, und exportieren Sie erneut."],
    fr: ["Le XML contient un élément que le schéma CII n'autorise pas à cet endroit, ou un élément de trop. Un validateur rejette le fichier avant toute règle métier.", "Supprimez l'élément indiqué dans le détail, ou déplacez-le dans le bloc où le schéma le prévoit, puis exportez de nouveau."],
  },
  "CII-002": {
    en: ["Elements are out of order. The CII schema fixes the order of every element, and a validator rejects a file that breaks it even when every value is right.", "Put the element named in the detail where the schema sequence places it; most invoicing software does this when the file is exported again."],
    de: ["Elemente stehen in der falschen Reihenfolge. Das CII-Schema legt die Reihenfolge jedes Elements fest; ein Validator lehnt die Datei ab, auch wenn alle Werte stimmen.", "Setzen Sie das genannte Element an die Stelle, die die Schema-Reihenfolge vorsieht; ein erneuter Export aus der Rechnungssoftware erledigt das meist."],
    fr: ["Des éléments ne sont pas dans le bon ordre. Le schéma CII fixe l'ordre de chaque élément, et un validateur rejette le fichier même si toutes les valeurs sont justes.", "Placez l'élément indiqué à l'endroit prévu par la séquence du schéma ; un nouvel export depuis le logiciel de facturation le fait en général."],
  },
  "CII-003": {
    en: ["An element the CII schema requires is missing, so the file is not a valid Cross Industry Invoice.", "Add the element named in the detail and export again."],
    de: ["Ein Element, das das CII-Schema vorschreibt, fehlt; die Datei ist keine gültige Cross Industry Invoice.", "Ergänzen Sie das in der Meldung genannte Element und exportieren Sie erneut."],
    fr: ["Un élément obligatoire du schéma CII manque : le fichier n'est pas une Cross Industry Invoice valide.", "Ajoutez l'élément indiqué dans le détail et exportez de nouveau."],
  },
  "CII-004": {
    en: ["A value does not fit its type in the CII schema (a number with a comma, a date or true/false written another way, a code that is too long).", "Correct the value named in the detail: numbers with a decimal point and no thousands separator, Indicator as true or false."],
    de: ["Ein Wert passt nicht zu seinem Typ im CII-Schema (eine Zahl mit Komma, ein Datum oder Wahrheitswert in anderer Schreibweise, ein zu langer Code).", "Korrigieren Sie den genannten Wert: Zahlen mit Dezimalpunkt und ohne Tausendertrennzeichen, Indicator als true oder false."],
    fr: ["Une valeur ne correspond pas à son type dans le schéma CII (un nombre avec une virgule, une date ou un booléen écrit autrement, un code trop long).", "Corrigez la valeur indiquée : nombres avec un point décimal et sans séparateur de milliers, Indicator à true ou false."],
  },
  "CII-005": {
    en: ["An attribute has a value the CII schema does not allow (it fixes the attribute to one value), or the schema does not allow the attribute on that element at all (the Factur-X MINIMUM and BASIC WL schemas drop most of them).", "Set the attribute to the value named in the detail, or leave it out."],
    de: ["Ein Attribut hat einen Wert, den das CII-Schema nicht zulässt (es legt das Attribut auf einen festen Wert), oder das Schema erlaubt das Attribut an diesem Element gar nicht (die Factur-X-Schemata MINIMUM und BASIC WL streichen die meisten).", "Setzen Sie das Attribut auf den in der Meldung genannten Wert oder lassen Sie es weg."],
    fr: ["Un attribut porte une valeur que le schéma CII n'autorise pas (il le fixe à une seule valeur), ou le schéma n'autorise pas cet attribut sur cet élément (les schémas Factur-X MINIMUM et BASIC WL suppriment la plupart).", "Donnez à l'attribut la valeur indiquée dans le détail, ou supprimez-le."],
  },
  "CII-006": {
    en: ["The XML is not well formed: a tag is never closed or closes out of order, which is what a cut-off file looks like.", "Export the file again; if it was edited by hand, close every tag in the order it was opened."],
    de: ["Die XML ist nicht wohlgeformt: Ein Tag wird nie oder in falscher Reihenfolge geschlossen, wie bei einer abgeschnittenen Datei.", "Exportieren Sie die Datei erneut; wurde sie von Hand bearbeitet, schließen Sie jedes Tag in der Reihenfolge, in der es geöffnet wurde."],
    fr: ["Le XML n'est pas bien formé : une balise n'est jamais fermée ou se ferme dans le désordre, comme dans un fichier tronqué.", "Exportez de nouveau le fichier ; s'il a été modifié à la main, fermez chaque balise dans l'ordre d'ouverture."],
  },
  "CII-007": {
    en: ["An element is written in the wrong namespace, for example udt:DateTimeString where the schema wants qdt:DateTimeString (the preceding invoice's date, BT-26). To a validator it is a different element, so the file fails.", "Write the element with the prefix the detail names and declare that namespace on the root element."],
    de: ["Ein Element steht im falschen Namensraum, z. B. udt:DateTimeString statt qdt:DateTimeString (Datum der vorausgegangenen Rechnung, BT-26). Für einen Validator ist das ein anderes Element, die Datei fällt durch.", "Schreiben Sie das Element mit dem in der Meldung genannten Präfix und deklarieren Sie diesen Namensraum im Wurzelelement."],
    fr: ["Un élément est écrit dans le mauvais espace de noms, par exemple udt:DateTimeString au lieu de qdt:DateTimeString (date de la facture antérieure, BT-26). Pour un validateur c'est un autre élément : le fichier est rejeté.", "Écrivez l'élément avec le préfixe indiqué dans le détail et déclarez cet espace de noms sur l'élément racine."],
  },

  // --- Paid-layer rule (pro/rules.mjs) ---
  "PRO-DEC-001": {
    en: ["An amount has more than two decimals. EN 16931 allows at most two (BR-DEC rules), so receivers reject it.", "Round the amount to two decimals[ ({value})]."],
    de: ["Ein Betrag hat mehr als zwei Nachkommastellen. EN 16931 erlaubt höchstens zwei (BR-DEC), Empfänger lehnen ab.", "Runden Sie den Betrag auf zwei Nachkommastellen[ ({value})]."],
    fr: ["Un montant a plus de deux décimales. La norme EN 16931 en autorise deux au plus (règles BR-DEC) : la facture sera rejetée.", "Arrondissez le montant à deux décimales[ ({value})]."],
  },
  "PRO-DATE-001": {
    en: ["A date is not written in the only form the e-invoice schema accepts (YYYY-MM-DD in UBL, YYYYMMDD in CII).", "Rewrite the date in that form; the schema rejects 24.08.2026 or 24/08/2026."],
    de: ["Ein Datum steht nicht in der einzigen Form, die das E-Rechnungs-Schema zulässt (JJJJ-MM-TT in UBL, JJJJMMTT in CII).", "Schreiben Sie das Datum in dieser Form; 24.08.2026 wird vom Schema abgelehnt."],
    fr: ["Une date n'est pas écrite sous la seule forme acceptée par le schéma (AAAA-MM-JJ en UBL, AAAAMMJJ en CII).", "Réécrivez la date sous cette forme ; 24/08/2026 est rejeté par le schéma."],
  },
  "PRO-SUM-001": {
    en: ["A total does not add up exactly to the cent. The official EN 16931 rules (BR-CO) compare exactly, with no rounding tolerance.", "Set the total[ to {value}] or correct the amounts it is made of."],
    de: ["Eine Summe stimmt nicht centgenau. Die offiziellen EN-16931-Regeln (BR-CO) prüfen exakt, ohne Rundungstoleranz.", "Setzen Sie die Summe[ auf {value}] oder korrigieren Sie die Beträge, aus denen sie besteht."],
    fr: ["Un total n'est pas exact au centime près. Les règles officielles EN 16931 (BR-CO) comparent sans tolérance d'arrondi.", "Fixez le total[ à {value}] ou corrigez les montants qui le composent."],
  },
  "PRO-ALW-001": {
    en: ["A document-level allowance or charge has no VAT category, or the invoice has allowances or charges but no allowance or charge total. The official EN 16931 rules (BR-32, BR-37, BR-CO-11, BR-CO-12) reject both.", "Give each allowance and charge the VAT category of the group it belongs to, and state the allowance and charge totals."],
    de: ["Ein Nachlass oder Zuschlag auf Belegebene hat keine Umsatzsteuerkategorie, oder die Rechnung enthält Nachlässe oder Zuschläge, aber keine Summe dafür. Die offiziellen EN-16931-Regeln (BR-32, BR-37, BR-CO-11, BR-CO-12) weisen beides zurück.", "Geben Sie jedem Nachlass und Zuschlag die Umsatzsteuerkategorie seiner Gruppe und tragen Sie die Summe der Nachlässe und Zuschläge ein."],
    fr: ["Une remise ou une charge au niveau du document n'a pas de catégorie de TVA, ou la facture contient des remises ou des charges sans leur total. Les règles officielles EN 16931 (BR-32, BR-37, BR-CO-11, BR-CO-12) rejettent les deux cas.", "Donnez à chaque remise et charge la catégorie de TVA de son groupe et indiquez le total des remises et des charges."],
  },
  "PRO-DE-001": {
    en: ["This ZUGFeRD / Factur-X profile (MINIMUM or BASIC WL) does not count as an e-invoice in Germany: the BMF accepts XRechnung and ZUGFeRD from 2.0.1 except these two profiles.", "Export the invoice in the EN 16931 (COMFORT), EXTENDED or XRECHNUNG profile, or as an XRechnung."],
    de: ["Dieses ZUGFeRD-/Factur-X-Profil (MINIMUM oder BASIC WL) gilt in Deutschland nicht als E-Rechnung: Das BMF erkennt XRechnung und ZUGFeRD ab 2.0.1 an, mit Ausnahme dieser beiden Profile.", "Erzeugen Sie die Rechnung im Profil EN 16931 (COMFORT), EXTENDED oder XRECHNUNG oder als XRechnung."],
    fr: ["Ce profil ZUGFeRD / Factur-X (MINIMUM ou BASIC WL) ne compte pas comme facture électronique en Allemagne : le BMF admet XRechnung et ZUGFeRD à partir de la version 2.0.1, sauf ces deux profils.", "Générez la facture au profil EN 16931 (COMFORT), EXTENDED ou XRECHNUNG, ou en XRechnung."],
  },
  "PRO-CUR-001": {
    en: ["The document currency code is missing, so the file cannot be read as an invoice.", "Add the invoice currency code, for example EUR."],
    de: ["Der Währungscode der Rechnung fehlt; die Datei lässt sich nicht als Rechnung lesen.", "Ergänzen Sie den Währungscode, z. B. EUR."],
    fr: ["Le code devise du document manque ; le fichier ne peut pas être lu comme une facture.", "Ajoutez le code devise de la facture, par exemple EUR."],
  },
  // --- Poland, KSeF FA(3): PL-nnn (explain-catalog-ksef.mjs) ---
  ...KSEF_TEMPLATES,
};

for (const [id, pair] of Object.entries(NL_TEXTS)) {
  const t = TEMPLATES[id];
  if (!t) throw new Error(`explain-catalog-nl.mjs: no template ${id}`);
  t.nl = pair;
}

const PARTY = {
  en: { supplier: "supplier", customer: "customer", seller: "seller", buyer: "buyer" },
  de: { supplier: "Lieferanten", customer: "Kunden", seller: "Verkäufer", buyer: "Käufer" },
  fr: { supplier: "fournisseur", customer: "client", seller: "vendeur", buyer: "acheteur" },
  nl: { supplier: "leverancier", customer: "klant", seller: "verkoper", buyer: "koper" },
  pl: { supplier: "dostawcy", customer: "klienta", seller: "sprzedawcy", buyer: "nabywcy" },
};
// German genitive in the templates appends "s" to the bracketed noun; the word list above already
// carries the genitive form, so the template's trailing "s" is dropped for these (see fill()).

/** @param {{ message?: string, fix?: string }} finding */
/**
 * A rule whose finding comes in a non-blocking form says something else at that severity:
 * INV-038 as a warning is a VAT row within EN 16931's BR-CO-17 margin (breakdown.mjs), which
 * needs no change, so it must not get the "does not add up" text (2026-11-27).
 * @type {Record<string, Record<string, Template>>}
 */
export const SEVERITY_TEMPLATES = {
  "INV-038": {
    warning: {
      en: ["VAT breakdown row[ {n}] is less than one currency unit off the taxable amount times the rate. EN 16931 (BR-CO-17) allows that margin, usually VAT rounded per line, and receivers' validators accept it.", "No change is needed. If a receiver checks VAT per rate to the cent, set that row's VAT[ to {value}]."],
      de: ["Steuerzeile[ {n}] weicht um weniger als eine Währungseinheit von Bemessungsgrundlage mal Satz ab. EN 16931 (BR-CO-17) lässt diese Toleranz zu, meist durch Rundung je Position, und die Prüfprogramme der Empfänger akzeptieren das.", "Keine Änderung nötig. Prüft ein Empfänger die Steuer je Satz centgenau, setzen Sie den Steuerbetrag dieser Zeile[ auf {value}]."],
      fr: ["La ligne de ventilation TVA[ {n}] s'écarte de moins d'une unité monétaire de la base multipliée par le taux. La norme EN 16931 (BR-CO-17) admet cette marge, le plus souvent due à une TVA arrondie par ligne, et les validateurs des destinataires l'acceptent.", "Aucune modification n'est nécessaire. Si un destinataire contrôle la TVA par taux au centime près, fixez la TVA de cette ligne[ à {value}]."],
    },
  },
};

export function extractParams(finding) {
  const message = String(finding.message ?? "");
  const fix = String(finding.fix ?? "");
  /** @type {Record<string, string>} */
  const params = {};
  const n = /\b(?:line|row)\s+(\d+)/i.exec(message);
  if (n) params.n = n[1];
  const value = /\bto (-?\d[\d.,]*\d|-?\d)\b/.exec(fix);
  if (value) params.value = value[1];
  const party = /^(Supplier|Customer|Seller|Buyer)\b/.exec(message);
  if (party) params.party = party[1].toLowerCase();
  return params;
}

/**
 * Fill a template: replace {key}; drop a [segment] whose placeholder has no value.
 * @param {string} text @param {Record<string, string>} params @param {Lang} lang
 */
export function fill(text, params, lang) {
  /** @param {string} key */
  const valueOf = (key) => {
    const v = params[key];
    if (v === undefined) return undefined;
    if (key === "party") return PARTY[lang][/** @type {keyof typeof PARTY.en} */ (v)];
    return v;
  };
  const withSegments = text.replace(/\[([^\]]*)\]/g, (_, seg) => {
    const keys = [...seg.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    return keys.every((k) => valueOf(k) !== undefined) ? seg : "";
  });
  return withSegments
    .replace(/\{party\}s/g, () => valueOf("party") ?? "")
    .replace(/\{(\w+)\}/g, (_, k) => valueOf(k) ?? "")
    .replace(/ {2,}/g, " ")
    .replace(/ ([.,;:])/g, "$1");
}

export const LANGS = /** @type {const} */ (["de", "fr", "en", "nl", "pl"]);

/** @param {unknown} value @returns {Lang} */
export function normaliseLang(value) {
  const v = String(value ?? "").toLowerCase().slice(0, 2);
  return v === "de" || v === "fr" || v === "nl" || v === "pl" ? v : "en";
}
