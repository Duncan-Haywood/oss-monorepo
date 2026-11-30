// The one English line that tells a reader of a free page that a paid edition is coming, and where
// to ask for early access. Generated pages import it; hand-written pages carry it verbatim, and
// paid-edition.test.mjs checks both. The wording follows the industry page
// (platform/pages/industry-e-invoicing.mjs): in development, not on sale, no price promised.
export const PAID_EDITION_NOTE =
  '<p class="note paid-edition">A paid edition is in development: each failed rule explained in plain German, French, Dutch or English, a safely corrected file that lists every change, and a workspace for accountants with many clients. Nothing is on sale yet and there is no price to promise. <a href="https://marisstella.app/industries/eu-e-invoicing/">Ask for early access</a>.</p>';

// English pages whose readers are the paid edition's buyers (German, French, Belgian and Polish
// senders, their accountants, people comparing tools). Pages for other countries stay without it:
// a link that does not fit the reader reads as an ad.
export const PAGES_WITH_NOTE = [
  "audit-pack-for-accountants.html",
  "vs-avalara.html",
  "what-does-this-e-invoice-error-code-mean.html",
  "how-do-you-calculate-a-mixed-vat-rate-tax-breakdown.html",
  "e-invoicing-deadlines-2027.html",
  "peppol-bis-3-1-0-readiness.html",
  "br-fr-error-codes.html",
  "germany-e-invoice-mandate.html",
  "france-e-invoice-mandate.html",
  "belgium-e-invoice-mandate.html",
  "poland-ksef-e-invoice-mandate.html",
];
