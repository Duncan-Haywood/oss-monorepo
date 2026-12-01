import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { APP_URL, apply as applyCta } from "./cta.mjs";

const page = (name) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
// Read from the folder, not a literal list: parallel PRs that each add a page
// all edited the same one-line array and conflicted on every merge of main.
const PAGES = readdirSync(new URL("./", import.meta.url)).filter((f) => f.endsWith(".html")).sort();

test("every page carries the no-warranty clause, sponsor link, opt-out and honest CTA", () => {
  for (const name of PAGES) {
    const html = page(name);
    // Spanish pages (es-*.html) carry the same clauses in Spanish.
    const es = /<html lang="es"/.test(html);
    assert.match(html, es ? /Sin garantía\./ : /No warranty\./, name);
    assert.match(html, es ? /No es asesoría legal/ : /not legal/, name);
    assert.match(html, /github\.com\/sponsors\/Duncan-Haywood/, name);
    assert.match(html, /id="optout"/, name);
    // The CTA's lead and status come from cta.mjs (one switch at launch); run `node cta.mjs`.
    assert.equal(applyCta(html, name), html, `${name}: CTA out of date, run node cta.mjs`);
    if (!APP_URL) {
      assert.match(html, /in development, with early access<\/strong>; nothing is for sale yet/, name);
      assert.match(html, /href="https:\/\/marisstella\.app\/industries\/construction\/"/, name);
    }
    assert.match(html, /<title>[^<]{3,60}<\/title>/, name);
    const desc = /<meta name="description" content="([^"]*)"/.exec(html);
    assert.ok(desc && desc[1].length <= 160, `${name}: meta description must be 160 characters or fewer`);
  }
});

test("no page sends anything anywhere or loads remote scripts", () => {
  for (const name of [...PAGES, "calc.mjs", "demoqs.mjs", "colog.mjs", "retlog.mjs", "billing.mjs", "check.mjs", "waivers.mjs", "sworn.mjs", "stored.mjs", "allowance.mjs", "unitprice.mjs", "mobilization.mjs", "shortpay.mjs", "backcharge.mjs", "pencil.mjs", "escalation.mjs", "frontload.mjs", "joint.mjs", "forecast.mjs", "millerbond.mjs", "bondrules.mjs", "bondholidays.mjs", "prelim.mjs", "tmlog.mjs", "punch.mjs", "daily.mjs", "submittals.mjs", "progress.mjs", "usage.mjs", "sumview.mjs", "gcportal.mjs"]) {
    const src = page(name);
    assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/, name);
    assert.doesNotMatch(src, /<script[^>]+src=["']https?:/, name);
  }
});

test("pages that mention the AIA say they are not the AIA form", () => {
  for (const name of PAGES) {
    const html = page(name);
    if (/G702/.test(html)) assert.match(html, /Not affiliated with the American Institute of Architects|Sin afiliación con el American Institute of Architects/, name);
  }
});

test("calculator inputs are labelled", () => {
  const html = page("index.html");
  for (const id of ["ret-work", "ret-stored", "released", "prev-cert"]) assert.match(html, new RegExp(`<label for="${id}">`));
});

test("the retainage table covers 31 states, each linked to an official legislature site, with a read date", () => {
  const html = page("retainage-explained.html");
  const table = html.slice(html.indexOf('id="state-table"'), html.indexOf("</table>", html.indexOf('id="state-table"')));
  const rows = [...table.matchAll(/<tr[^>]*><td[^>]*>([A-Z][a-z]+(?: [A-Z][a-z]+)?)<\/td><td[^>]*><a href="([^"]+)"/g)];
  assert.equal(rows.length, 31, `${rows.length} states`);
  assert.equal(new Set(rows.map((r) => r[1])).size, rows.length, "a state is listed twice");
  const official = /^https:\/\/(leginfo\.legislature\.ca\.gov|statutes\.capitol\.texas\.gov|www\.leg\.state\.fl\.us|www\.nysenate\.gov|www\.palegis\.us|www\.ilga\.gov|www\.ncleg\.gov|www\.legislature\.mi\.gov|law\.lis\.virginia\.gov|app\.leg\.wa\.gov|malegislature\.gov|www\.azleg\.gov|www\.revisor\.mn\.gov|www\.leg\.state\.nv\.us|www\.oregonlegislature\.gov|le\.utah\.gov|delcode\.delaware\.gov|legislature\.idaho\.gov|www\.legis\.iowa\.gov|ksrevisor\.org|legislature\.maine\.gov|revisor\.mo\.gov|codes\.ohio\.gov|ndlegis\.gov|www\.scstatehouse\.gov|alison\.legislature\.state\.al\.us|legis\.la\.gov|mgaleg\.maryland\.gov|leg\.colorado\.gov|wyoleg\.gov|pub\.njleg\.gov)\//;
  for (const [, state, href] of rows) assert.match(href, official, state);
  assert.match(html, /2026-11-24/);
  assert.match(html, /2026-11-25/);
  assert.match(html, /2026-11-28/);
  // The 2026-11-28 rows' statute text is kept beside the page, and each row's figure is in it.
  assert.match(html, /href="sources\/retainage-caps\.txt"/);
  const src = page("sources/retainage-caps.txt");
  for (const words of ["The percentage retained shall be 5% of the value of the work completed", "any amount exceeding five percent (5%) of the total amount payable", "not more than three percent", "Retainage shall not exceed 5% of the value of the contract or subcontract", "the State shall withhold 5% of the money due", "shall not exceed five percent of the value of the contract or subcontract", "not less than ninety-six per cent", "ninety-two per cent of the invoice costs", "After the contract is fifty per cent complete, no further funds shall be retained", "after 50 percent completion has been accomplished, no further retainage shall be withheld", "must be no more than three and one-half percent", "ten percent of each estimate until the project is fifty percent completed with no further retainage", "more than ten percent of the contract price on projects of less than five hundred thousand dollars, and five percent of the contract price on projects of five hundred thousand dollars or more", "may not exceed 5% of the total amount", "shall pay at least ninety-five percent of the calculated value of completed work", "may retain no more than five percent (5%) of the calculated value of any work completed", "2% of the amount due on each partial payment shall be withheld by the contracting unit"]) assert.ok(src.includes(words), words);
  // Ohio's §153.13 dropped its "no further retainage after 50% complete" rule on 2025-09-30: the row says so.
  const ohio = table.slice(table.indexOf('data-label="State">Ohio<'), table.indexOf("</tr>", table.indexOf('data-label="State">Ohio<')));
  assert.match(ohio, /no longer says retainage stops at 50% complete/);
});

test("change order log inputs are labelled and the guide pages link to it", () => {
  const html = page("change-order-log.html");
  for (const id of ["project", "original", "asof", "stale", "log", "file"]) assert.match(html, new RegExp(`<label for="${id}">`));
  for (const name of ["index.html", "change-orders-schedule-of-values.html"]) assert.match(page(name), /href="change-order-log\.html"/, name);
  // Its rows are built in script, so the phone card labels live in the row template.
  const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
  assert.match(table, /^<table class="stack compact" role="table">/);
  const heads = [...table.matchAll(/<th role="columnheader" scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1].trim());
  const row = /\$\("#rows"\)\.innerHTML = [^\n]*/.exec(html)[0];
  const labels = [...row.matchAll(/<td data-label="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(labels, heads);
});

test("robots and sitemap list every page", () => {
  assert.match(page("robots.txt"), /Allow: \//);
  const sitemap = page("sitemap.xml");
  for (const name of PAGES) assert.match(sitemap, new RegExp(name.replace(".", "\\.")));
});

// Phone layout for the guide tables (style.css, "Guide tables on a phone"): each body row becomes a
// card whose cells show their column header from data-label. A row added without labels would
// show bare values on a phone, so every cell must carry its own column's header, in order.
test("guide tables stack on a phone, every cell labelled with its column header", () => {
  // change-order-log.html fills its rows from script; its own test below checks the labels.
  const guides = PAGES.filter((name) => name !== "index.html" && name !== "change-order-log.html" && name !== "lien-waiver-log.html" && name !== "retainage-tracker.html" && name !== "paid-short.html" && name !== "construction-backcharges.html" && name !== "pencil-draw.html" && name !== "material-price-escalation.html" && name !== "pay-app-cash-forecast.html" && name !== "miller-act-payment-bond-claims.html");
  for (const name of guides) {
    const html = page(name);
    const at = html.indexOf("<main>");
    const table = html.slice(html.indexOf("<table", at), html.indexOf("</table>", at));
    assert.match(table, /^<table(?: id="[^"]*")? class="stack( compact)?" role="table">/, name);
    // Headers are plain text (no markup), so the captured text is the label as written.
    const thead = table.split("</thead>")[0];
    const heads = [...thead.matchAll(/<th role="columnheader" scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1].trim());
    assert.equal(heads.length, (thead.match(/<th /g) || []).length, `${name}: a column header holds markup`);
    const rows = table.split("</thead>")[1].match(/<tr[^>]*>[\s\S]*?<\/tr>/g);
    // A generated bond-state page lists its statute's steps, and Alabama's has one.
    assert.ok(rows.length >= (/^[a-z-]+-(payment-bond-claims|public-job-lien-on-funds)\.html$/.test(name) && !/^(state|miller-act)-/.test(name) ? 1 : 2), name);
    for (const row of rows) {
      const cells = [...row.matchAll(/<(td|th)([^>]*)>/g)];
      assert.equal(cells.length, heads.length, `${name}: ${row.slice(0, 80)}`);
      cells.forEach(([, tag, attrs], i) => {
        if (tag === "th") return assert.match(attrs, /scope="row"/, name);
        assert.equal(/data-label="([^"]*)"/.exec(attrs)?.[1], heads[i].replace(/"/g, "&quot;"), `${name}: ${row.slice(0, 80)}`);
      });
    }
  }
  const css = page("style.css");
  assert.match(css, /@media \(max-width: 600px\) \{\s*table\.stack thead/, "stacking is phone-only");
  assert.doesNotMatch(css, /table\.stack td \{[^}]*display: grid/, "a grid splits inline <strong>/<a> into separate items");
});

test("the waiver-forms table links each state to its official legislature site, with a read date", () => {
  const html = page("lien-waiver-forms-by-state.html");
  const start = html.indexOf('id="state-table"');
  const table = html.slice(start, html.indexOf("</table>", start));
  const rows = [...table.matchAll(/<tr[^>]*><td[^>]*>([A-Z][a-z]+)<\/td><td[^>]*><a href="([^"]+)"/g)];
  assert.ok(rows.length >= 7, `only ${rows.length} states`);
  const official = /^https:\/\/(www\.azleg\.gov|www\.leg\.state\.nv\.us|statutes\.capitol\.texas\.gov|le\.utah\.gov|www\.flsenate\.gov|www\.legislature\.mi\.gov|wyoleg\.gov|revisor\.mo\.gov|malegislature\.gov|gov\.georgia\.gov|billstatus\.ls\.state\.ms\.us|leginfo\.legislature\.ca\.gov)\//;
  for (const [, state, href] of rows) assert.match(href, official, state);
  assert.match(html, /2026-11-25/);
});

test("the QuickBooks guide cites Intuit's own pages, says it is not Intuit, and its calculator is labelled", () => {
  const html = page("retainage-in-quickbooks.html");
  const links = [...html.matchAll(/href="(https:[^"]+)"/g)].map((m) => m[1]).filter((h) => !/marisstella|github\.com\/sponsors/.test(h) && !h.startsWith(APP_URL ?? "\0"));
  assert.ok(links.length >= 5, `only ${links.length} sources`);
  for (const h of links) assert.match(h, /^https:\/\/quickbooks\.intuit\.com\//, h);
  assert.match(html, /Not affiliated with Intuit\./);
  assert.match(html, /accountant/);
  for (const id of ["qb-billed", "qb-rate", "qb-held", "qb-released"]) assert.match(html, new RegExp(`<label for="${id}">`));
});

test("the QuickBooks lines table, built in the browser, labels its cells for the phone layout", () => {
  const html = page("retainage-in-quickbooks.html");
  for (const label of ["QuickBooks item", "Posts to", "Amount"]) {
    assert.equal(html.split(`, "${label}")`).length - 1, 2, `${label}: a line row and the total row`);
  }
});

test("the prompt payment table links each state to its official legislature site, with a read date, and the calculator is labelled", () => {
  const html = page("prompt-payment-laws.html");
  const start = html.indexOf('id="state-table"');
  const table = html.slice(start, html.indexOf("</table>", start));
  const rows = [...table.matchAll(/<tr[^>]*><td[^>]*>([A-Z][a-z]+(?: [A-Z][a-z]+)?)<\/td><td[^>]*><a href="([^"]+)"/g)];
  assert.ok(rows.length >= 7, `only ${rows.length} states`);
  const official = /^https:\/\/(statutes\.capitol\.texas\.gov|leginfo\.legislature\.ca\.gov|www\.ilga\.gov|www\.ncleg\.gov|www\.legis\.state\.pa\.us|law\.lis\.virginia\.gov|www\.leg\.state\.fl\.us|www\.revisor\.mn\.gov|codes\.ohio\.gov|www\.nysenate\.gov|ksrevisor\.gov)\//;
  for (const [, state, href] of rows) assert.match(href, official, state);
  assert.ok(rows.length >= 11, `only ${rows.length} states`);
  assert.match(html, /2026-11-25/);
  assert.match(html, /2026-11-28/);
  for (const id of ["pp-state", "pp-amount", "pp-received", "pp-paid", "pp-days", "pp-rate", "pp-per", "pp-method"]) assert.match(html, new RegExp(`<label for="${id}">`));
});

test("stored materials page: inputs labelled, script rows carry the column labels, linked from the guides", () => {
  const html = page("stored-materials-billing.html");
  for (const id of ["ret-work", "ret-stored", "log", "file"]) assert.match(html, new RegExp(`<label for="${id}">`));
  const at = html.indexOf('id="result"');
  const table = html.slice(html.indexOf("<table", at), html.indexOf("</table>", at));
  const heads = [...table.matchAll(/<th role="columnheader" scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1].trim());
  const row = /\$\("#rows"\)\.innerHTML = [^\n]*/.exec(html)[0];
  assert.deepEqual([...row.matchAll(/<td data-label="([^"]*)"/g)].map((m) => m[1]), heads);
  assert.match(html, /href="https:\/\/www\.acquisition\.gov\/far\/52\.232-5"/);
  for (const name of ["index.html", "how-to-fill-out-a-pay-application.html"]) assert.match(page(name), /href="stored-materials-billing\.html"/, name);
});

test("the software comparison dates its prices, marks aggregator prices, and links each portal fee to the vendor's help site", () => {
  const html = page("pay-application-software-compared.html");
  assert.match(html, /2026-11-25/);
  const opts = html.slice(html.indexOf('id="options"'), html.indexOf("</table>", html.indexOf('id="options"')));
  // A review-site price must say so in its own row.
  for (const row of opts.match(/<tr role="row">[\s\S]*?<\/tr>/g)) {
    if (/toolradar\.com|capterra\.com|g2\.com|getapp\.com|softwareadvice\.com/.test(row)) assert.match(row, /aggregator/, row.slice(0, 80));
  }
  const start = html.indexOf('id="portals"');
  const portals = html.slice(start, html.indexOf("</table>", start));
  const rows = [...portals.matchAll(/<tr role="row"><td[^>]*>([^<]+)<\/td><td[^>]*>[^]*?<a href="([^"]+)"/g)];
  assert.equal(rows.length, 3);
  for (const [, name, href] of rows) assert.match(href, /^https:\/\/(docs\.oracle\.com|support\.procore\.com|help\.trimble\.com)\//, name);
  assert.match(html, /not affiliated with any company named here/);
  for (const id of ["pf-portal", "pf-contract", "pf-jobs", "pf-before", "pf-subtier", "pf-gcpays"]) assert.match(html, new RegExp(`<label for="${id}">`));
});

test("retainage release page: inputs labelled, letter output present, links the statute table rather than restating it", () => {
  const html = page("retainage-release.html");
  for (const id of ["rr-held", "rr-released", "rr-trigger", "rr-days", "rr-today", "rr-basis", "rr-project", "rr-to", "rr-from"]) assert.match(html, new RegExp(`<label for="${id}">`), id);
  assert.match(html, /id="rr-letter"/);
  assert.match(html, /href="retainage-explained\.html#state-table"/);
  assert.match(html, /not a legal notice/);
});

test("pay application checker: inputs labelled, linked from the how-to guide and the calculator", () => {
  const html = page("pay-application-checker.html");
  for (const id of ["last", "draft", "l-ret", "l-ret-stored", "l-released", "d-ret", "d-ret-stored", "d-released", "d-prev", "project"]) assert.match(html, new RegExp(`<label for="${id}">`), id);
  assert.match(html, /id="findings"/);
  assert.match(html, /not an approval/);
  for (const name of ["index.html", "how-to-fill-out-a-pay-application.html"]) assert.match(page(name), /href="pay-application-checker\.html"/, name);
});

test("overbilling page: inputs labelled, entry and summary present, links the WIP schedule and the change order log", () => {
  const html = page("overbilling-underbilling.html");
  for (const id of ["ou-contract", "ou-est", "ou-cost", "ou-billed", "ou-ret", "ou-next"]) assert.match(html, new RegExp(`<label for="${id}">`), id);
  for (const id of ["ou-entry", "ou-summary"]) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /href="https:\/\/marisstella\.app\/contractor-wip-schedule\/"/);
  assert.match(html, /href="change-order-log\.html"/);
  assert.match(page("index.html"), /href="overbilling-underbilling\.html"/);
});

test("joint checks page: inputs labelled, the secondary source said so, the California opinion linked, linked from the waiver guide", () => {
  const html = page("joint-checks.html");
  for (const id of ["jc-check", "jc-state", "jc-suppliers", "jc-project", "jc-payer", "jc-sub", "jc-no"]) assert.match(html, new RegExp(`<label for="${id}">`), id);
  assert.match(html, /secondary source/);
  assert.match(html, /agc\.org\/sites\/default\/files\/pdf\/Handout/);
  assert.match(html, /scocal\.stanford\.edu\/opinion\/post-bros-constr-co-v-yoder-28055/);
  assert.match(html, /2026-11-25/);
  assert.match(page("conditional-vs-unconditional-lien-waivers.html"), /href="joint-checks\.html"/);
});

test("retainage tracker inputs are labelled, its script rows carry the column labels, and the retainage guides link to it", () => {
  const html = page("retainage-tracker.html");
  for (const id of ["asof", "days", "rate", "jobs", "file"]) assert.match(html, new RegExp(`<label for="${id}">`));
  for (const name of ["index.html", "retainage-explained.html", "retainage-release.html", "retainage-in-quickbooks.html"]) assert.match(page(name), /href="retainage-tracker\.html"/, name);
  const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
  const heads = [...table.matchAll(/<th role="columnheader" scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1].trim());
  const row = /\$\("#rows"\)\.innerHTML = [^\n]*/.exec(html)[0];
  const labels = [...row.matchAll(/<td data-label="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(labels, heads);
});

test("lien waiver log: inputs labelled, phone labels match headers, linked from the waiver guide and the calculator", () => {
  const html = page("lien-waiver-log.html");
  for (const id of ["project", "asof", "chase", "next", "log", "file"]) assert.match(html, new RegExp(`<label for="${id}">`), id);
  const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
  const heads = [...table.matchAll(/<th role="columnheader" scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1].trim());
  const row = /\$\("#rows"\)\.innerHTML = [^\n]*/.exec(html)[0];
  assert.deepEqual([...row.matchAll(/<td data-label="([^"]*)"/g)].map((m) => m[1]), heads);
  for (const name of ["index.html", "conditional-vs-unconditional-lien-waivers.html"]) assert.match(page(name), /href="lien-waiver-log\.html"/, name);
  assert.match(html, /does not decide|Not decided here/);
});

// nav.mjs: every page carries the same grouped list of every page, so no page is an orphan.
// A new page fails here until it is added to GROUPS and `node nav.mjs` is run.
test("every page is in the all-guides list and carries the current block", async () => {
  const { readdirSync } = await import("node:fs");
  const { GROUPS, block, listed } = await import("./nav.mjs");
  const files = readdirSync(new URL("./", import.meta.url)).filter((f) => f.endsWith(".html")).sort();
  assert.deepEqual([...listed()].sort(), files, "add the page to GROUPS in nav.mjs, then run node nav.mjs");
  assert.equal(new Set(listed()).size, listed().length, "a page is listed twice");
  assert.ok(GROUPS.every(([, links]) => links.length));
  for (const name of files) {
    const html = page(name);
    assert.ok(html.includes(block(name)), `${name}: run node nav.mjs`);
    assert.equal((html.match(/aria-current="page"/g) || []).length, 1, name);
  }
});

test("the line-remove column has a header a screen reader can read and nothing clips", () => {
  assert.match(page("index.html"), /<th scope="col"><span class="vh">Remove line<\/span><\/th>/);
  assert.match(page("style.css"), /\.vh \{ position: absolute;/);
});
test("sworn statement page: inputs labelled, both statutes linked to the official sites with a read date, linked from the guides", () => {
  const html = page("sworn-statement.html");
  for (const id of ["list", "state", "contract-sum", "requested", "project", "through"]) assert.match(html, new RegExp(`<label for="${id}">`));
  assert.match(html, /href="https:\/\/www\.ilga\.gov\/legislation\/ilcs\/fulltext\.asp\?DocName=077000600K5"/);
  assert.match(html, /href="https:\/\/www\.legislature\.mi\.gov\/Laws\/MCL\?objectName=mcl-570-1110"/);
  assert.match(html, /2026-11-25/);
  assert.match(html, /does not supply the statutory wording or the oath/);
  // Rows are built in script: their phone labels come from HEADS, which must match the header row.
  const heads = [...html.slice(html.indexOf('id="builder"')).matchAll(/<th role="columnheader" scope="col">([^<]*)<\/th>/g)].slice(0, 7).map((m) => m[1]);
  assert.ok(html.includes(`const HEADS = ${JSON.stringify(heads).replaceAll('","', '", "')};`), "HEADS matches the header row");
  for (const name of ["index.html", "how-to-fill-out-a-pay-application.html", "conditional-vs-unconditional-lien-waivers.html"]) assert.match(page(name), /href="sworn-statement\.html"/, name);
});


test("pencil draw page: inputs labelled, phone labels match the header row, linked from the pay application guide", () => {
  const html = page("pencil-draw.html");
  for (const id of ["project", "gc", "period", "retainage", "lines"]) assert.match(html, new RegExp(`<label for="${id}">`));
  const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
  const heads = [...table.matchAll(/<th role="columnheader" scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1].trim().replace(/&#x27;/g, "'"));
  const labels = JSON.parse(/const HEADS = (\[[^\]]*\])/.exec(html)[1]);
  assert.deepEqual(labels, heads);
  const at = html.indexOf("What GCs mark down on a pencil");
  const ref = html.slice(html.indexOf("<table", at), html.indexOf("</table>", at));
  const rheads = [...ref.matchAll(/<th role="columnheader" scope="col">([^<]*)<\/th>/g)].map((m) => m[1]);
  for (const row of ref.split("</thead>")[1].match(/<tr[^>]*>[\s\S]*?<\/tr>/g)) {
    assert.deepEqual([...row.matchAll(/data-label="([^"]*)"/g)].map((m) => m[1]), rheads);
  }
  // The pencil is a draft: never told to sign or notarize it.
  assert.doesNotMatch(html, /sign the pencil|notarize the pencil/i);
  assert.match(page("how-to-fill-out-a-pay-application.html"), /href="pencil-draw\.html"/);
});

test("escalation page: inputs labelled, phone labels match the header row, terms table labelled, sources linked", () => {
  const html = page("material-price-escalation.html");
  for (const id of ["project", "gc", "clause", "threshold", "mode", "cap", "markup", "twoway", "changeDate", "noticeDays", "lines"]) assert.match(html, new RegExp(`<label for="${id}">`));
  const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
  const heads = [...table.matchAll(/<th role="columnheader" scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1].trim());
  assert.deepEqual(JSON.parse(/const HEADS = (\[[^\]]*\])/.exec(html)[1]), heads);
  const at = html.indexOf("The terms an escalation clause turns on");
  const ref = html.slice(html.indexOf("<table", at), html.indexOf("</table>", at));
  const rheads = [...ref.matchAll(/<th role="columnheader" scope="col">([^<]*)<\/th>/g)].map((m) => m[1]);
  for (const row of ref.split("</thead>")[1].match(/<tr[^>]*>[\s\S]*?<\/tr>/g)) {
    assert.deepEqual([...row.matchAll(/data-label="([^"]*)"/g)].map((m) => m[1]), rheads);
  }
  assert.match(html, /href="https:\/\/www\.acquisition\.gov\/far\/52\.216-4"/);
  // The example's index values are invented: the page must say so, never pass them off as readings.
  assert.match(html, /made-up index values, not real readings/);
  assert.match(page("change-orders-schedule-of-values.html"), /href="material-price-escalation\.html"/);
});

test("backcharges page: inputs labelled, phone labels match the header row, linked from paid short", () => {
  const html = page("construction-backcharges.html");
  for (const id of ["project", "gc", "reference", "received", "days", "notice", "cure", "backup", "items"]) assert.match(html, new RegExp(`<label for="${id}">`));
  const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
  const heads = [...table.matchAll(/<th role="columnheader" scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1].trim());
  const labels = JSON.parse(/const HEADS = (\[[^\]]*\])/.exec(html)[1]);
  assert.deepEqual(labels, heads);
  // The reference table is a plain guide table: every cell labelled with its column header.
  const at = html.indexOf("Common backcharges, and what to ask for");
  const ref = html.slice(html.indexOf("<table", at), html.indexOf("</table>", at));
  const rheads = [...ref.matchAll(/<th role="columnheader" scope="col">([^<]*)<\/th>/g)].map((m) => m[1]);
  for (const row of ref.split("</thead>")[1].match(/<tr[^>]*>[\s\S]*?<\/tr>/g)) {
    assert.deepEqual([...row.matchAll(/data-label="([^"]*)"/g)].map((m) => m[1]), rheads);
  }
  // Never tells a sub to waive money it has not received.
  assert.doesNotMatch(html, /sign an unconditional waiver for the (whole|full)/i);
  assert.match(page("paid-short.html"), /href="construction-backcharges\.html"/);
});

test("paid-short page: inputs labelled, phone labels match the header row, never suggests waiving money not received, linked from the guides", () => {
  const html = page("paid-short.html");
  for (const id of ["applied", "certified", "number", "project", "gc", "checks", "deductions"]) assert.match(html, new RegExp(`<label for="${id}">`));
  const heads = [...html.slice(html.indexOf('id="reconciler"')).matchAll(/<th role="columnheader" scope="col">([^<]*)<\/th>/g)].slice(0, 6).map((m) => m[1]);
  assert.ok(html.includes(`const HEADS = ${JSON.stringify(heads).replaceAll('","', '", "')};`), "HEADS matches the header row");
  assert.match(html, /Don't waive what you were not paid/);
  for (const name of ["conditional-vs-unconditional-lien-waivers.html", "prompt-payment-laws.html"]) assert.match(page(name), /href="paid-short\.html"/, name);
});

// The calculator's header once listed 15 guides, pushing step 1 below the fold on a 390 px phone
// (844 px down), and the waiver guide's listed 10. Every page now keeps a few picks in its header;
// the full list is the generated all-guides block (id="all-guides"), which the calculator and the
// waiver guide jump to.
test("every header keeps at most six links; the calculator and waiver guide jump to every guide", () => {
  for (const name of PAGES) {
    const html = page(name);
    const at = html.indexOf('<nav class="guides"');
    if (at < 0) continue;
    const links = html.slice(at, html.indexOf("</nav>", at)).match(/<a /g) || [];
    assert.ok(links.length <= 6, `${name}: header has ${links.length} links; add pages to nav.mjs GROUPS instead`);
  }
  for (const name of ["index.html", "conditional-vs-unconditional-lien-waivers.html"]) {
    const html = page(name);
    const nav = html.slice(html.indexOf('<nav class="guides"'), html.indexOf("</nav>", html.indexOf('<nav class="guides"')));
    assert.ok((nav.match(/<a /g) || []).length <= 5, `${name}: at most five header links`);
    assert.match(nav, /href="#all-guides"/, name);
    assert.match(html, /<nav class="all-guides" id="all-guides"/, name);
  }
});

test("waiver guide links the lien deadline calculator and the waiver checker, and the calculator links back", () => {
  const html = page("conditional-vs-unconditional-lien-waivers.html");
  assert.match(html, /href="\.\.\/mechanics-lien-deadline-calculator\/"/);
  assert.match(html, /href="\.\.\/lien-waiver-checker\/"/);
  const calc = readFileSync(new URL("../mechanics-lien-deadline-calculator/index.html", import.meta.url), "utf8");
  for (const p of ["conditional-vs-unconditional-lien-waivers.html", "prompt-payment-laws.html", "miller-act-payment-bond-claims.html"]) assert.ok(calc.includes(`href="../pay-app-guides/${p}"`), p);
});

test("Miller Act page: inputs labelled, statute and FAR linked with a read date, linked from the guides", () => {
  const html = page("miller-act-payment-bond-claims.html");
  for (const id of ["tier", "last-day", "today", "contract", "claimant", "furnished-to", "prime", "amount", "project", "contract-no"]) assert.match(html, new RegExp(`<label for="${id}">`), id);
  assert.match(html, /href="https:\/\/www\.law\.cornell\.edu\/uscode\/text\/40\/3133"/);
  assert.match(html, /href="https:\/\/www\.acquisition\.gov\/far\/28\.102-1"/);
  assert.match(html, /read 2026-11-25/);
  assert.match(html, /federal jobs only/);
  for (const name of ["prompt-payment-laws.html", "joint-checks.html", "conditional-vs-unconditional-lien-waivers.html"]) assert.match(page(name), /href="miller-act-payment-bond-claims\.html"/, name);
});

// Guides that carry FAQPage markup (polish, 2026-11-25; every guide since the
// second pass the same day). The list may only
// grow: a guide that answers the question people search should keep saying
// so in a form an answer engine can lift. Each question must also be an h3 in
// the page's visible "Common questions" section.
const FAQ_PAGES = [
  "california-preliminary-notice.html", "arizona-preliminary-notice.html", "florida-notice-to-owner.html", "michigan-notice-of-furnishing.html", "ohio-notice-of-furnishing.html", "notice-of-intent-to-lien.html", "utah-preliminary-notice.html", "washington-notice-to-owner.html", "oregon-notice-of-right-to-lien.html", "nevada-notice-of-right-to-lien.html", "texas-lien-notice.html", "north-carolina-notice-to-lien-agent.html", "certificate-of-insurance-for-subcontractors.html", "change-order-log.html", "change-orders-schedule-of-values.html",
  "conditional-vs-unconditional-lien-waivers.html", "gc-portal-billing.html",
  "electrical-contractor-billing.html", "mechanical-contractor-billing.html", "drywall-contractor-billing.html", "concrete-contractor-billing.html",
  "site-work-contractor-billing.html", "roofing-contractor-billing.html", "masonry-contractor-billing.html", "painting-contractor-billing.html",
  "finish-carpentry-contractor-billing.html", "flooring-contractor-billing.html", "glazing-contractor-billing.html", "steel-contractor-billing.html",
  "fire-protection-contractor-billing.html", "low-voltage-contractor-billing.html", "framing-contractor-billing.html", "plumbing-contractor-billing.html", "insulation-contractor-billing.html", "landscaping-contractor-billing.html", "demolition-contractor-billing.html",
  "front-loading-schedule-of-values.html", "how-to-fill-out-a-pay-application.html", "progress-billing.html",
  "how-to-write-an-rfi.html", "index.html", "joint-checks.html", "lien-waiver-forms-by-state.html",
  "lien-waiver-log.html", "lien-waiver-form.html", "miller-act-payment-bond-claims.html", "state-payment-bond-claims.html",
  "overbilling-underbilling.html", "paid-short.html", "construction-backcharges.html", "pencil-draw.html", "material-price-escalation.html", "pay-app-cash-forecast.html",
  "pay-application-checker.html", "pay-application-software-compared.html", "coconstruct-alternatives.html", "levelset-alternatives.html", "knowify-alternatives.html", "buildertrend-alternatives.html", "siteline-alternatives.html", "procore-alternatives.html", "subcontractor-prequalification.html",
  "pay-if-paid-clauses.html", "prompt-payment-laws.html", "retainage-explained.html",
  "retainage-in-quickbooks.html", "retainage-release.html", "retainage-tracker.html",
  "schedule-of-values-template.html", "construction-invoice-template.html", "change-order-template.html", "wip-schedule-template.html", "three-week-lookahead-template.html", "stored-materials-billing.html", "allowance-billing.html", "unit-price-billing.html", "mobilization-billing.html",
  "sworn-statement.html", "final-payment-affidavit.html", "tm-tickets.html", "punch-list.html", "daily-report-template.html", "submittal-log-template.html",
  "es-como-llenar-una-solicitud-de-pago.html",
  "es-renuncia-de-gravamen-condicional-e-incondicional.html",
  // state-forms.mjs: one page per state with statutory waiver forms
  ...["arizona", "california", "florida", "georgia", "massachusetts", "michigan", "mississippi", "missouri", "nevada", "texas", "utah", "wyoming"].map((s) => `${s}-lien-waiver-forms.html`),
  // bond-states.mjs: one page per state with public job bond claim steps (named in its nav group)
  ...readdirSync(new URL("./", import.meta.url)).filter((f) => /-payment-bond-claims\.html$|-public-job-lien-on-funds\.html$/.test(f) && f !== "state-payment-bond-claims.html" && f !== "miller-act-payment-bond-claims.html"),
];

test("guides with an FAQ keep FAQPage markup that matches visible questions", () => {
  // Compare in the HTML's own escaped form: no tag stripping or entity decoding here.
  const escape = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  for (const name of FAQ_PAGES) {
    const html = page(name);
    const block = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .flatMap((m) => { const d = JSON.parse(m[1]); return Array.isArray(d) ? d : d["@graph"] || [d]; })
      .find((d) => d["@type"] === "FAQPage");
    assert.ok(block, `${name}: no FAQPage JSON-LD`);
    const faq = html.match(/<section[^>]*id="faq"[^>]*>([\s\S]*?)<\/section>/);
    if (!faq) continue; // index.html: questions are derived by the site build from its own markup
    const visible = [...faq[1].matchAll(/<h3>([\s\S]*?)<\/h3>/g)].map((m) => m[1].trim());
    for (const q of block.mainEntity) assert.ok(visible.includes(escape(q.name)), `${name}: "${q.name}" not shown on the page`);
  }
});

test("every guide page carries an FAQ (a new guide ships with one)", () => {
  const all = readdirSync(new URL(".", import.meta.url)).filter((f) => f.endsWith(".html"));
  const missing = all.filter((f) => !FAQ_PAGES.includes(f));
  assert.deepEqual(missing, [], `add a "Common questions" section and FAQPage JSON-LD, then list the page in FAQ_PAGES: ${missing.join(", ")}`);
});

test("certificate of insurance guide: says the certificate is not the coverage, names each endorsement, cites and dates its sources", () => {
  const html = page("certificate-of-insurance-for-subcontractors.html");
  assert.match(html, /confers no rights on the certificate holder/);
  for (const form of ["CG 20 10", "CG 20 37", "CG 24 04", "CG 20 01"]) assert.match(html, new RegExp(form), form);
  assert.match(html, /read 2026-11-27/);
  assert.match(html, /secondary sources/);
  const links = [...html.matchAll(/href="(https:[^"]+)"/g)].map((m) => m[1]).filter((h) => !/marisstella|github\.com\/sponsors/.test(h) && !h.startsWith(APP_URL ?? "\0"));
  assert.ok(links.length >= 5, `only ${links.length} sources`);
  assert.match(page("index.html"), /href="certificate-of-insurance-for-subcontractors\.html"/);
});

test("RFI guide: drafter inputs labelled, wired to rfi.mjs, linked from the tools and the T&M page", () => {
  const html = page("how-to-write-an-rfi.html");
  for (const id of ["number", "project", "to", "from", "sent", "subject", "drawings", "spec", "question", "proposal", "impact", "due", "reason", "attachments", "out"]) assert.match(html, new RegExp(`<label for="${id}">`), id);
  assert.match(html, /from "\.\/rfi\.mjs"/);
  assert.match(html, /does not authorize extra work/);
  assert.match(html, /record\("guide_rfi_viewed"\)/);
  assert.match(html, /No warranty/);
  assert.match(page("tm-tickets.html"), /href="how-to-write-an-rfi\.html"/);
});

test("punch list page: inputs labelled, wired to punch.mjs, linked from retainage release and the construction page", () => {
  const html = page("punch-list.html");
  for (const id of ["pl-text", "pl-file", "pl-asof", "pl-ret", "em-gc", "em-pm", "em-project", "em-sub"]) assert.match(html, new RegExp(`<label for="${id}"`), id);
  assert.match(html, /from "\.\/punch\.mjs"/);
  assert.match(html, /record\("guide_punch_list_viewed"\)/);
  assert.match(html, /does not say your subcontract's conditions for payment or retainage are met/);
  assert.match(page("retainage-release.html"), /href="punch-list\.html"/);
  assert.match(readFileSync(new URL("../../platform/pages/industry-construction.mjs", import.meta.url), "utf8"), /pay-app-guides\/punch-list\.html/);
});

test("daily report page: inputs labelled, wired to daily.mjs, not a notice, linked from T&M tickets and the construction page", () => {
  const html = page("daily-report-template.html");
  for (const id of ["dr-date", "dr-project", "dr-company", "dr-gc", "dr-by", "dr-weather", "dr-high", "dr-low", "dr-lost", "dr-crew", "dr-work", "dr-delays", "dr-equipment", "dr-deliveries", "dr-visitors", "dr-safety", "dr-notes", "em-pm", "gp-dates", "gp-holidays", "gp-through"]) assert.match(html, new RegExp(`<label for="${id}"`), id);
  assert.match(html, /from "\.\/daily\.mjs"/);
  assert.match(html, /record\("guide_daily_report_viewed"\)/);
  assert.match(html, /It is not a notice of delay or a claim/);
  assert.match(html, /Do not backdate it/);
  assert.match(page("tm-tickets.html"), /href="daily-report-template\.html"/);
  assert.match(readFileSync(new URL("../../platform/pages/industry-construction.mjs", import.meta.url), "utf8"), /pay-app-guides\/daily-report-template\.html/);
});

test("submittal log page: inputs labelled, wired to submittals.mjs, not a notice, linked from the RFI page and the construction page", () => {
  const html = page("submittal-log-template.html");
  for (const id of ["sl-text", "sl-file", "sl-asof", "em-gc", "em-pm", "em-project", "em-sub"]) assert.match(html, new RegExp(`<label for="${id}"`), id);
  assert.match(html, /from "\.\/submittals\.mjs"/);
  assert.match(html, /record\("guide_submittal_log_viewed"\)/);
  assert.match(html, /It is not a notice of delay or a claim/);
  assert.match(html, /href="https:\/\/marisstella\.app\/payapps\/submittal-log-software"/);
  assert.match(page("how-to-write-an-rfi.html"), /href="submittal-log-template\.html"/);
  assert.match(readFileSync(new URL("../../platform/pages/industry-construction.mjs", import.meta.url), "utf8"), /pay-app-guides\/submittal-log-template\.html/);
});

test("the state bond claim table links each of its thirty-nine states and the District of Columbia to the legislature's own site, with the read date", () => {
  const html = page("state-payment-bond-claims.html");
  const start = html.indexOf('id="state-table"');
  const table = html.slice(start, html.indexOf("</table>", start));
  const rows = [...table.matchAll(/<tr><td data-label="State">([A-Z][a-z]+(?: [A-Z][a-z]+| of [A-Z][a-z]+)?)<\/td><td data-label="Statute"><a href="([^"]+)"/g)];
  assert.deepEqual(rows.map((r) => r[1]), ["Texas", "Florida", "New York", "Virginia", "Washington", "Arizona", "North Carolina", "Ohio", "Massachusetts", "Michigan", "Minnesota", "Nevada", "Oregon", "Idaho", "Maryland", "Missouri", "Utah", "Colorado", "Iowa", "Maine", "Louisiana", "Kansas", "Delaware", "Nebraska", "Rhode Island", "Montana", "North Dakota", "South Carolina", "South Dakota", "Alaska", "Wyoming", "Alabama", "California", "Oklahoma", "District of Columbia", "Pennsylvania", "New Jersey", "Kentucky", "Hawaii", "New Mexico"]);
  const official = /^https:\/\/(nmonesource\.com|data\.capitol\.hawaii\.gov|statutes\.capitol\.texas\.gov|www\.leg\.state\.fl\.us|www\.nysenate\.gov|law\.lis\.virginia\.gov|app\.leg\.wa\.gov|www\.azleg\.gov|www\.ncleg\.gov|codes\.ohio\.gov|malegislature\.gov|www\.legislature\.mi\.gov|www\.revisor\.mn\.gov|www\.leg\.state\.nv\.us|www\.oregonlegislature\.gov|legislature\.idaho\.gov|mgaleg\.maryland\.gov|revisor\.mo\.gov|le\.utah\.gov|leg\.colorado\.gov|www\.legis\.iowa\.gov|legislature\.maine\.gov|legis\.la\.gov|www\.ksrevisor\.gov|delcode\.delaware\.gov|nebraskalegislature\.gov|webserver\.rilegislature\.gov|mca\.legmt\.gov|www\.ndlegis\.gov|www\.scstatehouse\.gov|sdlegislature\.gov|www\.akleg\.gov|wyoleg\.gov|alison\.legislature\.state\.al\.us|leginfo\.legislature\.ca\.gov|www\.oscn\.net|code\.dccouncil\.gov|www\.palegis\.us|pub\.njleg\.gov|apps\.legislature\.ky\.gov)\//;
  for (const [, state, href] of rows) assert.match(href, official, state);
  assert.match(html, /2026-11-27/);
  // The statute text it was read from is kept beside it.
  const src = page("sources/state-bond-claims.txt");
  for (const cite of ["13-4-18", "13-4-19", "103D-324", "103D-325", "2253.047", "255.05", "137", "2.2-4341", "39.08.030", "34-223", "44A-27", "153.56", "129.207", "129.209", "Chapter149/Section29", "574.31", "339.035", "339.055", "279C.605", "279C.610", "54-1927", "17-108", "17-109", "107.170", "63G-6a-1103", "38-1b-202", "38-26-107", "38-26-105", "573.10", "573.15", "573.16", "title14sec871", "38:2242", "38:2247", "38:2246", "60-1111", "6962", "52-118.01", "52-118.02", "37-12-2", "37-12-5", "18-2-204", "18-2-206", "48-01.2-11", "48-01.2-12", "11-35-3030", "5-21-6", "36.25.010", "36.25.020", "16-6-113", "16-6-115", "16-6-116", "16-6-117", "39-1-1", "Section 9356", "Section 9502", "Section 9558", "Section 9300", "61 O.S. § 2", "regardless of tier", "2–201.02", "2–201.03", "Act 385", "§ 903(a), (d)", "5523", "2A:44-145", "2A:44-146", "376.230 Lien dissolved", "376.250", "376.260", "45A.190"]) assert.ok(src.includes(cite), cite);
  assert.match(html, /href="miller-act-payment-bond-claims\.html"/);
  assert.match(page("miller-act-payment-bond-claims.html"), /href="state-payment-bond-claims\.html"/);
});

test("each Spanish page is paired with its English page and says the app is in English", () => {
  const pairs = {
    "es-como-llenar-una-solicitud-de-pago.html": "how-to-fill-out-a-pay-application.html",
    "es-renuncia-de-gravamen-condicional-e-incondicional.html": "conditional-vs-unconditional-lien-waivers.html",
  };
  // What each translation must carry over unchanged from its English page: the worked example's
  // figures, or the statute sections and the date they were read.
  const sameAsEnglish = {
    "es-como-llenar-una-solicitud-de-pago.html": ["$158,500", "$79,850", "$7,985", "$71,865", "$31,500", "$40,365", "$86,635"],
    "es-renuncia-de-gravamen-condicional-e-incondicional.html": ["sectionNum=8132", "sectionNum=8134", "sectionNum=8136", "sectionNum=8138", "0713.20.html", "2026-11-24"],
  };
  for (const name of PAGES.filter((f) => f.startsWith("es-"))) {
    const html = page(name);
    const en = pairs[name];
    assert.ok(en, `${name}: add its English page to pairs`);
    assert.match(html, /^<!doctype html>\s*<html lang="es">/, name);
    assert.ok(html.includes(`<link rel="alternate" hreflang="en" href="./${en}">`), name);
    assert.ok(html.includes(`<link rel="alternate" hreflang="es" href="./${name}">`), name);
    assert.ok(page(en).includes(`<link rel="alternate" hreflang="es" href="./${name}">`), `${en} lacks its es alternate`);
    assert.ok(page(en).includes(`<link rel="alternate" hreflang="en" href="./${en}">`), `${en} lacks its en self alternate`);
    assert.match(html, /La aplicación está en inglés por ahora\./, name);
    assert.match(html, /sin revisión de un hablante nativo/, name);
    assert.ok(sameAsEnglish[name], `${name}: add what it must share with ${en} to sameAsEnglish`);
    for (const n of sameAsEnglish[name]) {
      assert.ok(html.includes(n) && page(en).includes(n), `${name}: ${n}`);
    }
    // Its FAQ markup in Spanish too, and the English page links back to it from the header.
    assert.match(html, /"@type": "FAQPage", "inLanguage": "es"/, name);
    assert.ok(page(en).includes(`<a href="${name}" hreflang="es" lang="es">`), `${en}: no header link to ${name}`);
  }
});
