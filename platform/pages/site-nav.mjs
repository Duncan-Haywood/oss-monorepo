// The one site header, defined once.
//
// The published site grew from one hub into a hub, a dozen category pages,
// About, /compare/, /guides/, /research/ (a separate Python builder with its own
// brand), /engineering/, /dev/, /dev/analyses/, /deploy/ and ~1,300 venture
// pages. Each renderer drew its own way home, or none: /deploy/ had no link
// back at all, /dev/ said "← Home", research said "Tools", venture pages said
// "← All N free tools". A visitor could not tell these were one site, and from
// most of them could not reach the others.
//
// Every renderer now takes its header from `renderSiteHeader` here, and the
// Python research builder takes the same markup from the file
// `writeResearchChrome` writes (see research/_homepage/build.py). The nav items
// are `SITE_NAV` and nowhere else; build.test.mjs checks that every page type
// carries exactly these links.
//
// Two stylesheets carry the header's rules, both built from `SITE_HEADER_CSS`:
//   * `pf-site.css` — site-owned pages. Adds the site palette (light and dark).
//   * `pf-chrome.css` — venture pages. No palette at all: the header inherits
//     its colours from the venture, which is the rule the venture chrome has
//     always followed (see CHROME_CSS in build.mjs).

import { promises as fs } from 'node:fs';
import path from 'node:path';

import { REFLOW_CSS } from './reflow.mjs';
import { FIGURE_COLUMNS_CSS } from './figure-columns.mjs';
import { markSvg } from './sharecard.mjs';

export const SITE_NAME = 'Maris Stella Labs';

/**
 * The header's logo: the compass-star mark (`sharecard.mjs`'s `markSvg`, the
 * same drawing as the tab icon and the share cards) as a CSS background, so
 * the header needs no image request. It used to be a teal-to-indigo gradient
 * square; the navy-and-gold mark is the brand the company's LinkedIn page set
 * (2026-10-31). It reads on both the light and the dark palette.
 */
export const MARK_BG = `url("data:image/svg+xml,${encodeURIComponent(markSvg(40))}") center/100% no-repeat`;

/** Longest `<title>` a search result shows before cutting it off. */
export const TITLE_BUDGET = 70;

/**
 * A page's `<title>`: "title | site name" when both fit a results page, else the
 * title alone, so the words that tell a searcher what the page is are never the
 * ones cut. Comparison pages ("X alternatives: 2 free tools ...") and audience
 * hubs ran to 120 characters with the suffix.
 */
export function siteTitle(title) {
  const full = `${title} | ${SITE_NAME}`;
  return full.length <= TITLE_BUDGET ? full : title;
}
export const REPO_URL = 'https://github.com/Duncan-Haywood/oss-monorepo';
export const SITE_STYLE_FILE = 'pf-site.css';

/**
 * The two ways to support the work, the same pair `.github/FUNDING.yml`
 * declares. Defined here, beside the shared footer that carries them, so the
 * day an account changes there is one place to edit.
 */
export const SPONSORS_URL = 'https://github.com/sponsors/Duncan-Haywood';
export const BUY_ME_A_COFFEE_URL = 'https://buymeacoffee.com/duncanhaywood';

/**
 * The one-sentence support line every page's footer carries.
 *
 * `PRODUCT_PLAYBOOK.md` §6: a donation prompt lives in the footer, "nowhere a
 * user has to pass through", and never in front of a feature. It says the ask
 * changes nothing because that is true: declining costs no functionality.
 */
export function sponsorsNote() {
  return `Free, and staying free. If one of these saved you time or money, you can <a href="${SPONSORS_URL}">sponsor on GitHub</a> or <a href="${BUY_ME_A_COFFEE_URL}">buy me a coffee</a>. Either is optional and changes nothing about what these tools do.`;
}

/** The primary navigation, in order. `href` is relative to the site root. */
export const SITE_NAV = Object.freeze([
  // The company's products first, then the industries they serve (owner,
  // 2026-11-24: the site moves to "a for profit marketing style for portfolio
  // of software and hardware products targeted to lots of specific smbs").
  // Both pages are products.mjs; the lines themselves are business.mjs.
  //
  // Header room goes to what a paying customer needs (owner, 2026-11-25:
  // "demote some of the passion projects and move more towards the paid
  // product track with dev resource and website real estate"). Research,
  // Stories and Self-host left the header that day; each keeps its pages and
  // its link in the footer (renderSiteFooterNav below), and a page in one of
  // those sections still passes its id as `current`, which simply marks no tab.
  Object.freeze({ id: 'products', label: 'Products', href: 'products/' }),
  Object.freeze({ id: 'industries', label: 'Industries', href: 'industries/' }),
  Object.freeze({ id: 'tools', label: 'Tools', href: 'c/' }),
  // The reading side is one item, Blog (owner, 2026-11-24: "move more of the
  // blog stuff to consolidated"; Stories moved to the footer 2026-11-25). Podcast and
  // Updates were top-level tabs of their own (owner, 2026-10-21); they now sit
  // under Blog (the blog index links both, and their pages mark Blog current)
  // and stay in the footer's "Read" group.
  Object.freeze({ id: 'writing', label: 'Blog', href: 'writing/' }),
  Object.freeze({ id: 'ask', label: 'Ask', href: 'ask/' }),
  // Anyone may ask for a tool, product or feature to be built (owner,
  // 2026-11-02: "on the top tab. request a tool product or feature"). The
  // page is the open custom development queue (build.mjs, CUSTOM_DEV_PATH).
  // Labelled for businesses since 2026-11-02 (owner: "advertise to businesses
  // more", "describe your problem and it gets built").
  Object.freeze({ id: 'request', label: 'Get it built', href: 'custom-development/' }),
  Object.freeze({ id: 'about', label: 'About', href: 'about/' }),
]);

/** Where the full-catalogue search lives: the hub's search box. */
export const SEARCH_ANCHOR = 'search';

/**
 * Root-level directories publish-branch.sh writes after build.mjs and
 * check.mjs have run (platform/deploy/, platform/devstats/ and
 * platform/devlog/). Each of those builders adds this header itself.
 */
export const LATE_NAV_DIRS = Object.freeze(['deploy', 'dev']);

export const HEADER_MARKER = 'data-pfs-head';

const esc = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * A middle crumb longer than this many characters may shrink, with an ellipsis, on a phone so the
 * page's own name fits (see `.pfs-mid` below). A shorter one ("Tools", "Research") keeps its width:
 * a 4.5em floor on it would stretch it and leave a gap before the separator.
 */
export const MID_CRUMB_CHARS = 12;

/**
 * The header markup.
 *
 * List-free, and form-free where it lands inside someone else's page: a
 * venture script that reads `document.querySelector('form')`, `ul li` or every
 * `input` on its page must still find its own markup first, so on venture
 * pages the search entry is a link (`search: 'link'`) and the items are plain
 * anchors.
 *
 * One `<nav>` element and no nested one: rates.mjs and jobs.mjs anchor their
 * bars after the first `</nav>` following the venture chrome's opening tag.
 *
 * @param {object} o
 * @param {string} o.toRoot   relative path from the page to the site root ('', '../', …)
 * @param {string} [o.current] SITE_NAV id of the section this page belongs to, or 'home'
 * @param {true|'link'|'narrow'|false} [o.search] the compact search form (a
 *   pill link below 1080px), the pill link at every width, the pill link below
 *   1080px only, or nothing. Default: the form; on the hub, 'narrow', because
 *   the hub's own search box is in view on a wide screen but sits about 700px
 *   down on a phone, below the fold.
 * @param {Array<{href?: string, label: string, mid?: boolean, echo?: boolean}>} [o.crumbs] breadcrumb trail after "Home"; `mid`
 *   says whether a linked middle crumb may shrink on a phone (default: its label is over MID_CRUMB_CHARS); `echo` on the
 *   last crumb says the page's `h1` repeats it word for word, so a phone hides it and gives the trail's width to the parents
 * @param {string} [o.extraClass] extra classes (the venture chrome adds its marker)
 */
export function renderSiteHeader({ toRoot = '', current = '', search, crumbs = [], extraClass = '' } = {}) {
  const root = toRoot || './';
  const mode = search ?? (current === 'home' ? 'narrow' : true);
  const items = SITE_NAV.map(
    (item) =>
      `<a data-pfs-nav="${item.id}" href="${esc(`${toRoot}${item.href}`)}"${
        item.id === current ? ' aria-current="page"' : ''
      }>${esc(item.label)}</a>`,
  ).join('');
  const link = `<a class="pfs-searchlink${mode === 'link' ? ' pfs-always' : ''}" href="${esc(`${root}#${SEARCH_ANCHOR}`)}">Search</a>`;
  // A GET form on wide screens (the hub reads ?q=), a plain link on a phone,
  // where an input in the header would cost a whole row.
  const searchHtml =
    mode === true
      ? `<form class="pfs-search" action="${esc(root)}" method="get" role="search"><label class="pfs-vh" for="pfs-q">Search all tools and research</label><input id="pfs-q" name="q" type="search" placeholder="Search" autocomplete="off"><button type="submit"><span class="pfs-vh">Search</span></button></form>${link}`
      : mode === 'link' || mode === 'narrow'
        ? link
        : '';
  // On a phone the trail goes when it only repeats what is already on screen: every link in it is
  // "Home" or the current section's own tab, and the last crumb is the page the h1 names. On an
  // audience page ("Tools › For homeowners") that row was 27px of a 106px header at 320 wide.
  const tabHref = SITE_NAV.find((item) => item.id === current)?.href;
  const tabUrl = tabHref === undefined ? null : `${toRoot}${tabHref}`;
  const redundant = crumbs.every((c, i) => i === crumbs.length - 1 || !c.href || c.href === tabUrl);
  const crumbHtml = crumbs.length
    ? `<span class="pfs-crumbs${redundant ? ' pfs-dup' : ''}" role="group" aria-label="Breadcrumb"><a href="${esc(root)}" data-pf-to="hub">Home</a>${crumbs
        .map((c, i) =>
          c.href && i < crumbs.length - 1
            ? `<span class="pfs-sep" aria-hidden="true">›</span><a href="${esc(c.href)}"${
                (c.mid ?? [...c.label].length > MID_CRUMB_CHARS) ? ' class="pfs-mid"' : ''
              }>${esc(c.label)}</a>`
            : c.echo
              ? `<span class="pfs-sep pfs-echo" aria-hidden="true">›</span><span aria-current="page" class="pfs-echo">${esc(c.label)}</span>`
              : `<span class="pfs-sep" aria-hidden="true">›</span><span aria-current="page">${esc(c.label)}</span>`,
        )
        .join('')}</span>`
    : '';
  // The stylesheet selects on the data attribute, not a class: rates.mjs and
  // jobs.mjs find the venture chrome by its exact opening tag,
  // `<nav class="pf-chrome pf-chrome-top"`, so a venture page's header carries
  // that class attribute and nothing added to it.
  return `<nav class="${extraClass || 'pfs-head'}" aria-label="Site" ${HEADER_MARKER}><span class="pfs-bar"><a class="pfs-brand" href="${esc(root)}" data-pf-to="hub"><span class="pfs-mark" aria-hidden="true"></span>${esc(SITE_NAME)}</a><span class="pfs-nav">${items}</span>${searchHtml}</span>${crumbHtml}</nav>`;
}

/**
 * The shared footer link row for site-owned pages. Each page keeps its own
 * disclaimer above it; this is the "where else can I go" half, plus the
 * support line, so every page that carries the row carries that too.
 */
export function renderSiteFooterNav({ toRoot = '' } = {}) {
  // Four labelled groups rather than one run of 24 links (2026-11-19,
  // polish-2026-11-19-footer-trim.md): on a phone the old two-column grid
  // read as an unsorted list, and four labels wrapped onto a second line.
  // Every href is unchanged; four labels got shorter so each fits one line
  // in a 165 px phone column. `pfs-foot` stays on the container because
  // the band's CSS selects `footer:has(.pfs-foot)`.
  const groups = [
    ['Tools', [
      ['c/', 'All tools by category'],
      ['guides/', 'Guides'],
      ['compare/', 'Comparisons'],
      ['deploy/', 'Deploy your own copy'],
      ['lab/', 'Lab'],
    ]],
    ['Read', [
      ['research/', 'Research'],
      ['writing/', 'Blog'],
      ['writing/podcast/', 'Podcast'],
      ['stories/', 'Stories'],
      ['updates/', 'Updates &amp; roadmap'],
      ['changelog/', 'Changelog'],
    ]],
    ['Project', [
      ['about/', 'About &amp; press kit'],
      ['privacy/', 'Privacy Policy'],
      ['terms/', 'Terms of Use'],
      ['cookies/', 'Cookie Policy'],
      ['pricing/', 'Pricing'],
      ['refunds/', 'Refund Policy'],
      ['feedback/', 'Report a problem'],
      ['custom-development/', 'Custom development'],
      ['hardware/', 'Hardware designs'],
      ['queue/', 'Work queue'],
      ['engineering/', 'Engineering status'],
      ['dev/', 'Development dashboard'],
      ['dev/daily/', 'Daily brief'],
      [REPO_URL, 'Source on GitHub'],
    ]],
    ['For machines', [
      ['catalog.json', 'catalog.json'],
      ['llms.txt', 'llms.txt'],
      ['sitemap.xml', 'Sitemap'],
      ['feed.xml', 'New tools feed'],
      ['changelog/feed.xml', 'Changelog feed'],
    ]],
  ];
  const href = (h) => (/^https?:/.test(h) ? h : `${toRoot}${h}`);
  const cols = groups
    .map(([title, links]) => `<div class="pfs-col"><h2>${title}</h2><ul>${links
      .map(([h, label]) => `<li><a href="${esc(href(h))}">${label}</a></li>`)
      .join('')}</ul></div>`)
    .join('');
  return `<p class="pfs-support">${sponsorsNote()}</p><nav class="pfs-foot" aria-label="Site links">${cols}</nav><p class="pfs-foot pfs-credit">A ${esc(SITE_NAME)} project. Tools FSL-1.1-MIT, research MIT.</p>`;
}

/**
 * Layout rules for the header, shared by both stylesheets. Deliberately free of
 * literal colours, opacity and `prefers-color-scheme`: on a venture page every
 * colour falls back to the host's own (`inherit`, or a neutral grey at low
 * alpha), and `pf-site.css` supplies the site palette through `--pfs-*`. Every
 * rule is scoped under `[data-pfs-head]` or a `.pfs-*` class and resets what a venture's own `nav` and `a`
 * rules might otherwise bleed into it.
 */
export const SITE_HEADER_CSS = `
[data-pfs-head]{display:block;position:static;float:none;width:auto;max-width:none;height:auto;margin:0;padding:0;
  border:0;border-bottom:1px solid var(--pfs-line,rgba(128,128,128,.34));box-shadow:none;border-radius:0;
  font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-size:15px;font-weight:400;line-height:1.4;
  letter-spacing:normal;text-transform:none;text-align:left;
  color:var(--pfs-ink,inherit);background:var(--pfs-head-bg,rgba(128,128,128,.07))}
[data-pfs-head] *{box-sizing:border-box}
[data-pfs-head] a{color:inherit;text-decoration:none;background:none;border-radius:0;padding:0;margin:0}
[data-pfs-head] a:hover,[data-pfs-head] a:focus-visible{text-decoration:underline;text-underline-offset:3px}
[data-pfs-head] :focus-visible{outline:2px solid currentColor;outline-offset:2px}
.pfs-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 22px;max-width:1120px;margin:0 auto;padding:10px 16px}
[data-pfs-head] .pfs-brand{display:inline-flex;align-items:center;gap:9px;font-weight:750;letter-spacing:-.01em;white-space:nowrap}
.pfs-mark{display:inline-block;width:22px;height:22px;border-radius:50%;flex:none;background:var(--pfs-mark,currentColor)}
.pfs-nav{display:flex;flex-wrap:wrap;gap:4px 16px;flex:0 1 auto;min-width:0}
[data-pfs-head] .pfs-nav a{display:inline-block;padding:4px 0;font-weight:600;color:var(--pfs-muted,inherit);
  border-bottom:2px solid transparent}
[data-pfs-head] .pfs-nav a[aria-current="page"]{color:var(--pfs-ink,inherit);border-bottom-color:var(--pfs-accent,currentColor)}
.pfs-search{position:relative;display:flex;margin:0 0 0 auto;padding:0;border:0;flex:1 1 100px;min-width:0;max-width:236px}
.pfs-search input{flex:1 1 auto;min-width:0;width:100%;font:inherit;font-size:14px;padding:7px 12px 7px 34px;margin:0;border-radius:999px;
  border:1px solid var(--pfs-line,rgba(128,128,128,.5));background:var(--pfs-panel,transparent);color:inherit;
  transition:border-color .15s ease,box-shadow .15s ease}
.pfs-search input:focus{outline:none;border-color:var(--pfs-accent,currentColor);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--pfs-accent,currentColor) 22%,transparent)}
.pfs-search button{position:absolute;left:3px;top:50%;transform:translateY(-50%);width:28px;height:28px;padding:0;margin:0;
  border:0;border-radius:999px;background:none;color:var(--pfs-muted,inherit);cursor:pointer}
.pfs-search button::before{content:"";position:absolute;inset:6px;background:currentColor;
  -webkit-mask:var(--pfs-glass) center/contain no-repeat;mask:var(--pfs-glass) center/contain no-repeat}
[data-pfs-head]{--pfs-glass:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.4' stroke-linecap='round'%3E%3Ccircle cx='10.5' cy='10.5' r='6.5'/%3E%3Cpath d='M15.5 15.5 21 21'/%3E%3C/svg%3E")}
/* One Search control on every page family: a pill with the same glass as the form. It was a pill on tool pages, bare text on site pages and missing on the hub (2026-11-11). */
[data-pfs-head] .pfs-searchlink{display:none;align-items:center;gap:6px;margin-left:auto;padding:5px 13px 5px 11px;font-weight:600;line-height:1.25;
  white-space:nowrap;border:1px solid var(--pfs-line,rgba(128,128,128,.5));border-radius:999px;transition:border-color .15s ease}
[data-pfs-head] .pfs-searchlink::before{content:"";width:15px;height:15px;flex:none;background:currentColor;
  -webkit-mask:var(--pfs-glass) center/contain no-repeat;mask:var(--pfs-glass) center/contain no-repeat}
[data-pfs-head] .pfs-searchlink:hover{text-decoration:none;border-color:currentColor}
[data-pfs-head] .pfs-searchlink.pfs-always{display:inline-flex}
.pfs-vh{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.pfs-crumbs{display:block;max-width:1120px;margin:0 auto;padding:0 16px 9px;font-size:13px;color:var(--pfs-muted,inherit);
  overflow-wrap:anywhere}
[data-pfs-head] .pfs-crumbs a{text-decoration:underline;text-underline-offset:2px}
.pfs-sep{margin:0 7px}
@media (max-width:600px){
  /* One line on a phone: the current page's title (often a sentence) is cut with an ellipsis instead of wrapping to three lines. */
  .pfs-crumbs{display:flex;flex-wrap:nowrap;align-items:baseline;overflow:hidden;white-space:nowrap}
  .pfs-crumbs>a,.pfs-crumbs>.pfs-sep{flex:0 0 auto}
  .pfs-crumbs>[aria-current]{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
  /* A long middle crumb (a tool's category, a research topic; renderSiteHeader marks it .pfs-mid) gives way before the
     page's own name does: it shrinks first, down to about five characters, and only then is the name cut. Before
     2026-11-15 the category kept its full width, so "Home › CI checks & developer gates ›" left a tool's name about
     18 characters at 390px. The shrink ratio is that large because flex shares a shortfall by shrink x width: at
     1000 to 1 the name still lost a fraction of a pixel, which is enough to show an ellipsis. */
  .pfs-crumbs>.pfs-mid{flex:0 100000 auto;min-width:4.5em;overflow:hidden;text-overflow:ellipsis}
  /* With a middle crumb there, "Home" goes: the brand beside it already links home, and the trail starts at the section. */
  .pfs-crumbs:has(>a:not([data-pf-to]))>a[data-pf-to=hub],.pfs-crumbs:has(>a:not([data-pf-to]))>a[data-pf-to=hub]+.pfs-sep{display:none}
  /* A last crumb marked .pfs-echo is the page's h1 word for word (a research project's title, a sentence). Cut to about
     30 characters it said nothing the heading below did not, and it took the room the topic needed; on a phone the trail
     ends at the parent instead ("Research › Proper scoring & elicitation"), and the h1 names the page. */
  .pfs-crumbs>.pfs-echo{display:none}
  /* A trail that links nowhere but Home and the current tab (renderSiteHeader marks it .pfs-dup) says nothing on a
     phone that the brand, the tab row and the h1 do not. Hiding it lifts the page by its 27px row (2026-11-18). */
  .pfs-crumbs.pfs-dup{display:none}
}
@media (max-width:1080px){
  .pfs-search{display:none}
  [data-pfs-head] .pfs-searchlink{display:inline-flex}
}
/* The header on one row when it fits, two when it doesn't: brand and Search on top, the section links below.
   Before 2026-11-11 the Search control wrapped onto a row of its own, under the brand at the left edge, on every
   page but the hub from 721px up (even at 1280px, where the 236px form was too wide to share the row with ten
   links). The query is on the bar's own content width, not the window's: a tool page's header can sit in a 1,000px column,
   with or without side padding. One row needs about 1,016px (brand 153, links 721, gaps 44, Search pill 98).
   Between 960 and 1,017px the row is kept by drawing Search as its glass alone and closing the gaps (about 929px);
   before 2026-11-16 that band went to two rows, and 885 of 1,388 tool pages, whose column is 900 to 1,000px wide, had a
   31px taller header at 1,280px than the pages beside them. The two-row layout is for 959px and under. */
[data-pfs-head] .pfs-bar{container:pfs-head/inline-size}
@container pfs-head (max-width:959px){
  [data-pfs-head] .pfs-brand{flex:1 1 auto}
  .pfs-nav{order:3;flex-basis:100%}
  /* The pill is taller than the brand line; let it overhang the row gap so two rows cost no more than before. */
  [data-pfs-head] .pfs-searchlink{margin-block:-4px}
}
/* The word "Search" is set at font-size 0, not removed: it stays the link's accessible name. */
@container pfs-head (min-width:960px) and (max-width:1017px){
  .pfs-bar{column-gap:18px}
  .pfs-nav{column-gap:14px}
  .pfs-search{display:none}
  [data-pfs-head] .pfs-searchlink{display:inline-flex;justify-content:center;width:35px;padding:8px 0;gap:0;font-size:0}
}
@property --pfs-fade{syntax:'<length>';inherits:false;initial-value:28px}
@keyframes pfs-fade-out{to{--pfs-fade:0px}}
/* The head fade: 0 until the row is scrolled, so it only shows once a link is hidden off the left edge. */
@property --pfs-fade-l{syntax:'<length>';inherits:false;initial-value:0px}
@keyframes pfs-fade-head{from{--pfs-fade-l:0px}to{--pfs-fade-l:28px}}
/* The two-row band above phone width: the section links get a row of their own, and below about 752px of bar (721px of
   links plus a gutter) they used to wrap, leaving "About" alone on a third row. On 2026-11-22 that was every page at
   721 to 752px and, since a tool page insets the bar by its own 16 to 32px gutter, 1,103 of 1,406 tool pages at 768px
   (iPad portrait) and all of them at 744px (polish-2026-11-22-tablet-nav-row.md). Here the row stays one line and
   scrolls, as on a phone. The fade starts at 0 and the scroll timeline drives it: a timeline on a row that does not
   overflow is inactive, so a row that fits (most widths) draws no fade, and one that overflows fades its tail until
   scrolled to the end. Browsers without scroll timelines keep the wrap, which is ugly but never hides a link.
   The padding and matching negative margin on the block axis keep the links' focus ring inside the scroller's clip.
   On this row and the phone's, the page's own tab starts centred (scroll-initial-target, no script): before, on a
   phone, Updates, Ask, Get it built, Deploy your own and About were off-screen on their own pages, and at 744px About
   sat under the fade. Browsers without the property start at the left, as before. */
@keyframes pfs-fade-tail{from{--pfs-fade:28px}to{--pfs-fade:0px}}
@supports (animation-timeline:scroll()){
  @container pfs-head (max-width:959px){
    .pfs-nav{flex-wrap:nowrap;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;
      padding-block:4px;margin-block:-4px;--pfs-fade:0px;
      -webkit-mask-image:linear-gradient(90deg,transparent,black var(--pfs-fade-l),black calc(100% - var(--pfs-fade)),transparent);
              mask-image:linear-gradient(90deg,transparent,black var(--pfs-fade-l),black calc(100% - var(--pfs-fade)),transparent);
      animation:pfs-fade-head linear both,pfs-fade-tail linear both;animation-timeline:scroll(self inline),scroll(self inline);
      animation-range:0 40px,calc(100% - 40px) 100%}
    .pfs-nav::-webkit-scrollbar{display:none}
    [data-pfs-head] .pfs-nav a{flex:none;white-space:nowrap}
    [data-pfs-head] .pfs-nav a[aria-current="page"]{scroll-initial-target:nearest;scroll-snap-align:center}
  }
}
@media (max-width:720px){
  .pfs-bar{gap:6px 14px;padding:9px 16px}
  [data-pfs-head] .pfs-brand{flex:1 1 auto}
  .pfs-search{display:none}
  [data-pfs-head] .pfs-searchlink{display:inline-flex}
  .pfs-nav{order:3;flex-basis:100%;gap:2px 18px;flex-wrap:nowrap;overflow-x:auto;overscroll-behavior-x:contain;
    scrollbar-width:none;margin-right:-16px;padding-right:28px;
    --pfs-fade:28px;
    -webkit-mask-image:linear-gradient(90deg,transparent,black var(--pfs-fade-l),black calc(100% - var(--pfs-fade)),transparent);
            mask-image:linear-gradient(90deg,transparent,black var(--pfs-fade-l),black calc(100% - var(--pfs-fade)),transparent)}
  @supports (animation-timeline:scroll()){
    .pfs-nav{animation:pfs-fade-head linear both,pfs-fade-out linear both;animation-timeline:scroll(self inline),scroll(self inline);
      animation-range:0 40px,calc(100% - 40px) 100%}
  }
  .pfs-nav::-webkit-scrollbar{display:none}
  [data-pfs-head] .pfs-nav a{flex:none;white-space:nowrap}
}
@media print{[data-pfs-head]{display:none !important}}
`;

/**
 * The venture pages' header and footer, in the site's own palette.
 *
 * The chrome on the ~1,300 venture pages used to take its colours from the
 * venture (`SITE_HEADER_CSS` carries none), so the one bar that says "this is
 * Maris Stella Labs" was a different bar on every tool: a grey strip in
 * the venture's own width and font, and the brand mark a black square because
 * `--pfs-mark` was never set. A visitor arriving from search at a calculator
 * could not tell it belonged to the site they then clicked through to.
 *
 * Here the venture header and footer carry the site palette (the same tokens
 * as `pf-site.css`, light and dark), on selectors strong enough to beat a
 * venture's own `nav`, `aside`, `a` and `h2` rules, and repeat the layout
 * resets a venture rule like `nav{position:sticky;display:grid}` would undo.
 * Only these two elements: everything between them stays the venture's.
 *
 * Which palette is the host page's call, as it always was, not the OS's: a
 * `prefers-color-scheme` switch here once bolted a near-black slab onto
 * light-only cream pages for every visitor with a dark OS. The light palette
 * is the default, and `VENTURE_CHROME_JS` sets `data-pfs-theme="dark"` only
 * when it measures the venture's own background as dark (a venture with a
 * dark mode, or a dark-only one), so the bar always matches what it sits on.
 *
 * Contrast, light: muted #4a5666 on #ffffff is 7.6:1, accent #1f4e8c on
 * #f6f8fb is 7.8:1. Dark: muted #a2b0c0 on #171e27 is 7.9:1, accent #9dbfe8
 * on #121821 is 9.4:1.
 *
 * Full width is `VENTURE_CHROME_JS`'s job, because only a measurement can say
 * where a venture's centred, padded or gridded body put the bar.
 *
 * `overflow-x:clip` on the top chrome (2026-10-30): on a phone the nav strip
 * bleeds 16px right (`margin-right:-16px`) to reach the screen edge, which
 * assumes a 16px gutter. A venture whose body gutter is 14px got a page 2px
 * wider than the screen; the `sideways` browser check found 23 such pages.
 * The chrome is measured to the viewport width, so clipping it there keeps
 * the bleed and loses only the overhang.
 */
export const VENTURE_CHROME_CSS = `
nav.pf-chrome.pf-chrome-top[data-pfs-head],aside.pf-chrome.pf-chrome-foot{
  --pfs-ink:#1d2530;--pfs-muted:#4a5666;--pfs-line:#d3dce6;--pfs-accent:#1f4e8c;--pfs-panel:#ffffff;
  --pfs-head-bg:#ffffff;--pfs-foot-bg:#f6f8fb;--pfs-mark:${MARK_BG};
  font-family:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;
  text-shadow:none;letter-spacing:normal;text-transform:none;text-align:left}
nav.pf-chrome.pf-chrome-top[data-pfs-head][data-pfs-theme="dark"],aside.pf-chrome.pf-chrome-foot[data-pfs-theme="dark"]{
  --pfs-ink:#e8eef5;--pfs-muted:#a2b0c0;--pfs-line:#2a343f;--pfs-accent:#9dbfe8;--pfs-panel:#171e27;
  --pfs-head-bg:#171e27;--pfs-foot-bg:#121821;--pfs-mark:${MARK_BG}}
nav.pf-chrome.pf-chrome-top[data-pfs-head]{display:block;position:relative;z-index:30;float:none;inset:auto;
  box-sizing:border-box;height:auto;min-height:0;max-width:none;margin:0;padding:0;overflow-x:clip;
  color:var(--pfs-ink);background:var(--pfs-head-bg);border:0;border-bottom:1px solid var(--pfs-line);
  box-shadow:0 1px 0 rgba(15,23,42,.03);border-radius:0;font-size:15px;line-height:1.4;font-weight:400}
nav.pf-chrome.pf-chrome-top[data-pfs-head] a{color:inherit;font:inherit;font-weight:inherit;text-decoration:none;background:none;box-shadow:none;border:0}
nav.pf-chrome.pf-chrome-top[data-pfs-head] .pfs-brand{font-weight:750;color:var(--pfs-ink)}
nav.pf-chrome.pf-chrome-top[data-pfs-head] .pfs-nav a{color:var(--pfs-muted);font-weight:600;border-bottom:2px solid transparent}
nav.pf-chrome.pf-chrome-top[data-pfs-head] .pfs-nav a[aria-current="page"]{color:var(--pfs-ink);border-bottom-color:var(--pfs-accent)}
nav.pf-chrome.pf-chrome-top[data-pfs-head] .pfs-crumbs{color:var(--pfs-muted)}
nav.pf-chrome.pf-chrome-top[data-pfs-head] .pfs-crumbs a{text-decoration:underline;text-underline-offset:2px}
nav.pf-chrome.pf-chrome-top[data-pfs-head] .pfs-searchlink{padding:5px 13px 5px 11px;border:1px solid var(--pfs-line);
  border-radius:999px;font-weight:600;color:var(--pfs-ink)}
nav.pf-chrome.pf-chrome-top[data-pfs-head] .pfs-searchlink:hover{border-color:currentColor}
/* The compact header row (SITE_HEADER_CSS) draws Search as its glass alone; the two rules above outrank it here. */
@container pfs-head (min-width:960px) and (max-width:1017px){
  nav.pf-chrome.pf-chrome-top[data-pfs-head] .pfs-searchlink{padding:8px 0;font-size:0}
}
nav.pf-chrome.pf-chrome-top[data-pfs-head] .pfs-mark{background:var(--pfs-mark);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
aside.pf-chrome.pf-chrome-foot{display:block;position:static;float:none;max-width:none;box-sizing:border-box;
  color:var(--pfs-ink);background:var(--pfs-foot-bg);border:0;border-top:1px solid var(--pfs-line);border-radius:0;
  box-shadow:none;margin-left:0;margin-right:0;font-size:15px;line-height:1.55}
aside.pf-chrome.pf-chrome-foot h2{font-family:inherit;font-size:1.05rem;font-weight:750;letter-spacing:-.01em;color:var(--pfs-ink);
  display:flex;align-items:center;gap:9px}
aside.pf-chrome.pf-chrome-foot h2::before{content:"";width:18px;height:18px;border-radius:50%;flex:none;background:var(--pfs-mark)}
aside.pf-chrome.pf-chrome-foot p,aside.pf-chrome.pf-chrome-foot li{color:var(--pfs-ink)}
aside.pf-chrome.pf-chrome-foot a{color:var(--pfs-accent);font-weight:550;text-decoration:underline;text-underline-offset:2px}
aside.pf-chrome.pf-chrome-foot>details.pf-embed-offer{max-width:1080px;margin:0 auto;padding:0 16px}
`;

/**
 * Pick the venture chrome's palette from the host's measured background (see
 * above), then stretch the venture header and footer to the window's width.
 *
 * They are inserted as the body's first and last children, so they sit in
 * whatever box the venture gave its body: `max-width:780px;margin:auto`,
 * padding, a centred flex column. CSS alone cannot escape that box reliably
 * (`100vw` counts the scrollbar and adds a sideways scroll on desktop), so
 * this measures where the bar landed and offsets it by exactly that much,
 * using `clientWidth`, which excludes the scrollbar. It then checks the page
 * did not gain a sideways scroll and undoes itself if it did (a venture with
 * `overflow:hidden` on a wrapper, say); the bar is then exactly as it was.
 * It also closes a small gap above the header left by a body's top margin.
 */
// The two halves both scripts share: pick the palette from the host's
// background, and stretch one bar to the window's width (see above).
const CHROME_THEME_JS = `
  function bg(node){
    for(;node&&node.nodeType===1;node=node.parentElement){
      var m=/rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)(?:,\\s*([\\d.]+))?/.exec(getComputedStyle(node).backgroundColor||'');
      if(m&&(m[4]===undefined||+m[4]>0.5))return [+m[1],+m[2],+m[3]];
    }
    return [255,255,255];
  }
  function theme(){
    var c=bg(document.body),l=function(v){v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);};
    var dark=0.2126*l(c[0])+0.7152*l(c[1])+0.0722*l(c[2])<0.18;
    els.forEach(function(el){if(dark)el.setAttribute('data-pfs-theme','dark');else el.removeAttribute('data-pfs-theme');});
  }`;

const CHROME_FIT_JS = `
  function reset(el){el.style.marginLeft='';el.style.marginRight='';el.style.width='';el.style.maxWidth='';el.style.marginTop='';el.style.paddingLeft='';el.style.paddingRight='';}
  function fit(){
    var before=root.scrollWidth>root.clientWidth;
    els.forEach(function(el){
      reset(el);
      var vw=root.clientWidth,r=el.getBoundingClientRect();
      // Keep the content where the host put it: a bar that fills the width has no centring margin, so the offset becomes padding.
      // A host whose body has no side padding (its main carries it) would leave the brand at x = 0: the header gets the site's 16px.
      var pl=Math.max(0,r.left),pr=Math.max(0,vw-r.right),nav=el.tagName==='NAV';
      if(nav&&pl<8)pl=16;if(nav&&pr<8)pr=16;
      if(Math.abs(r.left)<1&&Math.abs(r.width-vw)<1){if(nav){el.style.paddingLeft=pl+'px';el.style.paddingRight=pr+'px';}return;}
      el.style.maxWidth='none';el.style.width=vw+'px';el.style.marginLeft=(-r.left)+'px';el.style.marginRight='0';
      el.style.paddingLeft=pl+'px';el.style.paddingRight=pr+'px';
      var r2=el.getBoundingClientRect();
      if(Math.abs(r2.left)>=1)el.style.marginLeft=(parseFloat(el.style.marginLeft)-r2.left)+'px';
      if(el.tagName==='NAV'){
        var top=el.getBoundingClientRect().top+(window.scrollY||0);
        if(top>0&&top<40)el.style.marginTop=(-top)+'px';
      }
      var r3=el.getBoundingClientRect();
      if(Math.abs(r3.left)>=1||(!before&&root.scrollWidth>root.clientWidth))reset(el);
    });
  }`;

export const VENTURE_CHROME_JS = `
(function(){
  if(typeof document==='undefined'||!document.querySelectorAll||!document.documentElement)return;
  var els=[].slice.call(document.querySelectorAll('nav.pf-chrome-top[data-pfs-head],aside.pf-chrome-foot'));
  if(!els.length)return;
  var root=document.documentElement;${CHROME_THEME_JS}
  try{theme();var mq=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)');if(mq&&mq.addEventListener)mq.addEventListener('change',function(){setTimeout(theme,50);});}catch(e){}${CHROME_FIT_JS}
  var t;
  function soon(){clearTimeout(t);t=setTimeout(fit,60);}
  fit();
  addEventListener('load',fit);
  addEventListener('resize',soon);
})();
`;

/**
 * The header's first fit, inline right after the `<nav>` it fits.
 *
 * `VENTURE_CHROME_JS` lives in `pf-site.js`, a classic script at the end of
 * the body, so the browser could paint the header in the venture's own box
 * (1,060 px at x = 110 on a 1,280 px window) and then watch it jump to full
 * width when the script ran. That jump was every layout shift traced on the
 * tool pages (polish-2026-11-12-bar-align.md: 120 to 136 of 336 loads
 * shifted). Run here, while the parser is still at the top of the body, the
 * same measurement settles the header's width and palette before anything
 * below it is laid out, so the first paint is the fitted one. The end-of-body
 * script still runs, on load and on resize, for the footer and for anything
 * that moved the header's box later (a scrollbar appearing, a late stylesheet).
 * It is the same code, so a second run that finds nothing to change changes
 * nothing.
 */
export const VENTURE_CHROME_EARLY_JS = `
(function(){
  if(typeof document==='undefined'||!document.querySelector||!document.documentElement||!document.body)return;
  // By class: the header marker attribute is what tests count headers by.
  var el=document.querySelector('nav.pf-chrome.pf-chrome-top');
  if(!el)return;
  var els=[el],root=document.documentElement;${CHROME_THEME_JS}${CHROME_FIT_JS}
  try{theme();fit();}catch(e){}
})();
`;

/** The site palette for site-owned pages, light and dark. */
const SITE_TOKENS_CSS = `
:root{--pfs-ink:#1d2530;--pfs-muted:#4a5666;--pfs-line:#d3dce6;--pfs-accent:#1f4e8c;--pfs-panel:#ffffff;
  --pfs-head-bg:#ffffff;--pfs-mark:${MARK_BG}}
@media (prefers-color-scheme:dark){:root{--pfs-ink:#e8eef5;--pfs-muted:#a2b0c0;--pfs-line:#2a343f;--pfs-accent:#9dbfe8;
  --pfs-panel:#171e27;--pfs-head-bg:#171e27;--pfs-mark:${MARK_BG}}}
`;

/**
 * The footer: a dark full-width band closing every site-owned page, the
 * homepage hero's field mirrored at the bottom, with the link row laid out as
 * a grid rather than one run-on dotted line.
 *
 * It selects the footer that holds `renderSiteFooterNav`'s row, so every
 * renderer gets it without a class of its own. Like `.pf-hero` it is dark in
 * both colour schemes and redefines the page tokens its contents read. The
 * fill runs edge to edge and down past the page's bottom padding through a
 * spread shadow clipped to the band's sides and below: unlike a 100vw
 * pseudo-element, a shadow adds no scrollable overflow. Lightest
 * text-on-field pair: `--soft` #a9b5c6 on #0b1626 is 8.7:1. `code` gets the
 * band's own fill: a page's light `code` background (lab.mjs's #efede6) under
 * the band's #a8c7f0 link colour measured 1.48:1 on /lab/ (2026-11-11).
 *
 * Every link in the band takes the band's link colour, whatever token the
 * page's own `a{}` rule reads. The research project pages colour links with
 * `--accent-ink` (#1f47b0 in light mode), which the band did not redefine
 * (on other pages `--accent-ink` means ink *on* the accent, so redefining it
 * would be wrong there): their "github.com/..." credit line sat at 2.24:1 on
 * the band on 1,111 research pages (measured 2026-11-14). The selector is
 * (0,1,2), above a page's bare `a{}` or `.wrap a`; no footer link carries a
 * class of its own.
 */
const SITE_FOOTER_CSS = `
footer:has(.pfs-foot){position:relative;max-width:none;color-scheme:dark;margin-top:64px;padding:40px 0 34px;border-top:0;
  color:#c3cddb;--ink:#eef2f8;--muted:#c3cddb;--soft:#a9b5c6;--accent:#a8c7f0;--line:rgba(148,170,210,.24);
  --panel:rgba(20,28,48,.72);--pfs-accent:#a8c7f0;
  background:radial-gradient(420px 160px at 30% 0%,rgba(47,99,163,.16),transparent 70%),
    radial-gradient(460px 170px at 72% 0%,rgba(58,110,165,.18),transparent 70%),#0b1626;
  box-shadow:0 0 0 100vmax #0b1626;clip-path:inset(0 -100vmax -100vmax)}
footer:has(.pfs-foot)>:not(.pfs-foot){max-width:84ch}
footer:has(.pfs-foot) h2,footer:has(.pfs-foot) strong{color:#eef2f8}
footer:has(.pfs-foot) a{color:var(--pfs-accent)}
footer:has(.pfs-foot) code{background:rgba(148,170,210,.16);color:inherit}
.pfs-foot{margin:18px 0 0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-size:14px;line-height:1.9}
.pfs-foot a,.pfs-support a{color:var(--pfs-accent)}
.pfs-support{margin:18px 0 0;font-size:14px;line-height:1.6}
footer .pfs-foot{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:20px 24px;
  margin-top:26px;padding-top:22px;border-top:1px solid rgba(148,170,210,.24);line-height:1.6}
footer .pfs-foot h2{margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#eef2f8}
footer .pfs-foot ul{list-style:none;margin:0;padding:0}
footer .pfs-foot li{margin:0;padding:2px 0}
footer .pfs-foot+*{margin-top:16px}
footer .pfs-foot.pfs-credit{display:block;margin-top:22px;padding-top:16px}
@media (max-width:720px){footer .pfs-foot{grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}}
footer .pfs-foot a{text-decoration:none}
footer .pfs-foot a:hover,footer .pfs-foot a:focus-visible{text-decoration:underline;text-underline-offset:3px}
footer .pfs-exceptions{margin:-4px 0 16px;font-size:14px;line-height:1.6}
footer .pfs-exceptions summary{cursor:pointer;color:var(--pfs-accent);width:fit-content;max-width:100%}
footer .pfs-exceptions summary:focus-visible{outline:2px solid var(--pfs-accent);outline-offset:3px;border-radius:2px}
footer .pfs-exceptions p{margin:8px 0 0;color:var(--soft)}
footer .pfs-counted{margin:0 0 16px;padding-left:1.2em;line-height:1.6}
footer .pfs-counted li+li{margin-top:6px}
`;

/**
 * The page-hero band: the top of every site-owned sub-page (category pages,
 * /c/, About, Compare, Guides, Feedback, Ask, Writing, Updates, Changelog)
 * takes the homepage hero's dark field, glows and grid, so a visitor who
 * clicks from the front door into a section does not land on what reads as a
 * different site. A page opts in with `<header class="pf-hero">`.
 *
 * Dark in both colour schemes, like the homepage hero (showcase.mjs), so it
 * redefines the page tokens it contains: every renderer's `.eyebrow`, `.lede`,
 * `.dek`, `.count`, `.starting` and link already read `--ink`, `--muted`,
 * `--accent` and friends, and get light-on-dark values here without each page
 * restyling them. Lightest text-on-field pair: `--soft` #a9b5c6 on the
 * brightest glow (~#1b3451) is 6.1:1, above AA's 4.5:1.
 *
 * The band paints full-bleed from inside a centred `.wrap` with a 100vw
 * pseudo-element; `html{overflow-x:clip}` keeps that from adding a sideways
 * scroll where a scrollbar makes 100vw wider than the page. `clip`, not
 * `hidden`, so no scroll container is created and sticky elements still stick.
 * `--pf-hero-pull` is the wrap's top padding, so the field meets the nav.
 *
 * Narrow phones (380 px and below: iPhone SE, mini, 360 and 320 px Androids)
 * get a tighter hero and a 16 px lede, so an audience or category page's first
 * tool card starts on the first screen. At 320x640, 24 of 31 audience pages had
 * it below the fold, most by 17 px (polish-2026-11-18-small-phone-hero.md);
 * with these rules and the matching `.start-here` ones in build.mjs, 6 of 31.
 * The pull moves with the padding, so the dark field still meets the nav.
 */
const SITE_HERO_CSS = `
html{overflow-x:clip}
.pf-hero{position:relative;isolation:isolate;max-width:none;margin:0 0 30px;
  padding:clamp(22px,4.4vw,46px) 0 clamp(24px,4vw,40px);color:#eef2f8;
  --ink:#eef2f8;--muted:#c3cddb;--soft:#a9b5c6;--accent:#a8c7f0;--accent-ink:#07121a;
  --line:rgba(148,170,210,.3);--panel:rgba(20,28,48,.72);--bg:rgba(10,16,32,.6);--code:rgba(148,170,210,.16)}
.pf-hero::before,.pf-hero::after{content:"";position:absolute;z-index:-1;pointer-events:none;
  top:calc(-1 * var(--pf-hero-pull,26px));bottom:0;left:50%;width:100vw;margin-left:-50vw}
.pf-hero::before{background:
    radial-gradient(640px 300px at 8% 0%,rgba(47,99,163,.30),transparent 70%),
    radial-gradient(760px 340px at 92% 0%,rgba(58,110,165,.34),transparent 70%),
    radial-gradient(700px 300px at 55% 135%,rgba(91,119,153,.24),transparent 70%),
    #0b1626;
  border-bottom:1px solid #1e2c42}
.pf-hero::after{background-image:linear-gradient(rgba(140,170,255,.07) 1px,transparent 1px),
    linear-gradient(90deg,rgba(140,170,255,.07) 1px,transparent 1px);background-size:44px 44px;
  -webkit-mask-image:radial-gradient(ellipse 70% 90% at 50% 0%,#000 30%,transparent 80%);
          mask-image:radial-gradient(ellipse 70% 90% at 50% 0%,#000 30%,transparent 80%)}
.pf-hero h1{color:#fff;letter-spacing:-.035em;text-wrap:balance}
.pf-hero .eyebrow{display:inline-flex;align-items:center;gap:8px;color:var(--accent);font-size:.78rem;font-weight:700;
  letter-spacing:.09em;text-transform:uppercase;margin:0 0 10px}
.pf-hero .eyebrow::before{content:"";width:7px;height:7px;border-radius:50%;background:color-mix(in srgb,var(--pf-cat,var(--accent)) 45%,#a8c7f0);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--pf-cat,var(--accent)) 30%,transparent)}
.pf-hero .lede,.pf-hero .dek{color:var(--muted);text-wrap:pretty;max-width:68ch}
.pf-hero a{color:var(--accent)}
.pf-hero .starting{background:var(--panel);border-left-color:var(--accent);color:var(--ink)}
.pf-hero .count{color:var(--soft)}
.count-exceptions{margin:8px 0 0;font-size:.85rem;color:var(--soft);max-width:80ch}
.count-exceptions summary{cursor:pointer;width:fit-content;font-weight:650;color:var(--accent);list-style:none;
  display:inline-flex;align-items:center;gap:7px}
.count-exceptions summary::-webkit-details-marker{display:none}
.count-exceptions summary::before{content:"";width:6px;height:6px;border:solid currentColor;border-width:0 2px 2px 0;
  transform:rotate(-45deg);transition:transform .15s ease}
.count-exceptions[open] summary::before{transform:rotate(45deg)}
.count-exceptions p{margin:8px 0 0;padding:10px 14px;border:1px solid var(--line);border-radius:10px;
  background:var(--panel);line-height:1.6}
@media (max-width:600px){.pf-hero{padding-top:18px}}
@media (max-width:380px){
  .wrap:has(.pf-hero){padding-top:18px;--pf-hero-pull:18px}
  .pf-hero{padding-top:12px;padding-bottom:20px;margin-bottom:22px}
  .pf-hero h1{margin-bottom:10px}
  .pf-hero .lede,.pf-hero .dek{font-size:1rem;line-height:1.5}
}
`;

/**
 * Opt-in phone layout for wide tables: `<table class="stack">` with a `data-label` on every
 * body cell becomes one bordered card per row under 600 px, the first cell as the card's
 * title and the rest as label / value pairs. Built for /ask/ (2026-11-19, where four- and
 * five-column tables squeezed to one word per line) and moved here the same day so the
 * blog's Markdown tables (`platform/devlog/markdown.mjs`, `stackTable`) use it too: at
 * 390 px, 108 of the blog's 202 tables with five or more columns ran past their scroller.
 * The page keeps a real table on wider screens and for crawlers; `thead` is only visually
 * hidden, and the ARIA roles keep row and cell semantics where `display:block` drops them.
 *
 * Each cell is `display:table` with its label as a `table-cell` ::before, not a grid or flex
 * box (polish, 2026-11-25): a grid or flex container makes every inline child its own item, so
 * a cell like "`CLAUDE.md`, `prompt.md`" or "**10%** of the bill" broke into fragments
 * across rows. 161 of the blog's 500 stacked tables had such a cell. A table instead wraps
 * the label's siblings (text, <code>, <a>, <strong>) in one anonymous cell, kept together.
 * `overflow-wrap:anywhere` breaks a long token (`(cac:AdditionalDocumentReference)`) that
 * would otherwise push a card past its box.
 *
 * A row header (`<th scope="row">`, how venture pages name a row) is the card's title the same
 * way a first `<td>` is (polish, 2026-11-25), and venture pages get this layout too:
 * `STACK_TABLE_CHROME_CSS` below.
 *
 * The label is pinned left (polish, 2026-11-26): a venture's figure cell (`td.n{text-align:right}`)
 * otherwise hands its alignment to the `::before`, and the labels of a card ragged to the right.
 *
 * `class="stack prose"` is for cells of sentences (polish, 2026-11-27): the label sits above
 * its value at full card width instead of in a 34% column beside it. Before it, the e-invoicing
 * error-code pages' rule-text cells wrapped into a 190 px column, and rows ran past the screen
 * (br-fr-error-codes: worst 1,779 px at 390 px).
 *
 * `td class="prose"` does the same for one cell (polish, 2026-11-27): a table whose sentences
 * sit in one column and whose other cells are a word or two (the e-invoicing mandates table:
 * "Key dates" beside Status, Format and "Checked?"). Whole-table `prose` there put every short
 * value on a line of its own under its label, +7% page height at 390 px; the cell class keeps
 * those beside their labels and gives the dates the card's full width.
 *
 * `class="stack fields"` is for a calculator's editable rows (polish, 2026-11-27): each row is
 * a card whose cells form a grid of label-above-field pairs, about three short fields to a line
 * at 390 px; the first cell, selects, textareas and `input.wide` take a whole line, a lone
 * button (Remove) sits right on its own line, and a checkbox sits before its label. Before it,
 * the seven widest phone swipes on the construction front doors were input grids (463 to
 * 1,642 px of fields in a 288 to 324 px box). Labels come from the `<thead>` at build time or,
 * for rows a script adds, at run time (stack-labels.mjs), as for read-only tables.
 */
export const STACK_TABLE_CSS = `
@media (max-width:600px){
  table.stack thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
  table.stack,table.stack tbody,table.stack tr,table.stack td,table.stack th[scope=row]{display:block}
  table.stack{background:none;border:0}
  table.stack tr{border:1px solid var(--pfs-line,rgba(128,128,128,.34));border-radius:10px;
    background:var(--pfs-panel,transparent);padding:2px 12px;margin:0 0 10px}
  table.stack td{border:0;border-top:1px solid var(--pfs-line,rgba(128,128,128,.34));padding:7px 0;
    display:table;table-layout:fixed;width:100%;text-align:left;overflow-wrap:anywhere}
  table.stack td::before{content:attr(data-label);display:table-cell;width:34%;min-width:6.5em;padding-right:10px;
    vertical-align:top;text-align:left;color:var(--pfs-muted,inherit);font-size:13px;font-weight:600;line-height:1.5}
  table.stack td:first-child,table.stack th[scope=row]{display:block;width:auto;border:0;font-weight:650;padding:9px 0 7px;text-align:left}
  table.stack td:first-child::before{content:none}
  table.stack th[scope=row]{font-size:inherit;text-transform:none;letter-spacing:normal;color:inherit}
  table.stack.compact tr{display:flex;flex-wrap:wrap;column-gap:18px}
  table.stack.compact td{flex:1 1 9.5em;width:auto;text-align:right}
  table.stack.compact td::before{width:auto;text-align:left;vertical-align:baseline}
  table.stack.compact td:first-child,table.stack.compact th[scope=row]{flex-basis:100%;text-align:left}
  table.stack.prose td,table.stack td.prose{display:block}
  table.stack.prose td::before,table.stack td.prose::before{display:block;width:auto;min-width:0;padding:0 0 2px}
  table.stack.fields tr{display:grid;grid-template-columns:repeat(auto-fill,minmax(5em,1fr));gap:8px 10px;padding:10px 12px 12px}
  table.stack.fields td,table.stack.fields td:first-child{display:flex;flex-direction:column;justify-content:flex-end;
    width:auto;min-width:0;border:0;padding:0;font-weight:inherit}
  table.stack.fields td::before,table.stack.fields td:first-child::before{content:attr(data-label);display:block;width:auto;min-width:0;
    padding:0 0 3px;font-size:12px;line-height:1.3}
  table.stack.fields td:is(:first-child,:has(select,textarea,input.wide)){grid-column:1/-1}
  table.stack.fields td:is(:not([data-label]),[data-label=""],:has(> button:only-child))::before{content:none}
  table.stack.fields td:has(> button:only-child){grid-column:1/-1;align-items:flex-end}
  table.stack.fields td button{overflow-wrap:normal;white-space:nowrap}
  table.stack.fields td:has(> input:is([type=checkbox],[type=radio]):last-child){flex-direction:row-reverse;justify-content:flex-end;align-items:center;gap:8px}
  table.stack.fields td:has(> input:is([type=checkbox],[type=radio]):last-child)::before{padding:0}
  table.stack.fields td :is(input:not([type=checkbox]):not([type=radio]),select,textarea){max-width:100%;min-width:0;box-sizing:border-box}
}
`;

/**
 * The same card layout for venture pages, written into `pf-chrome.css` (build.mjs,
 * `renderChromeStyle`). Every `table.stack` selector is wrapped in `:where()`, so the rules
 * keep their order among themselves but a venture's own table CSS still wins, as
 * REFLOW_CSS's do: pay-app-guides styles its own `.stack` (label above value), and a page
 * that opts in checks its own `table{min-width:...}`. The labels and roles are written at
 * build time from the table's `<thead>` (stack-labels.mjs), so a venture opts in with the
 * class alone. Polish, 2026-11-25: measured at 390 px, 98 read-only tables on the paid
 * products' pages ran past their scroll box, and none could use the site's cards.
 */
export const STACK_TABLE_CHROME_CSS = STACK_TABLE_CSS.replace(/table\.stack((?:\.(?:compact|fields|prose))*)/g, ':where(table.stack$1)');

/**
 * Columns of figures in Markdown tables (`th.num`, `td.num`, marked by `numericColumns` in
 * `platform/devlog/markdown.mjs`): right-aligned so place values line up under the header,
 * with tabular digits so 1,111 and 8,888 are the same width. Polish, 2026-11-20: 1,197 of
 * the blog's 1,983 tables carry such a column. A stacked phone card (`table.stack td`, more
 * specific) keeps its own left-aligned label / value grid.
 */
export const NUM_TABLE_CSS = `
th.num,td.num{text-align:right;font-variant-numeric:tabular-nums}
`;

/**
 * Contents of `pf-site.css`, the stylesheet every site-owned page links.
 *
 * `REFLOW_CSS` rides at the end, as it does in `pf-chrome.css`. Until
 * 2026-11-10 it rode only there, so the 4,538 site-owned pages (the hub,
 * /research/, /writing/, /stories/, /compare/ ...) had none of the sideways-
 * scroll guards the venture pages got: measured that day at 390px, /research/
 * was 428px wide because a featured card quoted
 * `<code>experiments/hub_throughput/cargo_hub_trace_taper.py</code>`, an
 * unbreakable token that `:where(code){overflow-wrap:break-word}` exists to
 * break. Every rule in it has zero specificity, so a page's own CSS still wins.
 * `FIGURE_COLUMNS_CSS` styles the figure columns pf-site.js marks in tables
 * written at runtime (/ask/'s scores, for one; figure-columns.mjs).
 */
export function renderSiteStyle() {
  return `${SITE_TOKENS_CSS.trimStart()}${SITE_HEADER_CSS}${SITE_FOOTER_CSS}${SITE_HERO_CSS}${STACK_TABLE_CSS}${NUM_TABLE_CSS}${FIGURE_COLUMNS_CSS}${REFLOW_CSS}`;
}

/** The `<link>` a site-owned page puts in its head. */
export function siteStyleLink(toRoot = '') {
  return `<link rel="stylesheet" href="${esc(`${toRoot}${SITE_STYLE_FILE}`)}">`;
}

/**
 * Add the stylesheet and header to a finished HTML document. Idempotent, and a
 * page with no `<body>` is returned unchanged. Used by the builders that write
 * whole documents from their own templates (deploy/, dev/, dev/analyses/,
 * engineering/, writing/).
 */
export function withSiteHeader(html, opts = {}) {
  if (html.includes(HEADER_MARKER)) return html;
  const body = /<body\b[^>]*>/i.exec(html);
  if (!body) return html;
  const at = body.index + body[0].length;
  const out = `${html.slice(0, at)}\n${renderSiteHeader(opts)}${html.slice(at)}`;
  const link = siteStyleLink(opts.toRoot ?? '');
  return /<\/head>/i.test(out) ? out.replace(/<\/head>/i, `${link}\n</head>`) : `${link}\n${out}`;
}

/**
 * The header and footer as templates, for the Python research builder: the
 * same markup, with `{{ROOT}}` where the relative path to the site root goes.
 */
export function researchChromeTemplate() {
  const root = '{{ROOT}}';
  // The breadcrumb variants: Home › Research › <topic> on a topic page, and
  // Home › Research › <topic> › <project> on a project page. build.py fills
  // {{TOPIC_ID}}, {{TOPIC}} and {{TITLE}} with escaped text.
  const research = { href: `${root}research/`, label: 'Research' };
  // `mid`: the placeholder is short, the topic names it stands for are not ("Proper scoring & elicitation").
  const topic = { href: `${root}research/topics/{{TOPIC_ID}}/`, label: '{{TOPIC}}', mid: true };
  return {
    style_file: SITE_STYLE_FILE,
    header: renderSiteHeader({ toRoot: root, current: 'research' }),
    topic_header: renderSiteHeader({ toRoot: root, current: 'research', crumbs: [research, { label: '{{TOPIC}}' }] }),
    // `echo`: build.py's project page opens with <h1>{{TITLE}}</h1>, so a phone drops the title from the trail.
    project_header: renderSiteHeader({ toRoot: root, current: 'research', crumbs: [research, topic, { label: '{{TITLE}}', echo: true }] }),
    footer: renderSiteFooterNav({ toRoot: root }),
  };
}

export async function writeResearchChrome(file) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(researchChromeTemplate()));
  return file;
}
