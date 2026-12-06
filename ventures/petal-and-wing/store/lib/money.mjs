// Petal & Wing: the store's display currency.
//
// Everything is costed and stored in US dollars (the apparel environments
// and jewelry/costs.json are in USD, and order files keep USD). For the UK
// launch the store shows pounds: config.json sets `currency: "GBP"` and a
// planning exchange rate `gbpPerUsd`. Pages call setDisplay(config) once the
// config has loaded; until then (and in Node tests) money shows in dollars.
// Prices remain planning estimates until a maker quotes in writing.

import { toGbp } from './uk.mjs';

let display = { currency: 'USD', rate: 1 };

/** Choose the display currency from store config ({currency, gbpPerUsd}). */
export function setDisplay(config = {}) {
  const r = Number(config && config.gbpPerUsd);
  display = config && config.currency === 'GBP' && Number.isFinite(r) && r > 0
    ? { currency: 'GBP', rate: r }
    : { currency: 'USD', rate: 1 };
  return display;
}

/** The current display currency ('USD' | 'GBP'). */
export const displayCurrency = () => display.currency;

/** Whole-unit money in the display currency: "$1,234", "£975", "−£12". */
export function money(usd) {
  const n = Number(usd) || 0;
  const neg = n < 0;
  const abs = Math.abs(n);
  const v = display.currency === 'GBP' ? toGbp(abs, display.rate) : Math.round(abs);
  const sym = display.currency === 'GBP' ? '£' : '$';
  return `${neg ? '−' : ''}${sym}${v.toLocaleString('en-US')}`;
}

/** The same amount in the other currency, for a small "about $X" hint, or ''. */
export function moneyHint(usd) {
  if (display.currency !== 'GBP') return '';
  return `about $${Math.round(Number(usd) || 0).toLocaleString('en-US')}`;
}
