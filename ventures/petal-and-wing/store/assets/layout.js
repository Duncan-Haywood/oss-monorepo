// Petal & Wing: shared header, nav and footer for every store page.
//
// Load as an ES module: <script type="module" src="assets/layout.js"></script>.
// On DOMContentLoaded it injects the header (wordmark, nav, cart count) at the
// top of <body> and the footer (disclaimer, privacy line, links, usage
// opt-out) at the end, marks the current page with aria-current="page", and
// counts one anonymous local page view (see usage.js).
//
// Pages may set <body data-page="shop"> to choose the current nav item; by
// default it comes from the file name in the URL. A page that changes the
// cart calls refreshCartCount() or dispatches a 'pw:cart' event on window.
//
// All text here is fixed copy; nothing from the catalogue or the visitor is
// written as HTML.

import { STORAGE_KEY as CART_KEY, loadLines, countUnits } from '../lib/cart.mjs';
import * as usage from './usage.js';

export const WORDMARK = 'Petal & Wing';

export const DISCLAIMER =
  'Not professional tailoring, legal or financial advice. Prices and lead times are planning estimates until confirmed in writing.';

export const PRIVACY_LINE =
  'This store is local-first: your cart, measurements and profile stay in this browser (localStorage) until you send an order.';

export const NAV = [
  { key: 'jewelry', label: 'Jewelry', href: 'index.html', also: ['', 'jewelry.html', 'jewel.html'] },
  { key: 'shop', label: 'Clothing', href: 'clothing.html', also: ['shop.html', 'product.html'] },
  { key: 'wardrobe', label: 'Plan a wardrobe', href: 'plan.html', also: ['wardrobe.html'] },
  { key: 'measure', label: 'Measure', href: 'measure.html' },
  { key: 'how', label: 'How it works', href: 'how-it-works.html' },
  { key: 'pricing', label: 'Pricing', href: 'pricing.html' },
  { key: 'lookbook', label: 'Lookbook', href: 'lookbook.html' },
  { key: 'cart', label: 'Cart', href: 'cart.html' },
];

export const FOOTER_LINKS = [
  { label: 'Our story', href: 'story.html' },
  { label: 'FAQ', href: 'faq.html' },
  { label: 'Terms', href: 'terms.html' },
  { label: 'Privacy', href: 'privacy.html' },
];

/** Escape text for HTML (used only on our own fixed copy, as a belt and braces). */
/**
 * The store's one HTML sink. Every caller passes markup built from esc()-escaped
 * text (or SVG already run through images.mjs sanitizeSvg), so this is the line
 * to audit. DOMParser leaves any <script> inert, as innerHTML does; the parsed
 * nodes replace el's children.
 */
export function setHTML(el, html) {
  if (!el) return;
  const doc = new DOMParser().parseFromString(`<body>${String(html ?? '')}</body>`, 'text/html');
  el.replaceChildren(...doc.body.childNodes);
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** The nav key for a page: data-page wins, else the URL's file name. '' when none matches. */
export function currentKey(pathname = '', dataPage = '') {
  const dp = String(dataPage || '').trim().toLowerCase();
  if (dp && NAV.some((n) => n.key === dp)) return dp;
  const file = String(pathname || '').split(/[?#]/)[0].split('/').pop().toLowerCase();
  const base = file.endsWith('.html') ? file : file ? `${file}.html` : '';
  for (const n of NAV) {
    if (n.href === base || (n.also || []).includes(base) || (n.also || []).includes(file)) return n.key;
  }
  return '';
}

/** Units in the stored cart; 0 when storage is missing or blocked. */
export function cartCount(storage) {
  try { return countUnits(loadLines(storage)); } catch { return 0; }
}

export function headerHTML(current = '', count = 0) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const items = NAV.map((item) => {
    const cur = item.key === current ? ' aria-current="page"' : '';
    const badge = item.key === 'cart'
      ? ` <span class="pw-cart-count" data-pw-cart-count aria-label="${n} item${n === 1 ? '' : 's'} in cart">${n}</span>`
      : '';
    return `<li><a href="${esc(item.href)}"${cur}>${esc(item.label)}${badge}</a></li>`;
  }).join('');
  return `<a class="pw-skip" href="#main">Skip to content</a>
<div class="pw-bar">
  <a class="pw-wordmark" href="index.html">${esc(WORDMARK)}</a>
  <button type="button" class="pw-menu" aria-expanded="false" aria-controls="pw-nav">Menu</button>
</div>
<nav id="pw-nav" class="pw-nav" aria-label="Main"><ul>${items}</ul></nav>`;
}

export function footerHTML(usageOn = true, usageBlocked = false) {
  const links = FOOTER_LINKS.map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join(' · ');
  const usageText = usageBlocked
    ? 'Anonymous usage counts are off (your browser asks not to be tracked).'
    : usageOn
      ? 'Anonymous usage counts are on, kept only in this browser.'
      : 'Anonymous usage counts are off.';
  const toggle = usageBlocked
    ? ''
    : ` <button type="button" class="pw-usage-toggle" data-pw-usage>${usageOn ? 'Turn off' : 'Turn on'}</button>`;
  return `<p class="pw-disclaimer"><strong>Disclaimer.</strong> ${esc(DISCLAIMER)}</p>
<p class="pw-privacy">${esc(PRIVACY_LINE)}</p>
<p class="pw-links">${links} · <a href="privacy.html#usage">Usage opt-out</a></p>
<p class="pw-usage" id="pw-usage"><span data-pw-usage-text>${esc(usageText)}</span>${toggle}</p>
<p class="pw-copy">© ${new Date().getFullYear()} ${esc(WORDMARK)}. Made-to-order pieces; alterations for fit included.</p>`;
}

const STYLE = `
.pw-skip{position:absolute;left:-9999px}.pw-skip:focus{left:16px;top:8px;z-index:10;background:var(--surface,#fff);color:var(--ink,#1a1a1a);padding:6px 10px}
.pw-header{border-bottom:1px solid var(--line,#e4dfd8);background:var(--surface,#fff);color:var(--ink,#1a1a1a);padding:10px 16px;font-family:system-ui,sans-serif}
.pw-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;max-width:1200px;margin:0 auto}
.pw-wordmark{font:600 21px/1.2 Georgia,'Times New Roman',serif;letter-spacing:.02em;color:var(--ink,#1a1a1a);text-decoration:none}
.pw-menu{display:none;border:1px solid var(--line,#e4dfd8);background:transparent;color:var(--ink,#1a1a1a);border-radius:999px;padding:6px 14px;font:14px system-ui,sans-serif;cursor:pointer}
.pw-nav{max-width:1200px;margin:6px auto 0}
.pw-nav ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:2px 4px}
.pw-nav a{display:inline-block;padding:6px 10px;border-radius:999px;color:var(--muted,#776a72);text-decoration:none;font-size:14px}
.pw-nav a:hover{color:var(--ink,#1a1a1a);background:var(--accent-soft,#f6e4ea)}
.pw-nav a[aria-current=page]{color:var(--accent-soft-ink,#4f1f44);background:var(--accent-soft,#f6e4ea);font-weight:600}
.pw-cart-count{display:inline-block;min-width:1.5em;padding:0 5px;border-radius:999px;background:var(--accent,#6b2f5c);color:var(--accent-ink,#fff);font-size:12px;text-align:center}
.pw-footer{border-top:1px solid var(--line,#e4dfd8);margin-top:40px;padding:20px 16px 28px;color:var(--muted,#776a72);font:13px/1.5 system-ui,sans-serif}
.pw-footer>*{max-width:1200px;margin:6px auto}
.pw-footer a{color:var(--ink,#1a1a1a)}
.pw-disclaimer{color:var(--ink,#1a1a1a)}
.pw-usage-toggle{border:1px solid var(--line,#e4dfd8);background:transparent;color:var(--ink,#1a1a1a);border-radius:999px;padding:2px 10px;font:12px system-ui,sans-serif;cursor:pointer;margin-left:4px}
@media (max-width:720px){
  .pw-menu{display:inline-block}
  .pw-nav{display:none}
  .pw-header.pw-open .pw-nav{display:block}
  .pw-nav ul{flex-direction:column}
  .pw-nav a{display:block;padding:10px 12px}
}`;

function storageOrNull() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

/** Re-read the cart and update the nav badge. */
export function refreshCartCount(doc = globalThis.document) {
  if (!doc) return;
  const n = cartCount(storageOrNull());
  for (const el of doc.querySelectorAll('[data-pw-cart-count]')) {
    el.textContent = String(n);
    el.setAttribute('aria-label', `${n} item${n === 1 ? '' : 's'} in cart`);
  }
}

function renderUsage(footer) {
  const blocked = usage.browserOptedOut();
  const on = usage.isEnabled();
  footer.querySelector('#pw-usage').outerHTML =
    footerHTML(on, blocked).match(/<p class="pw-usage"[\s\S]*?<\/p>/)[0];
  wireUsage(footer);
}

function wireUsage(footer) {
  const btn = footer.querySelector('[data-pw-usage]');
  if (!btn) return;
  btn.addEventListener('click', () => {
    usage.setEnabled(!usage.isEnabled());
    renderUsage(footer);
  });
}

/** Inject header and footer into `doc`. Safe to call once per page. */
export function mount(doc = globalThis.document) {
  if (!doc || !doc.body || doc.querySelector('.pw-header')) return;

  if (!doc.getElementById('pw-layout-style')) {
    const style = doc.createElement('style');
    style.id = 'pw-layout-style';
    style.textContent = STYLE;
    doc.head.appendChild(style);
  }

  const current = currentKey(globalThis.location?.pathname || '', doc.body.dataset.page);
  const header = doc.createElement('header');
  header.className = 'pw-header';
  setHTML(header, headerHTML(current, cartCount(storageOrNull())));
  doc.body.prepend(header);

  const main = doc.querySelector('main');
  if (main && !main.id) main.id = 'main';

  const menu = header.querySelector('.pw-menu');
  menu.addEventListener('click', () => {
    const open = header.classList.toggle('pw-open');
    menu.setAttribute('aria-expanded', String(open));
  });

  const footer = doc.createElement('footer');
  footer.className = 'pw-footer';
  setHTML(footer, footerHTML(usage.isEnabled(), usage.browserOptedOut()));
  // Each page carries the no-warranty clause in its static HTML (so it is
  // there without JavaScript and for the site's clause check); move it into
  // the footer in place of the script-rendered disclaimer.
  const legal = doc.getElementById('pw-static-legal');
  if (legal) {
    const dup = footer.querySelector('.pw-disclaimer');
    if (dup) dup.remove();
    footer.prepend(legal);
  }
  doc.body.appendChild(footer);
  wireUsage(footer);

  globalThis.addEventListener?.('storage', (e) => { if (!e.key || e.key === CART_KEY) refreshCartCount(doc); });
  globalThis.addEventListener?.('pw:cart', () => refreshCartCount(doc));

  usage.count(`page_view:${current || 'other'}`);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mount());
  else mount(); // module scripts can run after DOMContentLoaded has fired
}
