// Build output checks: SEO tags, links, sitemap/llms.txt coverage, and the honesty rules in the copy.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, FEATURES, PLATFORMS, SITE_URL, TIERS } from "../src/content.mjs";
import { esc, STACK_MIN_COLUMNS, stackTables } from "../src/html.mjs";
import {
  ALTERNATIVES,
  AMAZON_CHECKED_ON,
  AMAZON_EXAMPLE,
  AMAZON_SKIPPED,
  AMAZON_TAX_QUOTE,
  AMAZON_TAX_URL,
  AMAZON_WITHHELD_TAX_CENTS,
  amazonLines,
  COGS_EXAMPLE,
  COMPARE_CHECKED_ON,
  cogsLines,
  DE_MINIMIS_ELECTION_TITLE,
  DE_MINIMIS_LIMIT_CENTS,
  DEDUCTION_LINES,
  DEPOP_CHECKED_ON,
  DEPOP_EXAMPLE,
  DEPOP_FEE_NEWS_QUOTE,
  DEPOP_FEE_NEWS_URL,
  DEPOSIT_EXAMPLE,
  depopLines,
  depositExampleFigures,
  EBAY_CHECKED_ON,
  EBAY_EXAMPLE,
  EBAY_FEES_QUOTE,
  EBAY_FEES_URL,
  EBAY_TAX_QUOTE,
  EBAY_TAX_URL,
  EQUIPMENT_EXAMPLE,
  ESTIMATE_DUE_DATES_2026,
  ESTIMATE_EXAMPLE,
  ESTIMATE_RESULT,
  ETSY_CHECKED_ON,
  ETSY_EXAMPLE,
  ETSY_FEES_URL,
  ETSY_LISTING_QUOTE,
  ETSY_TAX_URL,
  ETSY_TRANSACTION_QUOTE,
  ETSY_TRANSACTION_SHIPPING_QUOTE,
  ebayLines,
  ebayPublishedFeeCents,
  equipmentLine,
  etsyLines,
  etsyTransactionFeeCents,
  FACEBOOK_CHECKED_ON,
  FACEBOOK_EXAMPLE,
  FACEBOOK_FEE,
  FORM_1099K_EXAMPLE,
  facebookFeeCents,
  HOME_OFFICE_EXAMPLE,
  HOME_OFFICE_MAX_SQFT,
  HOME_OFFICE_RATE_CENTS,
  homeOfficeLines,
  MARKETPLACE_SELLER_STATES,
  MERCARI_1099K_URL,
  MERCARI_CHECKED_ON,
  MERCARI_COMPLETED_QUOTE,
  MERCARI_EXAMPLE,
  MERCARI_GROSS_QUOTE,
  MERCARI_SALES_TAX_QUOTE,
  MERCARI_SALES_TAX_URL,
  MILEAGE_EXAMPLE,
  MILEAGE_RATES,
  mercariLines,
  mileageLines,
  PERSONAL_ITEM_EXAMPLE,
  POSH_REMIT_QUOTE,
  POSH_REMIT_URL,
  POSHMARK_CHECKED_ON,
  POSHMARK_EXAMPLE,
  poshmarkFeeCents,
  poshmarkLines,
  SALES_TAX_CHECKED_ON,
  SELLER_COLLECTED_SALES,
  SHOTS,
  STOCK_EXAMPLE,
  STOCKX_CHECKED_ON,
  STOCKX_EXAMPLE,
  STOCKX_EXPORT_URL,
  STOCKX_FEE_BASE_QUOTE,
  STOCKX_FEES_QUOTE,
  STOCKX_FEES_URL,
  STOCKX_GROSS_QUOTE,
  STOCKX_HYPERWALLET_QUOTE,
  STOCKX_LEVEL1,
  STOCKX_LISTINGS_QUOTE,
  STOCKX_LIVE_QUOTE,
  STOCKX_TAX_URL,
  stockExampleFigures,
  stockxFees,
  stockxLines,
  TIKTOK_1099K_FAQ_URL,
  TIKTOK_CHECKED_ON,
  TIKTOK_EXAMPLE,
  tiktokLines,
  WHATNOT_1099K_QUOTE,
  WHATNOT_1099K_URL,
  WHATNOT_CHECKED_ON,
  WHATNOT_EXAMPLE,
  WHATNOT_FEE,
  WHATNOT_FEE_CHECK,
  WHATNOT_FEE_TAX_URL,
  WHATNOT_FEES_URL,
  WHATNOT_GIVEAWAY_QUOTE,
  WHATNOT_GIVEAWAY_URL,
  WHATNOT_PAYPAL_QUOTE,
  WHATNOT_SALES_TAX_QUOTE,
  WHATNOT_SALES_TAX_URL,
  whatnotLines,
  whatnotPublishedFeesCents,
} from "../src/pages.mjs";

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const htmlOf = (page) => read(fileFor(page.path));
// A real link, not just the address in the text: checks the exact href attribute.
const linksTo = (html, url) => html.includes(`href="${url}"`);

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

/** A served path under BASE_PATH → the file that serves it, or null for API endpoints. */
function fileForServed(path) {
  const rel = path.slice(BASE_PATH.length) || "/";
  if (rel.startsWith("/api/")) return null;
  if (/\.(txt|xml|css|svg|xlsx|webp|ics)$/.test(rel)) return rel.slice(1);
  return fileFor(rel.replace(/\/$/, "") || "/");
}

describe("pages", () => {
  test("home, six platform pages, pricing, early access, llms.txt and sitemap exist", () => {
    const paths = pages.map((p) => p.path);
    for (const p of [
      "/",
      "/pricing",
      "/early-access",
      "/faq",
      "/schedule-c-worksheet",
      "/platforms",
    ]) {
      assert.ok(paths.includes(p), p);
    }
    for (const p of PLATFORMS) assert.ok(paths.includes(`/platforms/${p.slug}`), p.slug);
    assert.deepEqual(
      PLATFORMS.map((p) => p.name),
      [
        "eBay",
        "Poshmark",
        "Mercari",
        "Whatnot",
        "Depop",
        "Etsy",
        "Shopify",
        "Amazon",
        "TikTok Shop",
        "Square",
        "PayPal",
        "Venmo",
        "Cash App",
        "Walmart",
        "Grailed",
        "StockX",
        "Vinted",
        "Reverb",
        "Discogs",
        "TCGplayer",
        "OfferUp",
      ],
    );
    for (const f of ["llms.txt", "llms-full.txt", "sitemap.xml", "robots.txt", "404.html"]) {
      assert.ok(existsSync(join(base(), f)), f);
    }
    assert.ok(existsSync(join(out, "_headers")));
  });

  test("each page: one h1, a title, a description, canonical (or noindex), valid JSON-LD", () => {
    for (const page of pages) {
      const html = htmlOf(page);
      assert.equal(html.match(/<h1[ >]/g)?.length, 1, `${page.path} h1`);
      assert.match(html, /<title>[^<]{5,70}<\/title>/, `${page.path} title`);
      const desc = /<meta name="description" content="([^"]+)">/.exec(html)?.[1];
      assert.ok(desc && desc.length <= 200, `${page.path} description`);
      if (page.noindex) assert.match(html, /noindex/);
      else
        assert.ok(
          html.includes(
            `<link rel="canonical" href="${SITE_URL}${page.path === "/" ? "/" : page.path}">`,
          ),
          page.path,
        );
      for (const m of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)) {
        JSON.parse(m[1]);
      }
      // No executable script anywhere (CSP is script-src 'none').
      assert.equal(
        html.replace(/<script type="application\/ld\+json">.*?<\/script>/g, "").includes("<script"),
        false,
      );
    }
  });

  test("every internal link resolves to a built file", () => {
    for (const page of pages) {
      const html = htmlOf(page);
      for (const m of html.matchAll(/(?:href|action)="(\/[^"#?]*)/g)) {
        assert.ok(m[1].startsWith(BASE_PATH), `${page.path}: ${m[1]} outside base path`);
        const file = fileForServed(m[1]);
        if (file) assert.ok(existsSync(join(base(), file)), `${page.path} → ${m[1]} (${file})`);
      }
    }
  });

  test("open: a sign-up link tagged with the page on home, every platform page and pricing", () => {
    // The pre-launch form on these pages is checked in test/launch.test.mjs.
    const withCta = ["/", "/pricing", ...PLATFORMS.map((p) => `/platforms/${p.slug}`)];
    for (const path of withCta) {
      const html = htmlOf(pages.find((p) => p.path === path));
      const from = encodeURIComponent(`seller-books-site${path === "/" ? "/home" : path}`);
      assert.ok(linksTo(html, `https://seller-books.marisstella.app/signup?from=${from}`), path);
      assert.ok(!html.includes("/api/early-access/subscribe"), `${path}: no list form once open`);
    }
    const ea = pages.find((p) => p.path === "/early-access");
    assert.ok(ea.noindex, "the old early-access page is kept for links but not indexed");
    assert.match(htmlOf(ea), /Early access is over/);
  });
});

describe("crawler files", () => {
  test("sitemap lists exactly the indexable pages", () => {
    const xml = read("sitemap.xml");
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const expected = pages
      .filter((p) => !p.noindex)
      .map((p) => `${SITE_URL}${p.path === "/" ? "/" : p.path}`);
    assert.deepEqual(locs, expected);
    assert.ok(!xml.includes("thanks"));
  });

  test("llms.txt links only to sitemap pages and states the honest framing", () => {
    const txt = read("llms.txt");
    const sitemap = read("sitemap.xml");
    for (const m of txt.matchAll(/\]\((https:[^)]+)\)/g)) {
      if (m[1].endsWith("llms-full.txt")) continue;
      assert.ok(sitemap.includes(`<loc>${m[1]}</loc>`), m[1]);
    }
    assert.match(txt, /^# Seller Books\n\n> /);
    assert.match(txt, /open now/);
    assert.match(txt, /not on sale yet/);
    assert.match(txt, /Sign up at https:\/\/seller-books\.marisstella\.app\/signup\./);
    assert.ok(!txt.includes("/early-access)"), "no link to the closed list");
    assert.match(txt, /not a tax adviser/);
    assert.match(txt, /working name/);
  });

  test("robots.txt allows the site, disallows the API, names AI crawlers and the sitemap", () => {
    const txt = read("robots.txt");
    assert.match(txt, /Disallow: \/seller-books\/api\//);
    for (const bot of ["ClaudeBot", "GPTBot", "PerplexityBot"])
      assert.match(txt, new RegExp(`User-agent: ${bot}`));
    assert.match(txt, /Sitemap: https:\/\/marisstella\.app\/seller-books\/sitemap\.xml/);
  });

  test("_headers sets a no-script CSP for the base path", () => {
    const h = readFileSync(join(out, "_headers"), "utf8");
    assert.match(h, /^\/seller-books\/\*$/m);
    assert.match(h, /script-src 'none'/);
    assert.match(h, /frame-ancestors 'none'/);
  });
});

describe("honesty rules", () => {
  const allText = () =>
    [...pages.map(htmlOf), read("llms.txt"), read("llms-full.txt")].join("\n").toLowerCase();

  // A botched find-and-replace once left "a buyerA last-day box ... lot:rsquo;s" on the cost of goods
  // page and "Rent (line 20b)ldquo;rentunder" on the antique mall page: an entity name with its "&"
  // lost shows as raw text to every reader. Any entity name must follow "&".
  test("no HTML entity has lost its ampersand", () => {
    const broken = /(?<![&a-z])(?:[lr][sd]quo|[mn]dash|nbsp|hellip|middot);/gi;
    for (const page of pages) {
      const found = htmlOf(page).match(broken);
      assert.equal(found, null, `${page.path}: entity without "&": ${found}`);
    }
  });

  test("every page says what is open, what is not on sale, and not tax advice", () => {
    for (const page of pages) {
      const html = htmlOf(page);
      assert.match(html, /is open now: free for one platform/, page.path);
      assert.match(html, /not on sale yet/, page.path);
      assert.match(html, /not a tax adviser/, page.path);
      // The catalogue's check.mjs refuses a page without it (PRODUCT_PLAYBOOK.md §5b).
      assert.match(html, /no warranty/i, page.path);
      // The catalogue's check.mjs budgets: a description a search result shows whole, a share card.
      assert.ok(
        page.description.length <= 160,
        `${page.path}: description is ${page.description.length} characters`,
      );
      assert.match(
        html,
        /<meta property="og:image" content="https:\/\/marisstella\.app\/seller-books\/assets\/og\.png">/,
        page.path,
      );
      assert.match(
        html,
        /href="https:\/\/seller-books\.marisstella\.app\/legal\/terms"/,
        page.path,
      );
    }
  });

  test("no testimonials, ratings, savings claims or fear marketing", () => {
    // The one guarantee allowed is the refund policy's own heading (/refunds renders the app's
    // docs/legal/refunds.md, a promise the app's terms bind it to); any other "guarantee" still fails.
    const text = allText().replaceAll("30-day money-back guarantee", "");
    for (const banned of [
      "testimonial",
      "aggregaterating",
      "reviewcount",
      "trusted by",
      "thousands of",
      "save you",
      "you'll save",
      "saves you",
      "audit-proof",
      "irs is watching",
      "irs is coming",
      "guarantee",
      "$600",
    ]) {
      assert.ok(!text.includes(banned), banned);
    }
  });

  test("$2,500 appears only as the de minimis safe harbor limit, never as a 1099-K amount", () => {
    // The old $600 / $2,500 / $5,000 1099-K phase-in amounts are fear marketing and no longer apply. The
    // equipment page states the de minimis safe harbor's $2,500, so the ban is on the figure outside that
    // context: every sentence (or table row) carrying it must name the de minimis limit or be about one item.
    const text = allText().replace(/<[^>]+>/g, " ");
    const sentences = text.split(/(?<=[.:?!])\s+|\n+/).filter((s) => s.includes("$2,500"));
    for (const s of sentences) {
      assert.ok(!/1099/.test(s), s);
      assert.match(s, /de minimis|or less an item|form 4562|over \$2,500/, s);
    }
  });

  test("$5,000 appears only as the startup cost deduction, never as a 1099-K amount", () => {
    // $5,000 was also an old 1099-K phase-in amount. The startup costs page states section 195's $5,000
    // deduction, so every sentence (or table row) carrying the figure must be about startup costs.
    const text = allText().replace(/<[^>]+>/g, " ");
    const sentences = text.split(/(?<=[.:?!])\s+|\n+/).filter((s) => s.includes("$5,000"));
    assert.ok(sentences.length > 0);
    for (const s of sentences) {
      assert.ok(!/1099/.test(s), s);
      assert.match(
        s,
        /start-?up|\$5,000 (limit|deduction|becomes|election)|180 months|under \$5,000|over \$5,000/,
        s,
      );
    }
  });

  test("1099-K: only the federal $20,000 / 200 threshold is stated", () => {
    const text = allText();
    for (const m of text.matchAll(/1099-k[^.]*\./g)) {
      const amounts = m[0].match(/\$[\d,]+/g) ?? [];
      for (const a of amounts) assert.equal(a, "$20,000", m[0]);
    }
    assert.match(text, /over \$20,000 and more than 200 transactions/);
  });

  test("the invented worked example adds up", () => {
    const html = htmlOf(pages.find((p) => p.path === "/"));
    assert.match(html, /An invented example/);
    assert.ok(Math.abs(40 - 6.1 - 5.25 - 8 - 20.65) < 1e-9);
    assert.match(html, /\$20\.65/);
  });
});

describe("the 1099-K page", () => {
  const page = () => pages.find((p) => p.path === "/1099-k");

  test("quotes box 1a's IRS definition and links the instructions", () => {
    const html = htmlOf(page());
    assert.match(html, /refunded amounts, shipping amounts, or any other amounts/);
    assert.ok(linksTo(html, "https://www.irs.gov/instructions/i1099k"));
    assert.ok(html.includes('"@type":"FAQPage"'));
  });

  test("the invented example adds up and is labelled invented", () => {
    const html = htmlOf(page());
    const { itemSales, shippingPaid, refunds, fees } = FORM_1099K_EXAMPLE;
    const usd = (n) => `$${n.toLocaleString("en-US")}`;
    assert.match(html, /An invented example/);
    assert.ok(html.includes(usd(itemSales + shippingPaid)));
    assert.ok(html.includes(usd(itemSales + shippingPaid - refunds - fees)));
    assert.ok(html.includes(usd(refunds + fees)));
  });

  test("linked from the Schedule C page, every footer and llms.txt", () => {
    const link = `href="${BASE_PATH}/1099-k"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/schedule-c-worksheet")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/1099-k)`));
  });
});

describe("the cost of goods sold page", () => {
  const page = () => pages.find((p) => p.path === "/cost-of-goods-sold");
  const usd = (n) => `$${n.toLocaleString("en-US")}`;

  test("quotes the IRS wording and links the instructions and Publication 334", () => {
    const html = htmlOf(page());
    assert.ok(linksTo(html, "https://www.irs.gov/instructions/i1040sc"));
    assert.ok(linksTo(html, "https://www.irs.gov/publications/p334"));
    assert.match(html, /you can choose not to keep an inventory/);
    assert.match(html, /\$31 million or less for the 3 prior tax years/);
    assert.match(html, /Freight-in, express-in, and cartage-in/);
    assert.ok(html.includes('"@type":"FAQPage"'));
  });

  test("the invented example follows Part III and is labelled invented", () => {
    const ex = COGS_EXAMPLE;
    const l = cogsLines(ex);
    assert.equal(l.line36, ex.purchases - ex.personalUse);
    assert.equal(l.line40, l.line35 + l.line36 + l.line39);
    assert.equal(l.line42, l.line40 - l.line41);
    assert.equal(l.line42, 5800, "1,800 + 6,250 - 2,250 by hand");
    const html = htmlOf(page());
    assert.match(html, /An invented example/);
    for (const n of [l.line35, l.line36, l.line40, l.line41, l.line42])
      assert.ok(html.includes(usd(n)), usd(n));
  });

  test("linked from the Schedule C page, every footer and llms.txt", () => {
    const link = `href="${BASE_PATH}/cost-of-goods-sold"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/schedule-c-worksheet")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/cost-of-goods-sold)`));
  });
});

describe("the mileage deduction page", () => {
  const page = () => pages.find((p) => p.path === "/mileage-deduction");

  test("its rates are the app's own, period for period", () => {
    const src = readFileSync(
      new URL("../../seller-books/src/shared/reference/mileage-rates.ts", import.meta.url),
      "utf8",
    );
    const app = [
      ...src.matchAll(
        /\{ from: "([\d-]+)", to: "([\d-]+)", cents: ([\d.]+), source: "([^"]+)" \}/g,
      ),
    ].map(([, from, to, cents, source]) => ({ from, to, cents: Number(cents), source }));
    assert.ok(app.length >= MILEAGE_RATES.length);
    assert.deepEqual(app.slice(-MILEAGE_RATES.length), MILEAGE_RATES, "the latest periods match");
  });

  test("the invented 2026 example prices each half at its own rate", () => {
    const m = mileageLines();
    assert.equal(m.firstHalfRate, 72.5);
    assert.equal(m.secondHalfRate, 76);
    assert.equal(m.byTripDate, 87000 + 114000, "1,200 x 72.5c + 1,500 x 76c by hand");
    assert.equal(m.allAtJanuaryRate, 195750);
    assert.equal(m.allAtJulyRate, 205200);
    assert.equal(m.miles, MILEAGE_EXAMPLE.firstHalfMiles + MILEAGE_EXAMPLE.secondHalfMiles);
    const html = htmlOf(page());
    assert.match(html, /An invented example/);
    for (const s of ["$2,010.00", "$1,957.50", "$2,052.00", "1,200 business miles", "2,700 miles"])
      assert.ok(html.includes(s), s);
    assert.ok(!html.includes("$1,200 business"), "miles are not dollars");
  });

  test("links the IRS rates page and Publication 463, with FAQ markup", () => {
    const html = htmlOf(page());
    assert.ok(linksTo(html, "https://www.irs.gov/tax-professionals/standard-mileage-rates"));
    assert.ok(linksTo(html, "https://www.irs.gov/publications/p463"));
    assert.ok(html.includes('"@type":"FAQPage"'));
  });

  test("linked from the Schedule C page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/mileage-deduction"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/schedule-c-worksheet")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/mileage-deduction)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/mileage-deduction`));
  });
});

describe("the home office and equipment page", () => {
  const page = () => pages.find((p) => p.path === "/home-office-and-equipment");
  const appSource = () =>
    readFileSync(
      new URL("../../seller-books/src/worker/services/books/schedule-c.ts", import.meta.url),
      "utf8",
    );

  test("its rate, square-foot cap, de minimis limit and statement title are the worksheet's own", () => {
    const src = appSource();
    const constant = (name) => {
      const m = src.match(new RegExp(`export const ${name} = ([^;]+);`));
      assert.ok(m, name);
      return m[1].trim();
    };
    assert.equal(
      Number(constant("HOME_OFFICE_RATE_CENTS").replaceAll("_", "")),
      HOME_OFFICE_RATE_CENTS,
    );
    assert.equal(
      Number(constant("HOME_OFFICE_MAX_SQFT").replaceAll("_", "")),
      HOME_OFFICE_MAX_SQFT,
    );
    assert.equal(
      Number(constant("DE_MINIMIS_LIMIT_CENTS").replaceAll("_", "")),
      DE_MINIMIS_LIMIT_CENTS,
    );
    assert.equal(constant("DE_MINIMIS_ELECTION_TITLE"), JSON.stringify(DE_MINIMIS_ELECTION_TITLE));
    // The same averaging and limit as the worksheet's homeOfficeLine30.
    assert.match(
      src,
      /Math\.round\(\(allowedSqft \* months\.size \* HOME_OFFICE_RATE_CENTS\) \/ 12\)/,
    );
    assert.match(src, /Math\.min\(fullCents, Math\.max\(0, line29Cents\)\)/);
    assert.match(src, /category === "equipment" && amountCents > DE_MINIMIS_LIMIT_CENTS/);
  });

  test("the invented examples add up by hand", () => {
    const h = homeOfficeLines();
    assert.equal(HOME_OFFICE_EXAMPLE.sqft, 150);
    assert.equal(h.averageSqft, 112.5, "150 sq ft x 9 months / 12");
    assert.equal(h.full, 56250, "112.5 x $5");
    assert.equal(h.limited, 40000, "held to $400 of line 29 profit");
    assert.equal(h.lost, 16250);
    assert.equal(h.yearCap, 150000, "300 sq ft x $5");
    assert.equal(
      homeOfficeLines({ sqft: 450, months: 12, thinProfitCents: 1e9 }).full,
      150000,
      "300 cap",
    );
    assert.equal(equipmentLine(250000), "Line 27b, its own row", "exactly the limit is de minimis");
    assert.equal(equipmentLine(250001), "Form 4562, then line 13");
    assert.deepEqual(
      EQUIPMENT_EXAMPLE.map((e) => equipmentLine(e.cents)),
      ["Line 27b, its own row", "Line 27b, its own row", "Form 4562, then line 13"],
    );
    const html = htmlOf(page());
    assert.match(html, /An invented example/);
    for (const s of [
      "$562.50",
      "$400.00",
      "$162.50",
      "$1,500.00",
      "112.5 sq ft average",
      "Laptop, $2,799.00",
    ])
      assert.ok(html.includes(s), s);
  });

  test("links the IRS pages, says what is not built, with FAQ markup", () => {
    const html = htmlOf(page());
    for (const url of [
      "https://www.irs.gov/publications/p587",
      "https://www.irs.gov/businesses/small-businesses-self-employed/faqs-simplified-method-for-home-office-deduction",
      "https://www.irs.gov/businesses/small-businesses-self-employed/tangible-property-final-regulations",
      "https://www.irs.gov/forms-pubs/about-form-4562",
    ])
      assert.ok(html.includes(url), url);
    assert.match(html, /choose Form 8829 and enter the home's costs/);
    assert.match(html, /not carried forward/);
    assert.ok(html.includes('"@type":"FAQPage"'));
  });

  test("linked from the Schedule C page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/home-office-and-equipment"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/schedule-c-worksheet")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/home-office-and-equipment)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/home-office-and-equipment`));
  });
});

describe("the quarterly estimated tax page", () => {
  const page = () => pages.find((p) => p.path === "/quarterly-estimated-tax");
  // The app's own engine (TypeScript, loaded by Node's type stripping: no build step, no dependency).
  const engine = () => import("../../seller-books/src/shared/estimated-tax.ts");
  const usd = (cents) =>
    `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  test("its 2026 due dates are the app's own", async () => {
    const { estimatedDueDates } = await engine();
    assert.deepEqual(estimatedDueDates(2026), ESTIMATE_DUE_DATES_2026);
  });

  test("the invented example's figures are what the app's engine gives", async () => {
    const { estimate } = await engine();
    const ex = ESTIMATE_EXAMPLE;
    const e = estimate({
      year: ex.year,
      filing: ex.filing,
      wages: 0,
      otherIncome: 0,
      asOf: `${ex.year}-12-31`,
      profitToDate: ex.profitToDate,
      withholding: 0,
      priorYearTax: ex.priorYearTax,
      priorAgiOver150k: false,
      paid: [0, 0, 0, 0],
    });
    const r = ESTIMATE_RESULT;
    assert.equal(e.projected.se.tax, r.seTax);
    assert.equal(e.projected.incomeTax, r.incomeTax);
    assert.equal(e.projected.total, r.total);
    const { current90, prior, required, priorPercent } = e.safeHarbor;
    assert.deepEqual(
      { current90, prior, required, priorPercent },
      { current90: r.current90, prior: r.prior, required: r.required, priorPercent: 100 },
    );
    assert.deepEqual(
      e.rows.map((x) => x.regularInstallment),
      r.regular,
    );
    assert.deepEqual(
      e.rows.map((x) => x.annualizedInstallment),
      r.annualized,
    );
    assert.equal(
      r.annualized.reduce((a, b) => a + b, 0),
      r.required,
      "both methods reach the required payment by January",
    );
    const ne = Math.round(ex.profitToDate[3] * 0.9235);
    assert.equal(
      r.seTax,
      Math.round(ne * 0.124) + Math.round(ne * 0.029),
      "15.3% of 92.35% by hand",
    );
  });

  test("the page shows the example, the dates and the safe harbours, and links the IRS", () => {
    const html = htmlOf(page());
    assert.match(html, /An invented example/);
    for (const n of [
      ESTIMATE_RESULT.total,
      ESTIMATE_RESULT.required,
      ...ESTIMATE_RESULT.annualized,
    ])
      assert.ok(html.includes(usd(n)), usd(n));
    for (const s of [
      "April 15, 2026",
      "June 15, 2026",
      "September 15, 2026",
      "January 15, 2027",
      "110%",
      "$184,500",
    ])
      assert.ok(html.includes(s), s);
    for (const u of [
      "https://www.irs.gov/forms-pubs/about-form-1040-es",
      "https://www.irs.gov/forms-pubs/about-form-2210",
      "https://www.irs.gov/forms-pubs/about-schedule-se-form-1040",
      "https://www.irs.gov/publications/p505",
    ])
      assert.ok(html.includes(u), u);
    assert.ok(html.includes('"@type":"FAQPage"'));
    assert.doesNotMatch(html, /\baudit/i, "no fear marketing");
  });

  test("linked from the Schedule C page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/quarterly-estimated-tax"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/schedule-c-worksheet")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/quarterly-estimated-tax)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/quarterly-estimated-tax`));
    assert.ok(read("llms-full.txt").includes("Schedule AI"));
  });
});

describe("pricing tiers", () => {
  test("move up by order volume and platforms; annual is ten months", () => {
    for (let i = 1; i < TIERS.length; i++) {
      assert.ok(TIERS[i].monthly > TIERS[i - 1].monthly);
      assert.ok(TIERS[i].orders > TIERS[i - 1].orders);
    }
    for (const t of TIERS) assert.equal(t.annual, t.monthly * 10, t.key);
    assert.ok(
      TIERS[0].monthly >= 10 && TIERS[0].monthly <= 20,
      "entry tier sits in the $10–20 wedge",
    );
  });

  test("pricing page shows the Free plan, every tier, and says paid plans are not on sale", () => {
    const html = htmlOf(pages.find((p) => p.path === "/pricing"));
    for (const t of TIERS) assert.ok(html.includes(`$${t.monthly}`), t.key);
    assert.match(html, /<h2>Free<\/h2>/);
    assert.match(html, /not on sale yet/);
    assert.match(html, /nothing is charged/);
    assert.ok(!/[Pp]roposed/.test(html), "no 'proposed' once the prices are the app's");
  });
});

describe("the reseller tax deductions page", () => {
  const page = () => pages.find((p) => p.path === "/reseller-tax-deductions");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("every expense category the app has, in its order, on the worksheet's own line", () => {
    const enums = appFile("src/shared/enums.ts");
    const cats = enums
      .match(/export const EXPENSE_CATEGORIES = \[([^\]]+)\]/)[1]
      .match(/"([a-z_]+)"/g)
      .map((c) => c.slice(1, -1));
    assert.deepEqual(
      DEDUCTION_LINES.map((d) => d.category),
      cats,
    );
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    const map = sc.match(/export const EXPENSE_LINE[^{]*\{([^}]+)\}/)[1];
    for (const d of DEDUCTION_LINES) {
      const m = map.match(new RegExp(`\\b${d.category}: "([^"]+)"`));
      assert.ok(m, d.category);
      assert.equal(m[1].split(":")[0], d.line, d.category);
    }
    // What the page says about fees, meals and equipment is what the worksheet does.
    assert.match(sc, /f\.kind === "advertising" \? "8" : "10"/);
    assert.match(sc, /Math\.round\(mealsFull \/ 2\)/);
    assert.match(sc, /DE_MINIMIS_LIMIT_CENTS = 250_000/);
  });

  test("names the lines, the cost of goods route and the IRS sources, with FAQ markup", () => {
    const html = htmlOf(page());
    for (const s of [
      "Commissions and fees",
      "Promoted or boosted listings",
      "Poly mailers",
      `href="${BASE_PATH}/cost-of-goods-sold"`,
      `href="${BASE_PATH}/mileage-deduction"`,
      "https://www.irs.gov/instructions/i1040sc",
      "https://www.irs.gov/publications/p334",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
    assert.doesNotMatch(html, /\d+(\.\d+)?% (fee|commission)/, "no fee percentages");
  });

  test("linked from the Schedule C page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/reseller-tax-deductions"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/schedule-c-worksheet")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/reseller-tax-deductions)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/reseller-tax-deductions`));
  });
});

describe("the sales tax for resellers page", () => {
  const page = () => pages.find((p) => p.path === "/reseller-sales-tax");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("the seller-collected sales it lists are the app's seller-collected channels, in order", () => {
    const src = appFile("src/shared/sales-tax.ts");
    const channels = src
      .match(/export const SELLER_TAX_CHANNELS = \[([^\]]+)\]/)[1]
      .match(/"([a-z_]+)"/g)
      .map((c) => c.slice(1, -1));
    assert.deepEqual(
      SELLER_COLLECTED_SALES.map((s) => s.channel),
      channels,
    );
    // The marketplaces the page names as collecting are not in the app's seller-collected set.
    for (const m of [
      "ebay",
      "poshmark",
      "mercari",
      "whatnot",
      "depop",
      "etsy",
      "amazon",
      "grailed",
      "stockx",
      "vinted",
      "reverb",
      "offerup",
    ])
      assert.ok(!channels.includes(m), m);
  });

  test("one row per state on the SSTGB chart that answers it, with the sources linked", () => {
    const html = htmlOf(page());
    assert.equal(MARKETPLACE_SELLER_STATES.length, 27);
    assert.ok(
      !MARKETPLACE_SELLER_STATES.some((s) => s.state === "Illinois"),
      "Illinois' row is blank",
    );
    for (const s of MARKETPLACE_SELLER_STATES)
      assert.ok(html.includes(`<th scope="row">${s.state}</th>`), s.state);
    for (const u of [
      "https://www.streamlinedsalestax.org/for-businesses/marketplace-sellers",
      "https://www.streamlinedsalestax.org/for-businesses/remote-seller-faqs/remote-seller-state-guidance",
      "https://www.streamlinedsalestax.org/for-businesses/exemptions",
      "https://comptroller.texas.gov/taxes/sales/marketplace-providers.php",
      '"@type":"FAQPage"',
      SALES_TAX_CHECKED_ON,
    ])
      assert.ok(html.includes(u), u);
    assert.match(html, /does not decide/);
  });

  test("linked from the deductions page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/reseller-sales-tax"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/reseller-tax-deductions")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/reseller-sales-tax)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/reseller-sales-tax`));
  });
});

describe("the personal items or business page", () => {
  const page = () => pages.find((p) => p.path === "/personal-items-or-business");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("the IRS's couch, the 2025 entry space and the older lines, with sources and FAQ markup", () => {
    const html = htmlOf(page());
    assert.deepEqual(PERSONAL_ITEM_EXAMPLE, { paid: 1000, sold: 700 });
    for (const s of [
      "entry space at the top of Schedule 1",
      "line 8z",
      "line 24z",
      "Form 8949",
      "line 8j",
      "$1,000",
      "$700",
      "$300 loss is not deducted",
      "over $20,000 and more than 200 transactions",
      "https://www.irs.gov/instructions/i1040gi",
      "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
    assert.match(html, /read through search excerpts 2026-11-27/);
    assert.ok(html.includes("you do not need bookkeeping software"), "says who does not need it");
  });

  test("what it says the app does, the app does", () => {
    // Personal-use stock comes off line 36; a sale can be deleted.
    assert.match(
      appFile("src/worker/services/books/schedule-c.ts"),
      /const line36 = purchases - personalUse/,
    );
    assert.match(appFile("src/worker/routes/org/sales.ts"), /routes\.delete\("\/:id", requireRole/);
    assert.match(appFile("src/shared/enums.ts"), /"personal_use"/);
  });

  test("linked from the 1099-K page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/personal-items-or-business"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/1099-k")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/personal-items-or-business)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/personal-items-or-business`));
  });
});

describe("the Facebook Marketplace taxes page", () => {
  const page = () => pages.find((p) => p.path === "/facebook-marketplace-taxes");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("the fee, its minimum and the worked orders, by hand", () => {
    assert.deepEqual(FACEBOOK_FEE, { rate: 0.1, minimumCents: 80 });
    assert.equal(facebookFeeCents(4800), 480);
    assert.equal(facebookFeeCents(600), 80);
    assert.equal(facebookFeeCents(800), 80);
    assert.equal(facebookFeeCents(801), 80);
    assert.equal(facebookFeeCents(900), 90);
    assert.deepEqual(
      FACEBOOK_EXAMPLE.map((r) => r.orderCents),
      [4800, 600],
    );
    const html = htmlOf(page());
    for (const s of ["$48.00", "$4.80", "$43.20", "$6.00", "$0.60", "$0.80", "$5.20"])
      assert.ok(html.includes(s), s);
  });

  test("sources, the threshold, the dated read and FAQ markup", () => {
    const html = htmlOf(page());
    for (const s of [
      "https://www.facebook.com/legal/merchant_policies",
      "https://www.facebook.com/business/help/225860631518504",
      "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information",
      "over $20,000 and more than 200 transactions",
      "10% per transaction",
      "Local pickup has no fee",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
    assert.match(FACEBOOK_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(html.includes(`read through search excerpts ${FACEBOOK_CHECKED_ON}`));
  });

  test("what it says the app does, the app does", () => {
    const sales = appFile("src/worker/routes/org/sales.ts");
    for (const f of ["paymentFeeCents", "shippingLabelCents", "shippingChargedCents", "itemId"])
      assert.ok(sales.includes(f), f);
    // Typed-in sales count orders, not platforms.
    assert.match(appFile("src/shared/enums.ts"), /billing counts platforms by import/);
    assert.match(appFile("src/shared/reconcile-payouts.ts"), /names no platform/);
    for (const imp of ["venmo", "paypal", "cashapp"])
      assert.ok(
        existsSync(
          new URL(`../../seller-books/src/worker/services/importers/${imp}.ts`, import.meta.url),
        ),
        imp,
      );
  });

  test("linked from the 1099-K page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/facebook-marketplace-taxes"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/1099-k")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/facebook-marketplace-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/facebook-marketplace-taxes`));
  });
});

describe("the Poshmark taxes page", () => {
  const page = () => pages.find((p) => p.path === "/poshmark-taxes");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("the example is the importer's own fixture, row for row", () => {
    const [head, ...lines] = appFile("test/fixtures/poshmark-my-sales-report.csv")
      .trim()
      .split("\n");
    const cols = head.split(",");
    const at = (row, name) => row.split(",")[cols.indexOf(name)];
    const money = (v) => Math.round(Number(v.replace("$", "")) * 100);
    const sold = lines.filter((l) => at(l, "Order Status") !== "Cancelled");
    assert.equal(sold.length, POSHMARK_EXAMPLE.length);
    sold.forEach((l, i) => {
      const r = POSHMARK_EXAMPLE[i];
      assert.ok(r.title.startsWith(at(l, "Listing Title")), r.title);
      assert.equal(r.priceCents, money(at(l, "Order Price")));
      assert.equal(r.discountCents, money(at(l, "Seller Shipping Discount")));
      assert.equal(money(at(l, "Upgraded Shipping Label Fee")), 0);
      assert.equal(r.texasCents, money(at(l, "Texas Seller Fee Tax")));
      assert.equal(r.netCents, money(at(l, "Net Earnings")));
    });
    // The importer derives the fee the same way, and files discounts as postage and fees on line 10.
    const imp = appFile("src/worker/services/importers/poshmark.ts");
    assert.match(imp, /price - shipDiscount - upgraded - texas - net/);
    assert.match(imp, /shippingLabelCents: shipDiscount \+ upgraded/);
    assert.match(imp, /\/cancel\//);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /add\("27b:postage", s\.shippingLabelCents\)/);
    assert.match(sc, /gross \+= s\.itemCents \+ s\.shippingChargedCents/);
  });

  test("the fees and Schedule C lines, by hand", () => {
    assert.deepEqual(POSHMARK_EXAMPLE.map(poshmarkFeeCents), [960, 600, 295, 295]);
    assert.deepEqual(poshmarkLines(), {
      line1: 10000,
      poshFee: 2150,
      texas: 6,
      line10: 2156,
      line27b: 199,
      net: 7645,
    });
    const L = poshmarkLines();
    assert.equal(L.line1 - L.line10 - L.line27b, L.net);
    const html = htmlOf(page());
    for (const s of ["$100.00", "$21.56", "$21.50", "$0.06", "$1.99", "$76.45", "$9.60", "$2.95"])
      assert.ok(html.includes(s), s);
  });

  test("no Poshmark rate stated as fact; sources and the dated check", () => {
    const html = htmlOf(page());
    assert.match(POSHMARK_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(html.includes(`did not load when we checked (${POSHMARK_CHECKED_ON})`));
    assert.ok(html.includes("we state no rate as Poshmark's"));
    for (const s of [
      POSH_REMIT_URL,
      POSH_REMIT_QUOTE,
      "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information",
      "over $20,000 and more than 200 transactions",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
    // Poshmark's tax is the marketplace's in the app's sales tax report.
    const st = appFile("src/shared/sales-tax.ts");
    assert.match(st, /eBay, Poshmark, Mercari/);
    assert.ok(!/"poshmark"/.test(st.slice(st.indexOf("SELLER_COLLECTED"), st.indexOf("]);"))));
  });

  test("linked from the Poshmark platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/poshmark-taxes"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/platforms/poshmark")).includes(link));
    assert.ok(
      htmlOf(pages.find((p) => p.path === "/platforms/poshmark")).includes(
        "one month worked through",
      ),
    );
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/poshmark-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/poshmark-taxes`));
  });
});

describe("the eBay taxes page", () => {
  const page = () => pages.find((p) => p.path === "/ebay-taxes");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
  // A CSV line with quoted fields ("1,250.00", doubled quotes inside a title).
  const cells = (line) => {
    const out = [];
    let cur = "";
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q && c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = !q;
      else if (c === "," && !q) {
        out.push(cur);
        cur = "";
      } else cur += c;
    }
    out.push(cur);
    return out;
  };

  test("the example is the importer's own fixture, row for row", () => {
    const lines = appFile("test/fixtures/ebay-transaction-report.csv").split("\n");
    const hi = lines.findIndex((l) => l.startsWith('"Transaction creation date"'));
    const cols = cells(lines[hi]);
    const rows = lines
      .slice(hi + 1)
      .filter((l) => l.startsWith('"') && !l.startsWith('"Report generated'))
      .map(cells);
    const at = (r, name) => r[cols.indexOf(name)];
    const money = (v) => (v === "--" ? 0 : Math.round(Number(v.replace(/[$,]/g, "")) * 100)) || 0;
    const neg = (v) => -money(v) || 0;
    const usd = rows.filter((r) => at(r, "Transaction currency") === "USD");
    const orders = usd.filter((r) => at(r, "Type") === "Order");
    assert.equal(orders.length, EBAY_EXAMPLE.orders.length);
    orders.forEach((r, i) => {
      const o = EBAY_EXAMPLE.orders[i];
      assert.equal(o.itemCents, money(at(r, "Item subtotal")));
      assert.equal(o.shippingCents, money(at(r, "Shipping and handling")));
      assert.equal(o.taxCents, money(at(r, "eBay collected tax")));
      assert.equal(o.feeCents.fixed, neg(at(r, "Final Value Fee - fixed")));
      assert.equal(o.feeCents.variable, neg(at(r, "Final Value Fee - variable")));
      assert.equal(o.feeCents.international, neg(at(r, "International fee")));
      assert.equal(o.netCents, money(at(r, "Net amount")));
    });
    const [refund] = usd.filter((r) => at(r, "Type") === "Refund");
    assert.equal(EBAY_EXAMPLE.refund.grossCents, -money(at(refund, "Gross transaction amount")));
    assert.equal(EBAY_EXAMPLE.refund.taxCents, -money(at(refund, "eBay collected tax")));
    assert.equal(
      EBAY_EXAMPLE.refund.feeCreditCents,
      money(at(refund, "Final Value Fee - variable")),
    );
    assert.equal(EBAY_EXAMPLE.refund.netCents, money(at(refund, "Net amount")));
    const [label] = usd.filter((r) => at(r, "Type") === "Shipping label");
    assert.equal(EBAY_EXAMPLE.labelCents, -money(at(label, "Net amount")));
    const [promo] = usd.filter((r) => at(r, "Type") === "Other fee");
    assert.match(at(promo, "Description"), /Promoted Listings/);
    assert.equal(EBAY_EXAMPLE.promotedCents, -money(at(promo, "Net amount")));
    // Nothing else reaches the books: the rest is a payout (skipped) and the GBP sale (skipped).
    assert.deepEqual(
      rows.filter((r) => !usd.includes(r) || at(r, "Type") === "Payout").map((r) => at(r, "Type")),
      ["Payout", "Order"],
    );
    // The importer does what the page says.
    const imp = appFile("src/worker/services/importers/ebay.ts");
    assert.match(imp, /type === "payout" \|\| type === "transfer"/);
    assert.match(imp, /only USD is supported/);
    assert.match(imp, /refundCents: Math\.max\(0, \(gross \?\? abs\(net\) \?\? 0\) - taxBack\)/);
    assert.match(imp, /\/promot\|advert\|ad fee\//);
    assert.match(imp, /itemCents: abs\(parseMoney\(row\.get\("itemSubtotal"\)\)\)/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /gross \+= s\.itemCents \+ s\.shippingChargedCents/);
    assert.match(sc, /if \(c\.kind === "shipping_label"\) add\("27b:postage", c\.amountCents\)/);
    assert.match(sc, /add\(c\.kind === "advertising" \? "8" : "10", c\.amountCents\)/);
  });

  test("the Schedule C lines and eBay's published rate, by hand", () => {
    assert.deepEqual(ebayLines(), {
      line1: 129500,
      line2: 4500,
      line8: 1240,
      line10: 18768,
      line27b: 875,
      tax: 8143,
      net: 104117,
    });
    const L = ebayLines();
    assert.equal(L.line1 - L.line2 - L.line8 - L.line10 - L.line27b, L.net);
    // 13.6% of $48.30 is $6.5688, so $6.57, plus $0.40 on an order over $10; $0.30 at $10 or less.
    assert.equal(ebayPublishedFeeCents(4830), 697);
    assert.equal(ebayPublishedFeeCents(1000), 136 + 30);
    const html = htmlOf(page());
    for (const s of [
      "$1,295.00",
      "$45.00",
      "$12.40",
      "$187.68",
      "$8.75",
      "$81.43",
      "$1,041.17",
      "$6.57",
      "$6.97",
      "$1,062.72",
    ])
      assert.ok(html.includes(s), s);
  });

  test("eBay's words quoted with their sources; fixture fees called invented", () => {
    const html = htmlOf(page());
    assert.match(EBAY_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const s of [
      EBAY_FEES_URL,
      EBAY_TAX_URL,
      EBAY_FEES_QUOTE,
      EBAY_TAX_QUOTE,
      "Its fees are made up, not eBay's rates",
      "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information",
      "over $20,000 and more than 200 transactions",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
  });

  test("linked from the eBay platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/ebay-taxes"`;
    const plat = htmlOf(pages.find((p) => p.path === "/platforms/ebay"));
    assert.ok(plat.includes(link));
    assert.ok(plat.includes("one Transaction report worked through"));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/ebay-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/ebay-taxes`));
  });
});

describe("the Whatnot taxes page", () => {
  const page = () => pages.find((p) => p.path === "/whatnot-taxes");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("the example is the importer's own fixture, row for row", () => {
    const [head, ...lines] = appFile("test/fixtures/whatnot-orders-report.csv").trim().split("\n");
    const cols = head.split(",");
    const at = (row, name) => row.split(",")[cols.indexOf(name)];
    const money = (v) => Math.round(Number(v || "0") * 100);
    const usd = lines.filter((l) => at(l, "Transaction Currency") === "USD");
    assert.equal(lines.length - usd.length, 1);
    assert.equal(usd.length, WHATNOT_EXAMPLE.length);
    const kindOf = (l) => {
      const t = at(l, "Transaction Type");
      if (t === "Tips") return "tip";
      if (t === "Order Refund") return "refund";
      if (t === "Shipping Charge") return "label";
      return /Giveaway/.test(at(l, "Buy Format")) ? "giveaway" : "sale";
    };
    usd.forEach((l, i) => {
      const r = WHATNOT_EXAMPLE[i];
      assert.equal(r.kind, kindOf(l), r.title);
      assert.equal(r.amountCents, money(at(l, "Transaction Amount")), r.title);
      const fees = [
        "Commission Fee",
        "Payment Processing Fee",
        "Tax on Commission",
        "Tax on Payment Processing Fee",
      ]
        .map((c) => money(at(l, c)))
        .reduce((a, b) => a + b, 0);
      assert.equal(r.feesCents, fees, r.title);
      if (r.kind === "label") assert.equal(r.shipCents, -r.amountCents);
      else assert.equal(r.shipCents, money(at(l, "Shipping Fee")), r.title);
      if (r.kind === "sale" || r.kind === "giveaway")
        assert.equal(r.priceCents, money(at(l, "Post Coupon Price")), r.title);
      // The importer's rule for a tip with no price columns: amount plus fees.
      if (r.kind === "tip") assert.equal(r.priceCents, r.amountCents + r.feesCents);
      if (r.kind !== "refund" && r.kind !== "label")
        assert.equal(r.priceCents - r.feesCents - r.shipCents, r.amountCents, r.title);
    });
    const imp = appFile("src/worker/services/importers/whatnot.ts");
    assert.match(imp, /price = amount \+ sumFees\(fees\) \+ sellerShip/);
    assert.match(imp, /shippingLabelCents: sellerShip/);
    assert.match(imp, /kind: "shipping_label"/);
    assert.match(imp, /only USD is supported/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /else returns \+= s\.refundCents/);
    assert.match(sc, /if \(c\.kind === "shipping_label"\) add\("27b:postage", c\.amountCents\)/);
  });

  test("the Schedule C lines, by hand", () => {
    assert.deepEqual(whatnotLines(), {
      line1: 10500,
      line2: 4000,
      line10: 1275,
      line27b: 624,
      net: 4601,
    });
    const L = whatnotLines();
    assert.equal(L.line1 - L.line2 - L.line10 - L.line27b, L.net);
    const html = htmlOf(page());
    for (const s of ["$105.00", "$40.00", "$12.75", "$6.24", "$46.01", "$9.07", "$0.13", "$4.99"])
      assert.ok(html.includes(s), s);
  });

  test("Whatnot's own words, quoted with their sources and the dated check", () => {
    const html = htmlOf(page());
    assert.match(WHATNOT_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");
    for (const s of [
      WHATNOT_1099K_URL,
      WHATNOT_SALES_TAX_URL,
      WHATNOT_FEE_TAX_URL,
      WHATNOT_GIVEAWAY_URL,
      "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
    for (const q of [
      WHATNOT_1099K_QUOTE,
      WHATNOT_SALES_TAX_QUOTE,
      WHATNOT_GIVEAWAY_QUOTE,
      WHATNOT_PAYPAL_QUOTE,
    ])
      assert.ok(html.includes(q) || html.includes(quoted(q)), q);
    for (const u of [
      WHATNOT_1099K_URL,
      WHATNOT_SALES_TAX_URL,
      WHATNOT_FEE_TAX_URL,
      WHATNOT_GIVEAWAY_URL,
    ])
      assert.match(u, /^https:\/\/help\.whatnot\.com\/hc\/en-us\/articles\/\d+-/);
  });

  test("the two sales' fees match Whatnot's published US rates and the fixture's fee columns", () => {
    const [head, ...lines] = appFile("test/fixtures/whatnot-orders-report.csv").trim().split("\n");
    const cols = head.split(",");
    const at = (row, name) => row.split(",")[cols.indexOf(name)];
    const money = (v) => Math.round(Number(v || "0") * 100);
    assert.deepEqual(WHATNOT_FEE, {
      commissionRate: 0.08,
      processingRate: 0.029,
      processingFixedCents: 30,
    });
    for (const r of WHATNOT_FEE_CHECK) {
      const row = lines.find((l) => at(l, "Listing Title").startsWith(r.title));
      assert.ok(row, r.title);
      assert.equal(r.priceCents, money(at(row, "Post Coupon Price")), r.title);
      assert.equal(r.buyerPaidCents, money(at(row, "Buyer Paid")), r.title);
      assert.equal(r.commissionCents, money(at(row, "Commission Fee")), r.title);
      assert.equal(r.processingCents, money(at(row, "Payment Processing Fee")), r.title);
      assert.deepEqual(
        whatnotPublishedFeesCents(r),
        [r.commissionCents, r.processingCents],
        r.title,
      );
      const ex = WHATNOT_EXAMPLE.find((e) => e.title.startsWith(r.title));
      const feeTax =
        money(at(row, "Tax on Commission")) + money(at(row, "Tax on Payment Processing Fee"));
      assert.equal(ex.feesCents, r.commissionCents + r.processingCents + feeTax, r.title);
    }
    const html = htmlOf(page());
    assert.ok(html.includes(`href="${WHATNOT_FEES_URL}"`));
    assert.match(
      WHATNOT_FEES_URL,
      /^https:\/\/help\.whatnot\.com\/hc\/en-us\/articles\/4847069165965-/,
    );
    for (const x of [
      "$2.00 commission on $25.00",
      "$1.23 processing on the buyer's $32.05",
      "$6.00 commission on $75.00",
      "$2.94 processing on the buyer's $91.18",
      "21 September 2026",
    ])
      assert.ok(html.includes(x), x);
  });

  test("linked from the Whatnot platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/whatnot-taxes"`;
    assert.ok(
      htmlOf(pages.find((p) => p.path === "/platforms/whatnot")).includes(
        "one week worked through",
      ),
    );
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/whatnot-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/whatnot-taxes`));
  });
});

describe("the Mercari taxes page", () => {
  const page = () => pages.find((p) => p.path === "/mercari-taxes");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("the example is the importer's own fixture: its completed rows, dated by Completed Date", () => {
    const [head, ...lines] = appFile("test/fixtures/mercari-sales-report.csv").trim().split("\n");
    const cells = (l) => l.slice(1, -1).split('","');
    const cols = cells(head);
    const at = (row, name) => cells(row)[cols.indexOf(name)];
    const money = (v) => Math.round(Number(v) * 100);
    const done = lines.filter(
      (l) =>
        at(l, "Order Status") === "Completed" &&
        /^\d{4}-\d{2}-\d{2}$/.test(at(l, "Completed Date")),
    );
    assert.equal(done.length, MERCARI_EXAMPLE.length);
    done.forEach((l, i) => {
      const r = MERCARI_EXAMPLE[i];
      assert.equal(r.title, at(l, "Item Title"));
      assert.equal(r.sold, at(l, "Sold Date"));
      assert.equal(r.completed, at(l, "Completed Date"));
      assert.equal(r.itemCents, money(at(l, "Item Price")));
      assert.equal(r.buyerShipCents, money(at(l, "Buyer Shipping Fee")));
      assert.equal(r.sellerShipCents, money(at(l, "Seller Shipping Fee")));
      assert.equal(r.feeCents, money(at(l, "Mercari Selling Fee")));
      assert.equal(money(at(l, "Payment Processing Fee")), 0);
      assert.equal(r.adjustmentCents, money(at(l, "Shipping Adjustment Fee")));
      assert.equal(r.salesTaxCents, money(at(l, "Sales Tax Charged to Buyer")));
      assert.equal(r.netCents, money(at(l, "Net Seller Proceeds")));
      // Each row reconciles as the importer checks it: item − fees − seller shipping = net.
      assert.equal(r.itemCents - r.feeCents - r.adjustmentCents - r.sellerShipCents, r.netCents);
    });
    // The rules the page describes are the importer's and the worksheet's.
    const imp = appFile("src/worker/services/importers/mercari.ts");
    assert.match(imp, /completedText !== "" \? "completedDate" : "soldDate"/);
    assert.match(imp, /shippingLabelCents: sellerShip \+ buyerShip/);
    assert.match(imp, /shippingChargedCents: buyerShip/);
    assert.match(imp, /Order not completed yet/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /add\("27b:postage", s\.shippingLabelCents\)/);
    assert.match(sc, /gross \+= s\.itemCents \+ s\.shippingChargedCents/);
  });

  test("the Schedule C lines, by hand", () => {
    assert.deepEqual(mercariLines(), {
      items: 8000,
      buyerShip: 599,
      line1: 8599,
      line10: 985,
      line27b: 1849,
      salesTax: 640,
      net: 5765,
    });
    const L = mercariLines();
    assert.equal(L.line1 - L.line10 - L.line27b, L.net);
    const html = htmlOf(page());
    for (const s of ["$85.99", "$9.85", "$18.49", "$57.65", "$6.40", "$92.39", "2026-01-03"])
      assert.ok(html.includes(s), s);
    assert.ok(html.includes("so it is a 2026 sale"));
  });

  test("Mercari's own words, sourced and dated; no fee rate stated", () => {
    const html = htmlOf(page());
    assert.match(MERCARI_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const s of [
      MERCARI_1099K_URL,
      MERCARI_SALES_TAX_URL,
      MERCARI_COMPLETED_QUOTE,
      MERCARI_GROSS_QUOTE,
      MERCARI_SALES_TAX_QUOTE,
      "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information",
      "over $20,000 and more than 200 transactions",
      "We state no Mercari fee rate",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
    assert.ok(!/\d+(\.\d+)?% (selling )?fee/i.test(html));
    // Mercari's tax is the marketplace's in the app's sales tax report.
    const st = appFile("src/shared/sales-tax.ts");
    assert.match(st, /eBay, Poshmark, Mercari/);
    assert.ok(!/"mercari"/.test(st.slice(st.indexOf("SELLER_COLLECTED"), st.indexOf("]);"))));
  });

  test("linked from the Mercari platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/mercari-taxes"`;
    const platform = htmlOf(pages.find((p) => p.path === "/platforms/mercari"));
    assert.ok(platform.includes(link));
    assert.ok(platform.includes("three sales worked through"));
    assert.ok(
      !htmlOf(pages.find((p) => p.path === "/platforms/ebay")).includes(
        `${link}>Mercari taxes</a>.</p>`,
      ),
    );
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/mercari-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/mercari-taxes`));
  });
});

describe("the StockX taxes page", () => {
  const page = () => pages.find((p) => p.path === "/stockx-taxes");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("each sale's fees at the published Level 1 rates, by hand; the minimum never binds", () => {
    assert.deepEqual(STOCKX_LEVEL1, {
      transactionBp: 900,
      processingBp: 300,
      minimumFeeCents: 500,
    });
    assert.deepEqual(
      STOCKX_EXAMPLE.map((r) => stockxFees(r.priceCents)),
      [
        { transaction: 1980, processing: 660, payout: 19360 },
        { transaction: 1350, processing: 450, payout: 13200 },
        { transaction: 855, processing: 285, payout: 8360 },
      ],
    );
    for (const r of STOCKX_EXAMPLE) assert.ok(r.priceCents * 0.09 > STOCKX_LEVEL1.minimumFeeCents);
    // Below $55.56 the $5.00 minimum takes over.
    assert.equal(stockxFees(4000).transaction, 500);
  });

  test("the Schedule C lines, by hand", () => {
    const L = stockxLines();
    assert.deepEqual(L, { line1: 46500, line10: 5580, cogs: 33000, payouts: 40920, profit: 7920 });
    assert.equal(L.line1 - L.line10, L.payouts);
    assert.ok(L.profit < L.payouts / 5);
    const html = htmlOf(page());
    for (const s of [
      "$465.00",
      "$55.80",
      "$330.00",
      "$409.20",
      "$79.20",
      "$19.80",
      "$2.85",
      "$83.60",
    ])
      assert.ok(html.includes(s), s);
  });

  test("the app reads StockX's fees from the seller's file, never from a rate", () => {
    const mapping = appFile("src/shared/column-mapping.ts");
    assert.match(mapping, /"stockx"/);
    const mapped = appFile("src/worker/services/importers/mapped.ts");
    assert.match(mapped, /Math\.abs\(v\)/);
    assert.doesNotMatch(mapped, /0\.09|900|STOCKX/);
    assert.match(appFile("src/shared/sales-tax.ts"), /StockX/);
    assert.match(htmlOf(page()), /not from a rate/);
  });

  test("StockX's own words, quoted with their sources and the dated check", () => {
    const html = htmlOf(page());
    assert.match(STOCKX_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");
    for (const s of [
      STOCKX_FEES_URL,
      STOCKX_TAX_URL,
      STOCKX_EXPORT_URL,
      "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
    for (const q of [
      STOCKX_FEES_QUOTE,
      STOCKX_FEE_BASE_QUOTE,
      STOCKX_LIVE_QUOTE,
      STOCKX_LISTINGS_QUOTE,
      STOCKX_GROSS_QUOTE,
      STOCKX_HYPERWALLET_QUOTE,
    ])
      assert.ok(html.includes(q) || html.includes(quoted(q)), q);
    for (const u of [STOCKX_FEES_URL, STOCKX_TAX_URL, STOCKX_EXPORT_URL])
      assert.match(u, /^https:\/\/stockx\.com\//);
    assert.match(html, /secondary summary/);
  });

  test("linked from the StockX platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/stockx-taxes"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/platforms/stockx")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/stockx-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/stockx-taxes`));
  });
});

describe("the Amazon taxes page", () => {
  const page = () => pages.find((p) => p.path === "/amazon-taxes");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("the example is the importer's own fixture: every amazon.com row it books, with its total", () => {
    const lines = appFile("test/fixtures/amazon-date-range-report.csv").trim().split("\n");
    const h = lines.findIndex((l) => l.startsWith('"date/time"'));
    const cells = (l) => l.slice(1, -1).split('","');
    const cols = cells(lines[h]);
    const at = (row, name) => cells(row)[cols.indexOf(name)];
    const money = (v) => Math.round(Number(v) * 100);
    const rows = lines.slice(h + 1);
    const booked = rows.filter(
      (l) =>
        at(l, "marketplace") === "amazon.com" &&
        !["Transfer", "Something New"].includes(at(l, "type")),
    );
    assert.equal(booked.length, AMAZON_EXAMPLE.length);
    booked.forEach((l, i) => {
      const r = AMAZON_EXAMPLE[i];
      assert.equal(r.type, at(l, "type"));
      assert.ok(r.what.startsWith(at(l, "description")), r.what);
      assert.equal(r.totalCents, money(at(l, "total")));
      assert.ok(
        at(l, "date/time").startsWith(
          new Date(`${r.date}T12:00:00Z`).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            timeZone: "UTC",
          }),
        ),
      );
    });
    // Each order's line 1 is product sales + promotional rebates + shipping credits; the refund's line 2 is
    // the item refunded; line 10 is every fee column (charged positive) of the row.
    const fees = ["selling fees", "fba fees", "other transaction fees", "Regulatory Fee", "other"];
    booked.forEach((l, i) => {
      const r = AMAZON_EXAMPLE[i];
      const item =
        money(at(l, "product sales")) +
        money(at(l, "promotional rebates")) +
        money(at(l, "shipping credits"));
      if (r.type === "Order") {
        assert.equal(r.line1, item);
        assert.equal(r.line10, -fees.reduce((a, f) => a + money(at(l, f)), 0));
      }
      if (r.type === "Refund") {
        assert.equal(r.line2, -item);
        assert.equal(r.line10, -fees.reduce((a, f) => a + money(at(l, f)), 0));
      }
    });
    const withheld = booked
      .filter((l) => at(l, "type") === "Order")
      .reduce((a, l) => a - money(at(l, "marketplace withheld tax")), 0);
    assert.equal(withheld, AMAZON_WITHHELD_TAX_CENTS);
    // The skipped rows are the fixture's.
    const transfer = rows.find((l) => at(l, "type") === "Transfer");
    assert.equal(AMAZON_SKIPPED[0].totalCents, money(at(transfer, "total")));
    const ca = rows.find((l) => at(l, "marketplace") === "amazon.ca");
    assert.equal(AMAZON_SKIPPED[1].totalCents, money(at(ca, "total")));
    // The rules the page describes are the importer's and the worksheet's.
    const imp = appFile("src/worker/services/importers/amazon.ts");
    assert.match(imp, /transfer: "skip"/);
    assert.match(imp, /fbainventoryfee: "fulfillment"/);
    assert.match(imp, /shippingservices: "shipping_label"/);
    assert.match(imp, /\/subscription\/\.test\(d\)/);
    assert.match(imp, /only amazon\.com, in USD, is supported/);
    assert.match(imp, /may belong on line 6 \(other income\)/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /if \(c\.kind === "shipping_label"\) add\("27b:postage", c\.amountCents\)/);
    assert.match(
      sc,
      /else if \(c\.kind === "subscription"\) add\("27b:software", c\.amountCents\)/,
    );
    assert.match(sc, /else add\(c\.kind === "advertising" \? "8" : "10", c\.amountCents\)/);
    assert.match(sc, /gross \+= s\.itemCents \+ s\.shippingChargedCents/);
    assert.match(sc, /else returns \+= s\.refundCents/);
  });

  test("the Schedule C lines, by hand, add back up to the rows' totals", () => {
    const L = amazonLines();
    assert.deepEqual(L, {
      line1: 6999,
      line2: 2500,
      line8: 1234,
      line10: 975,
      postage: 610,
      software: 3999,
      net: -2319,
    });
    assert.equal(L.line1 - L.line2 - L.line8 - L.line10 - L.postage - L.software, L.net);
    const html = htmlOf(page());
    for (const s of [
      "$69.99",
      "$25.00",
      "$12.34",
      "$9.75",
      "$6.10",
      "$39.99",
      "−$23.19",
      "$4.90",
      "−$200.00",
    ])
      assert.ok(html.includes(s), s);
    assert.ok(!html.includes("Something New"));
  });

  test("Amazon's own words, sourced and dated; no fee rate stated", () => {
    const html = htmlOf(page());
    assert.match(AMAZON_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const s of [
      AMAZON_TAX_URL,
      esc(AMAZON_TAX_QUOTE),
      "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information",
      "https://www.irs.gov/instructions/i1099k",
      "over $20,000 and more than 200 transactions",
      "We state no Amazon fee rate",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
    assert.ok(!/\d+(\.\d+)?% (referral |selling )?fee/i.test(html));
    const st = appFile("src/shared/sales-tax.ts");
    assert.ok(!/"amazon"/.test(st.slice(st.indexOf("SELLER_COLLECTED"), st.indexOf("]);"))));
  });

  test("linked from the Amazon platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/amazon-taxes"`;
    const platform = htmlOf(pages.find((p) => p.path === "/platforms/amazon"));
    assert.ok(platform.includes(link));
    assert.ok(platform.includes("one month's report worked through"));
    assert.ok(
      !htmlOf(pages.find((p) => p.path === "/platforms/ebay")).includes(
        `${link}>Amazon taxes</a>.</p>`,
      ),
    );
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/amazon-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/amazon-taxes`));
  });
});

describe("the TikTok Shop taxes page", () => {
  const page = () => pages.find((p) => p.path === "/tiktok-shop-taxes");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("the example is the importer's own fixture, row for row", () => {
    const [head, ...lines] = appFile("test/fixtures/tiktok-shop-statement.csv").trim().split("\n");
    const cols = head.split(",");
    const at = (row, name) => row.split(",")[cols.indexOf(name)];
    const money = (v) => Math.round(Number(v || "0") * 100);
    const neg = (c) => 0 - c || 0;
    const booked = lines.filter((l) => at(l, "Currency") === "USD" && at(l, "Type") !== "Reserve");
    assert.equal(lines.length - booked.length, 2, "the GBP row and the Reserve row are skipped");
    assert.equal(booked.length, TIKTOK_EXAMPLE.length);
    booked.forEach((l, i) => {
      const r = TIKTOK_EXAMPLE[i];
      assert.equal(r.totalCents, money(at(l, "Total settlement amount")), r.title);
      const type = at(l, "Type");
      if (type === "Order") {
        const sale =
          money(at(l, "Gross sales")) +
          money(at(l, "Seller discount")) +
          money(at(l, "Customer-paid shipping fee"));
        assert.equal(r.saleCents, sale, r.title);
        assert.equal(r.refundCents, neg(money(at(l, "Gross sales refund"))), r.title);
        const fees = ["Referral fee", "Transaction fee", "Refund administration fee"]
          .map((c) => neg(money(at(l, c))))
          .reduce((a, b) => a + b, 0);
        assert.equal(r.feesCents, fees, r.title);
        assert.equal(r.affiliateCents, neg(money(at(l, "Affiliate commission"))), r.title);
        // Label postage: buyer-paid shipping less the net Shipping column (the importer's rule).
        assert.equal(
          r.shipCents,
          money(at(l, "Customer-paid shipping fee")) - money(at(l, "Shipping")),
          r.title,
        );
        assert.equal(r.salesTaxCents, r.refundCents ? 0 : money(at(l, "Sales tax payment")));
        assert.equal(r.kind, r.refundCents ? "refunded" : "order");
      } else {
        const adj = money(at(l, "Adjustment amount"));
        if (/reimbursement/i.test(type)) assert.equal(r.shipCents, -adj, r.title);
        else assert.equal(r.feesCents, -adj, r.title);
      }
      assert.equal(
        r.saleCents - r.refundCents - r.feesCents - r.affiliateCents - r.shipCents,
        r.totalCents,
        r.title,
      );
    });
    const imp = appFile("src/worker/services/importers/tiktok.ts");
    assert.match(imp, /\["affiliateCommission", "advertising"\]/);
    assert.match(imp, /\["referralFee", "commission"\]/);
    assert.match(imp, /\["refundAdminFee", "commission"\]/);
    assert.match(
      imp,
      /if \(\/shipping\|logistic\|label\|postage\/\.test\(t\)\) return "shipping_label"/,
    );
    assert.match(imp, /\/reserve\|payout\|withdraw\|transfer\/\.test\(t\)\) return "skip"/);
    assert.match(imp, /only US shops, in USD, are supported/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /gross \+= s\.itemCents \+ s\.shippingChargedCents/);
    assert.match(sc, /add\(f\.kind === "advertising" \? "8" : "10", f\.amountCents\)/);
    assert.match(sc, /if \(c\.kind === "shipping_label"\) add\("27b:postage", c\.amountCents\)/);
  });

  test("the Schedule C lines, by hand", () => {
    assert.deepEqual(tiktokLines(), {
      line1: 9199,
      line2: 3000,
      line8: 640,
      line10: 578,
      line27b: 1224,
      net: 3757,
      salesTax: 431,
    });
    const L = tiktokLines();
    assert.equal(L.line1 - L.line2 - L.line8 - L.line10 - L.line27b, L.net);
    const html = htmlOf(page());
    for (const s of ["$91.99", "$30.00", "$6.40", "$5.78", "$12.24", "$37.57", "$4.31", "$3.25"])
      assert.ok(html.includes(s), s);
  });

  test("sources linked, the check dated, FAQ markup present", () => {
    const html = htmlOf(page());
    assert.match(TIKTOK_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(TIKTOK_1099K_FAQ_URL, /^https:\/\/seller-us\.tiktok\.com\/university\//);
    assert.ok(
      html.includes(TIKTOK_1099K_FAQ_URL) ||
        html.includes(TIKTOK_1099K_FAQ_URL.replaceAll("&", "&amp;")),
      "TikTok Shop's 1099-K FAQ",
    );
    for (const s of [
      "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
  });

  test("linked from the TikTok Shop platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/tiktok-shop-taxes"`;
    assert.ok(
      htmlOf(pages.find((p) => p.path === "/platforms/tiktok-shop")).includes(
        "one statement worked through",
      ),
    );
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/tiktok-shop-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/tiktok-shop-taxes`));
  });
});

describe("the Etsy taxes page", () => {
  const page = () => pages.find((p) => p.path === "/etsy-taxes");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
  const cells = (line) => {
    const out = [];
    let cur = "";
    let q = false;
    for (const c of line) {
      if (c === '"') q = !q;
      else if (c === "," && !q) {
        out.push(cur);
        cur = "";
      } else cur += c;
    }
    out.push(cur);
    return out;
  };
  const table = (rel) => {
    const [head, ...rest] = appFile(rel).trim().split("\n");
    const cols = cells(head);
    return rest.map(cells).map((r) => (name) => r[cols.indexOf(name)]);
  };
  const money = (v) => (!v || v === "--" ? 0 : Math.round(Number(v.replace(/[$,]/g, "")) * 100));

  test("the example is the importer's own two fixtures, row for row", () => {
    const orders = table("test/fixtures/etsy-sold-orders.csv");
    assert.equal(orders.length, ETSY_EXAMPLE.orders.length);
    orders.forEach((at, i) => {
      const o = ETSY_EXAMPLE.orders[i];
      assert.equal(o.id, at("Order ID"));
      assert.equal(o.valueCents, money(at("Order Value")));
      assert.equal(o.discountCents, money(at("Discount Amount")));
      assert.equal(o.shippingCents, money(at("Shipping")) - money(at("Shipping Discount")));
      assert.equal(o.taxCents, money(at("Sales Tax")));
      assert.equal(o.totalCents, money(at("Order Total")));
      assert.equal(o.processingCents, money(at("Card Processing Fees")));
      assert.equal(at("Currency"), "USD");
      assert.equal(at("Status"), "Completed");
    });
    const st = table("test/fixtures/etsy-statement.csv");
    const net = (pred) => st.filter(pred).map((at) => money(at("Net")));
    const E = ETSY_EXAMPLE;
    assert.deepEqual(
      net((at) => at("Title").startsWith("Transaction fee:")),
      [-E.transactionCents],
    );
    assert.deepEqual(
      net((at) => at("Title").startsWith("Transaction fee (shipping)")),
      [-E.transactionShippingCents],
    );
    assert.deepEqual(
      net((at) => at("Title") === "Listing fee"),
      [-E.listingCents],
    );
    assert.deepEqual(
      net((at) => at("Type") === "Shipping"),
      [-E.labelCents],
    );
    assert.deepEqual(
      net((at) => at("Type") === "Marketing"),
      [-E.adsCents],
    );
    assert.deepEqual(
      net((at) => at("Type") === "Refund"),
      [-E.refundCents],
    );
    assert.deepEqual(
      net((at) => at("Title") === "Credit for transaction fee"),
      [E.feeCreditCents],
    );
    // Everything else is skipped: the sale, the processing fee (on the Orders file), the tax and the deposit.
    const used = (at) =>
      /^Transaction fee|^Listing fee$|^Credit for transaction fee$/.test(at("Title")) ||
      ["Shipping", "Marketing", "Refund"].includes(at("Type"));
    assert.deepEqual(
      st.filter((at) => !used(at)).map((at) => at("Type")),
      ["Sale", "Fee", "Tax", "Deposit"],
    );
    assert.equal(st.filter((at) => !used(at))[1]("Title"), "Processing fee");
    // The importer and Schedule C code do what the page says.
    const imp = appFile("src/worker/services/importers/etsy.ts");
    assert.match(imp, /itemCents: Math\.max\(0, value - discount\)/);
    assert.match(imp, /shippingChargedCents: Math\.max\(0, shipping - shipDiscount\)/);
    assert.match(imp, /pushFee\(fees, "payment_processing", row\.get\("cardFees"\)/);
    assert.match(imp, /if \(\/processing fee\/\.test\(t\)\) return "skip"/);
    assert.match(
      imp,
      /type === "sale" \|\| type === "deposit" \|\| type === "payment" \|\| type === "tax"/,
    );
    assert.match(imp, /type === "marketing"\s*\? "advertising"/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /gross \+= s\.itemCents \+ s\.shippingChargedCents/);
    assert.match(sc, /if \(c\.kind === "shipping_label"\) add\("27b:postage", c\.amountCents\)/);
    assert.match(sc, /add\(c\.kind === "advertising" \? "8" : "10", c\.amountCents\)/);
  });

  test("the Schedule C lines and Etsy's 6.5%, by hand", () => {
    assert.deepEqual(etsyLines(), {
      line1: 11270,
      line2: 2000,
      line8: 300,
      line10: 562,
      line27b: 510,
      tax: 662,
      net: 7898,
    });
    // The app's own books test nets Etsy's May at $92.70 - $8.62 - $5.10: the same $78.98.
    assert.equal(9270 - 862 - 510, etsyLines().net);
    // 6.5% of $34.20 is $2.223, of $6.50 $0.4225, of $20.00 $1.30, of $72.00 $4.68.
    assert.equal(etsyTransactionFeeCents(3420), ETSY_EXAMPLE.transactionCents);
    assert.equal(etsyTransactionFeeCents(650), ETSY_EXAMPLE.transactionShippingCents);
    assert.equal(etsyTransactionFeeCents(2000), ETSY_EXAMPLE.feeCreditCents);
    assert.equal(etsyTransactionFeeCents(7200), 468);
    const html = htmlOf(page());
    for (const s of [
      "$112.70",
      "$20.00",
      "$3.00",
      "$5.62",
      "$5.10",
      "$6.62",
      "$78.98",
      "$4.68",
      "$34.20",
    ])
      assert.ok(html.includes(s), s);
  });

  test("Etsy's words quoted with their sources; the sample's gaps said", () => {
    const html = htmlOf(page());
    assert.match(ETSY_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const s of [
      ETSY_FEES_URL,
      ETSY_TAX_URL,
      ETSY_TRANSACTION_QUOTE,
      ETSY_TRANSACTION_SHIPPING_QUOTE,
      ETSY_LISTING_QUOTE,
      "One invented month",
      "it has no transaction fee rows for order 3022222222",
      "The sample's processing fees are invented",
      "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information",
      "over $20,000 and more than 200 transactions",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s.replaceAll("'", "&#39;")) || html.includes(s), s);
  });

  test("linked from the Etsy platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/etsy-taxes"`;
    const plat = htmlOf(pages.find((p) => p.path === "/platforms/etsy"));
    assert.ok(plat.includes(link));
    assert.ok(plat.includes("one month of the Orders file and statement worked through"));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/etsy-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/etsy-taxes`));
  });
});

describe("the Depop taxes page", () => {
  const page = () => pages.find((p) => p.path === "/depop-taxes");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("the example is the importer's own fixture, row for row", () => {
    const [head, ...lines] = appFile("test/fixtures/depop-sales.csv").trim().split("\n");
    const cols = head.split(",");
    const at = (row, name) => row.split(",")[cols.indexOf(name)];
    const money = (v) => (v ? Math.round(Number(v.replace("$", "")) * 100) : 0);
    assert.equal(lines.length, DEPOP_EXAMPLE.length);
    lines.forEach((l, i) => {
      const r = DEPOP_EXAMPLE[i];
      assert.equal(r.title, at(l, "Description"));
      assert.equal(r.itemCents, money(at(l, "Item price")));
      assert.equal(r.shippingCents, money(at(l, "Buyer shipping cost")));
      assert.equal(r.labelCents, money(at(l, "USPS Cost")));
      assert.equal(r.taxCents, money(at(l, "Sales tax")));
      assert.equal(r.paymentFeeCents, money(at(l, "Depop Payments fee")));
      assert.equal(r.depopFeeCents, money(at(l, "Depop fee")));
      assert.equal(r.boostCents, money(at(l, "Boosting fee")));
      assert.equal(r.refundCents, money(at(l, "Refunded")));
      assert.equal(r.netCents, money(at(l, "Total")));
      // The total paid is the sale less the label and the fees; the sales tax is not in it.
      assert.equal(
        r.netCents,
        r.itemCents +
          r.shippingCents -
          r.labelCents -
          r.paymentFeeCents -
          r.depopFeeCents -
          r.boostCents,
      );
    });
    // The importer files the columns where the page says, and the worksheet groups them so.
    const imp = appFile("src/worker/services/importers/depop.ts");
    assert.match(imp, /pushFee\(fees, "payment_processing", row\.get\("paymentFee"\)/);
    assert.match(imp, /pushFee\(fees, "commission", row\.get\("sellingFee"\)/);
    assert.match(imp, /pushFee\(fees, "advertising", row\.get\("boostingFee"\)/);
    assert.match(imp, /shippingLabelCents: abs\(parseMoney\(row\.get\("labelCost"\)\)\)/);
    assert.match(imp, /kind: "refund"/);
    assert.match(imp, /refund recorded on the sale date/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /gross \+= s\.itemCents \+ s\.shippingChargedCents/);
    assert.match(sc, /else returns \+= s\.refundCents/);
    assert.match(sc, /add\(f\.kind === "advertising" \? "8" : "10", f\.amountCents\)/);
    // Depop is a marketplace in the app's sales tax report.
    const st = appFile("src/shared/sales-tax.ts");
    assert.ok(!/"depop"/.test(st.slice(st.indexOf("SELLER_COLLECTED"), st.indexOf("]);"))));
  });

  test("the Schedule C lines, by hand", () => {
    assert.deepEqual(depopLines(), {
      line1: 12200,
      line2: 9500,
      line8: 176,
      line10: 524,
      line27b: 1740,
      tax: 936,
      net: 9760,
    });
    const L = depopLines();
    assert.equal(L.line1 - L.line8 - L.line10 - L.line27b, L.net);
    const html = htmlOf(page());
    for (const s of ["$122.00", "$95.00", "$1.76", "$5.24", "$17.40", "$9.36", "$97.60", "$78.65"])
      assert.ok(html.includes(s), s);
  });

  test("no Depop rate stated as fact; sources and the dated check", () => {
    const html = htmlOf(page());
    assert.match(DEPOP_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(html.includes(`did not load when we checked (${DEPOP_CHECKED_ON})`));
    assert.ok(html.includes("we state no processing or boosting rate as Depop's"));
    assert.ok(!/3\.3%|\$0\.45|8%|12%/.test(html), "no third-party rate");
    for (const s of [
      DEPOP_FEE_NEWS_URL,
      DEPOP_FEE_NEWS_QUOTE,
      "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information",
      "over $20,000 and more than 200 transactions",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
  });

  test("linked from the Depop platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/depop-taxes"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/platforms/depop")).includes(link));
    assert.ok(!htmlOf(pages.find((p) => p.path === "/platforms/ebay")).includes("Taxes on Depop"));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/depop-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/depop-taxes`));
  });
});

describe("the reseller inventory spreadsheet page", () => {
  const page = () => pages.find((p) => p.path === "/reseller-inventory-spreadsheet");

  test("offers both downloads, built next to the page, and names the import and Part III lines", () => {
    const html = htmlOf(page());
    for (const f of [
      "reseller-inventory-spreadsheet.xlsx",
      "reseller-inventory-spreadsheet-example.xlsx",
    ]) {
      assert.ok(linksTo(html, `${BASE_PATH}/${f}`), f);
      assert.ok(existsSync(join(base(), f)), f);
    }
    for (const s of [
      "Import your sourcing sheet",
      "Line 35",
      "Line 36",
      "Line 41",
      "Total Cost",
      "Date Removed",
      "are invented",
      "https://www.irs.gov/publications/p334",
      '"@type":"FAQPage"',
    ])
      assert.ok(html.includes(s), s);
    assert.doesNotMatch(html, /\d+(\.\d+)?% (fee|commission)/, "no fee percentages");
  });

  test("linked from the cost of goods page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/reseller-inventory-spreadsheet"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/cost-of-goods-sold")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/reseller-inventory-spreadsheet)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/reseller-inventory-spreadsheet<`));
  });
});

describe("the compare page", () => {
  const page = () => pages.find((p) => p.path === "/compare");
  const appFile = (rel) =>
    readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");

  test("our prices are the pricing page's own tiers and the free plan", () => {
    const html = htmlOf(page());
    for (const t of TIERS) assert.ok(html.includes(`${t.name} $${t.monthly}`), t.name);
    assert.ok(html.includes("Free for 1 platform and up to 25 orders a month"));
    assert.ok(linksTo(html, `${BASE_PATH}/pricing`));
  });

  test("every other tool's price names and links its source, dated, and says to check the vendor", () => {
    const html = htmlOf(page());
    for (const a of ALTERNATIVES) {
      assert.ok(html.includes(a.name), a.name);
      if (a.price === "Free") continue;
      assert.ok(a.source?.url?.startsWith("https://"), `${a.name} has a source`);
      assert.ok(html.includes(`href="${a.source.url}"`), `${a.name} source linked`);
    }
    assert.match(COMPARE_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(html.includes(`read through search excerpts ${COMPARE_CHECKED_ON}`));
    assert.match(html, /check each vendor(&#39;|&#x27;|')s own page/);
    assert.ok(html.includes("no tool here endorses"));
  });

  test("rates no rival: no scores, stars or comparative claims", () => {
    const html = htmlOf(page()).toLowerCase();
    for (const banned of ["stars", "rating", "worse than", "better than", "cheapest", "number one"])
      assert.ok(!html.includes(banned), banned);
  });

  test("what it says the app does, the app does", () => {
    assert.ok(
      existsSync(
        new URL("../../seller-books/src/worker/services/books/journal.ts", import.meta.url),
      ),
    );
    assert.match(appFile("src/worker/services/books/lots.ts"), /lot/i);
    assert.match(
      appFile("src/worker/services/books/schedule-c.ts"),
      /Line 41 counts every item still marked in stock/,
    );
  });

  test("FAQ markup, and linked from every footer, llms.txt and the sitemap", () => {
    const html = htmlOf(page());
    assert.ok(html.includes('"@type":"FAQPage"'));
    const link = `href="${BASE_PATH}/compare"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/compare)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/compare<`));
  });
});

describe("app stills on the home page", () => {
  const ASSETS = new URL("../assets/", import.meta.url);
  /** A WebP's pixel size from its header (VP8, VP8L or VP8X chunk). */
  function webpSize(buf) {
    assert.equal(buf.toString("ascii", 0, 4), "RIFF");
    assert.equal(buf.toString("ascii", 8, 12), "WEBP");
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8 ") return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
    if (chunk === "VP8L") {
      const b = buf.readUInt32LE(21);
      return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1];
    }
    if (chunk === "VP8X") return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
    throw new Error(`unknown WebP chunk ${chunk}`);
  }

  test("every committed still is listed in SHOTS, and every listed still exists", () => {
    const files = readdirSync(ASSETS).filter((f) => f.startsWith("shot-"));
    assert.deepEqual(
      files.sort(),
      Object.values(SHOTS)
        .map((s) => s.file)
        .sort(),
    );
  });

  test("each still's width and height match its file, and it is under 120 KB", () => {
    for (const s of Object.values(SHOTS)) {
      const buf = readFileSync(new URL(s.file, ASSETS));
      assert.deepEqual(webpSize(buf), [s.width, s.height], s.file);
      assert.ok(buf.length < 120_000, `${s.file} is ${buf.length} bytes`);
    }
  });

  test("the home page shows each still lazily, with alt text that reads out the figures", () => {
    const home = read("index.html");
    for (const s of Object.values(SHOTS)) {
      const url = `${BASE_PATH}/assets/${s.file}`;
      const tag = home.match(new RegExp(`<(img|source)[^>]*(src|srcset)="${url}"[^>]*>`));
      assert.ok(tag, `${s.file} is not on the home page`);
      if (tag[1] === "img") assert.match(tag[0], /loading="lazy"/);
      assert.match(tag[0], new RegExp(`width="${s.width}" height="${s.height}"`));
      assert.match(s.alt, /\$\d/, `${s.file}'s alt text names no figure`);
      assert.ok(existsSync(join(base(), "assets", s.file)), `${s.file} is not in the build`);
    }
    assert.match(home, /The shop and its numbers are invented/);
  });
});

describe("the sell-through page", () => {
  const page = () => pages.find((p) => p.path === "/reseller-sell-through-rate");
  // The app's own stock report (TypeScript, loaded by Node's type stripping).
  const report = async () => {
    const { buildStockReport } = await import(
      "../../seller-books/src/worker/services/books/stock.ts"
    );
    const ex = STOCK_EXAMPLE;
    return buildStockReport({
      asOf: ex.asOf,
      from: ex.from,
      to: ex.to,
      items: ex.items.map((i) => ({ ...i, sku: null })),
      sales: ex.sales,
      lots: ex.lots,
    });
  };

  test("the worked example's figures are what the app's stock report gives", async () => {
    const r = await report();
    const f = stockExampleFigures();
    assert.deepEqual(r.warnings, []);
    assert.equal(r.sellThrough.startItems, f.startItems);
    assert.equal(r.sellThrough.acquiredItems, f.acquiredItems);
    assert.equal(r.sellThrough.soldItems, f.soldItems);
    assert.equal(r.sellThrough.percent, f.sellThroughPercent);
    assert.equal(r.speedTotal.medianDays, f.medianDays);
    assert.equal(r.speedTotal.sold, f.soldItems);
    assert.equal(
      r.speedTotal.proceedsCents,
      Object.values(f.proceeds).reduce((a, b) => a + b, 0),
    );
    assert.deepEqual(r.inStock, f.inStock);
    const held = Object.fromEntries(r.oldest.map((o) => [o.id, o.daysHeld]));
    assert.deepEqual(held, f.daysHeld);
    const [lot] = r.lots;
    const [mine] = f.lots;
    assert.equal(r.lots.length, 1);
    assert.equal(lot.proceedsCents, mine.proceedsCents);
    assert.equal(lot.paybackCents, mine.paybackCents);
    assert.equal(lot.recoveredPercent, mine.recoveredPercent);
    assert.equal(lot.inStockCostCents, mine.inStockCostCents);
    assert.equal(lot.sold, mine.sold);
  });

  test("the prose matches the example: four on the shelf, two items over six months old", () => {
    const f = stockExampleFigures();
    const over = Object.entries(f.daysHeld).filter(([, d]) => d > 182);
    assert.deepEqual(over.map(([id]) => id).sort(), ["bowl", "tee"]);
    assert.ok(f.lots[0].paybackCents >= 0, "the page says the lot has covered its cost");
    assert.equal(f.lots[0].sold * 2, f.lots[0].items, "the page says half the lot is unsold");
  });

  test("it leads with the formula, shows the figures, and has FAQ JSON-LD", () => {
    const html = htmlOf(page());
    assert.match(html, /<p class="lead"><strong>Sell-through rate = items sold/);
    for (const s of ["44%", "39.5 days", "$49.50", "124% of its cost", "$40.00", "319 days"])
      assert.ok(html.includes(s), `${s} is not on the page`);
    assert.ok(html.includes('"@type":"FAQPage"') || html.includes('"@type": "FAQPage"'));
    assert.match(html, /invented/);
  });

  test("it is linked from the cost of goods page, and is in llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/reseller-sell-through-rate"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/cost-of-goods-sold")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/reseller-sell-through-rate)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/reseller-sell-through-rate<`));
  });

  test("the home page's stock report card links to it", () => {
    assert.equal(FEATURES.find((f) => f.key === "stock").guide, "/reseller-sell-through-rate");
  });
});

describe("the reconcile payouts page", () => {
  const page = () => pages.find((p) => p.path === "/reconcile-payouts");
  // The app's own deposit check (TypeScript, loaded by Node's type stripping).
  const check = async (exclude = DEPOSIT_EXAMPLE.exclude) => {
    const { reconcilePayouts } = await import("../../seller-books/src/shared/reconcile-payouts.ts");
    const { PLATFORMS, PLATFORM_LABELS } = await import("../../seller-books/src/shared/enums.ts");
    const ex = DEPOSIT_EXAMPLE;
    return reconcilePayouts({
      from: ex.from,
      to: ex.to,
      deposits: ex.deposits,
      books: ex.books,
      exclude,
      platforms: PLATFORMS,
      labels: PLATFORM_LABELS,
    });
  };

  test("the worked example's figures are what the app's deposit check gives", async () => {
    const r = await check();
    const f = depositExampleFigures();
    assert.deepEqual(r.months, f.months);
    assert.equal(r.otherDepositsCents, f.otherDepositsCents);
    assert.deepEqual(
      r.platforms.map((p) => p.platform),
      f.platforms.map((p) => p.platform),
    );
    for (const mine of f.platforms) {
      const app = r.platforms.find((p) => p.platform === mine.platform);
      assert.equal(app.label, mine.label);
      for (const k of ["expectedCents", "depositsCents", "depositCount", "gapCents", "status"])
        assert.equal(app[k], mine[k], `${mine.platform} ${k}`);
      assert.deepEqual(app.months, mine.months, `${mine.platform} months`);
    }
    // Every deposit the page names a platform for is matched to it by the app.
    const matched = Object.fromEntries(r.deposits.map((d) => [d.line, d.platform]));
    assert.equal(matched[25], null, "the Zelle line names no platform");
    assert.equal(matched[17], "amazon");
  });

  test("the findings the page describes are the ones the app writes", async () => {
    const r = await check();
    const has = (re) =>
      assert.ok(
        r.findings.some((x) => re.test(x)),
        `no finding ${re}`,
      );
    has(
      /^Mercari, 2026-09: \$112\.00 deposited and no Mercari sales in the books that month or the month before/,
    );
    has(/^Mercari: \$201\.70 more deposited than the books expect/);
    has(/^Poshmark: the books expect \$251\.20 in payouts over these months and no deposit/);
    has(/^eBay: deposits of \$1,265\.50 are within \$201\.90 of the \$1,346\.00 the books expect/);
    has(/^\$45\.00 of other money in names no platform/);
    // August's Mercari deposits follow July's sales, so the app names no August finding (as the page says).
    assert.ok(!r.findings.some((x) => x.startsWith("Mercari, 2026-08")));
    // Left ticked, the Amazon refund reads as Amazon sales missing from the books.
    const unticked = await check([]);
    assert.equal(unticked.platforms.find((p) => p.platform === "amazon")?.status, "no_books");
  });

  test("it leads with the formula, shows the figures, and has FAQ JSON-LD", () => {
    const html = htmlOf(page());
    assert.match(
      html,
      /<p class="lead"><strong>What a platform should have paid you for a month = /,
    );
    for (const s of [
      "$1,346.00",
      "$1,265.50",
      "$80.50 short",
      "$201.70 over",
      "$251.20",
      "$112.00",
      "$23.99",
      "$45.00",
    ])
      assert.ok(html.includes(s), `${s} is not on the page`);
    assert.ok(html.includes('"@type":"FAQPage"') || html.includes('"@type": "FAQPage"'));
    assert.match(html, /invented/);
  });

  test("the deposit check card links to it, and it is in llms.txt and the sitemap", () => {
    assert.equal(FEATURES.find((f) => f.key === "deposit-check").guide, "/reconcile-payouts");
    const link = `href="${BASE_PATH}/reconcile-payouts"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/1099-k")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/reconcile-payouts)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/reconcile-payouts<`));
  });
});

describe("feature cards on the home page", () => {
  // The stills carry "what it does"; each card is a short summary, the full text behind a
  // disclosure (still in the HTML and llms-full.txt), and a link to its guide page.
  test("each card's summary is short and its guide is a built page", () => {
    for (const f of FEATURES) {
      assert.ok(f.short && f.short.length <= 130, `${f.key}: summary is ${f.short?.length} chars`);
      assert.ok(f.body.length > f.short.length, f.key);
      if (f.guide)
        assert.ok(
          pages.some((p) => p.path === f.guide),
          `${f.key}: no page ${f.guide}`,
        );
    }
    // Each guide link is labelled with its page's title (the sell-through card once read "undefined").
    const home = htmlOf(pages.find((p) => p.path === "/"));
    assert.ok(!home.includes(">undefined<"), "a feature guide link has no title");
    for (const f of FEATURES.filter((x) => x.guide)) {
      const t = pages.find((p) => p.path === f.guide).title;
      assert.ok(
        home.includes(`${BASE_PATH}${f.guide}">${esc(t)}</a>`),
        `${f.key}: guide link label`,
      );
    }
  });

  test("the home page shows each summary, keeps the full text in a details block, and links the guide", () => {
    const home = read("index.html");
    const esc = (t) =>
      t.replaceAll("&", "&amp;").replaceAll("'", "&#39;").replaceAll('"', "&quot;");
    for (const f of FEATURES) {
      const card = home.match(
        new RegExp(
          `<div class="card feature"><h3>${esc(f.title).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</h3>.*?</div>`,
          "s",
        ),
      );
      assert.ok(card, `${f.key}: no card`);
      assert.ok(
        card[0].includes(`<details><summary>How it works</summary>`),
        `${f.key}: no details`,
      );
      if (f.guide) assert.ok(linksTo(card[0], `${BASE_PATH}${f.guide}`), `${f.key}: no guide link`);
    }
    assert.ok(read("llms-full.txt").includes(FEATURES[0].body.slice(0, 80)));
  });
});

describe("wide tables stack on a phone", () => {
  // stackTables (src/html.mjs) gives every table with a header row of STACK_MIN_COLUMNS or more
  // columns class="table-stack" and a data-label on each body cell after the first, which
  // assets/site.css lays out as one card per row under 640 px. Measured at 390 px: 15 of 42 tables
  // scrolled inside their box before, 0 after.
  test("it labels each body cell with its column header, and leaves the first cell and narrow tables alone", () => {
    const wide = `<table>
<thead><tr><th scope="col">Order</th><th scope="col">Item &amp; shipping</th><th scope="col">Fees</th><th scope="col">Net</th></tr></thead>
<tbody><tr><th scope="row">Jeans</th><td>$45.00</td><td class="nowrap">$6.34</td><td></td></tr></tbody>
</table>`;
    assert.equal(
      stackTables(wide),
      `<table class="table-stack">
<thead><tr><th scope="col">Order</th><th scope="col">Item &amp; shipping</th><th scope="col">Fees</th><th scope="col">Net</th></tr></thead>
<tbody><tr><th scope="row">Jeans</th><td data-label="Item &amp; shipping">$45.00</td><td class="nowrap" data-label="Fees">$6.34</td><td data-label="Net"></td></tr></tbody>
</table>`,
    );
    const narrow = `<table><thead><tr><th>A</th><th>B</th><th>C</th></tr></thead><tbody><tr><td>1</td><td>2</td><td>3</td></tr></tbody></table>`;
    assert.equal(STACK_MIN_COLUMNS, 4);
    assert.equal(stackTables(narrow), narrow);
    const noHead = `<table><tbody><tr><th scope="row">Sales</th><td>$1</td><td>$2</td><td>$3</td></tr></tbody></table>`;
    assert.equal(stackTables(noHead), noHead);
    const markupHead = `<table><thead><tr><th>A</th><th><abbr>B</abbr></th><th>C</th><th>D</th></tr></thead><tbody><tr><td>1</td><td>2</td><td>3</td><td>4</td></tr></tbody></table>`;
    assert.equal(stackTables(markupHead), markupHead);
  });

  test("every built table with four or more header columns stacks, with a label on every cell after the first", () => {
    let stacked = 0;
    for (const page of pages) {
      const html = htmlOf(page);
      for (const [, attrs, inner] of html.matchAll(/<table([^>]*)>([\s\S]*?)<\/table>/g)) {
        const head = inner.match(/<thead>([\s\S]*?)<\/thead>/);
        const cols = head ? [...head[1].matchAll(/<th\b/g)].length : 0;
        if (cols < STACK_MIN_COLUMNS) {
          assert.doesNotMatch(attrs, /table-stack/, page.path);
          continue;
        }
        stacked++;
        assert.match(attrs, /class="table-stack"/, page.path);
        const body = inner.slice(head.index + head[0].length);
        for (const [row] of body.matchAll(/<tr\b[\s\S]*?<\/tr>/g)) {
          const cells = [...row.matchAll(/<(td|th)\b([^>]*)>/g)];
          assert.equal(cells.length, cols, `${page.path}: a row's cells match its header`);
          for (const [, , a] of cells.slice(1)) assert.match(a, /data-label="[^"]+"/, page.path);
        }
      }
    }
    assert.ok(stacked >= 14, `stacked ${stacked}`);
  });

  test("site.css stacks .table-stack only on a phone", () => {
    const css = readFileSync(new URL("../assets/site.css", import.meta.url), "utf8");
    assert.match(
      css,
      /@media \(max-width: 640px\) \{[\s\S]*?\.table-stack \[data-label\]::before \{\s*content: attr\(data-label\);/,
    );
  });
});
