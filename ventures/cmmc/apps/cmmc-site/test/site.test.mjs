// Build output checks (SEO/AEO) and the copy guard: no certification, endorsement, guaranteed-score
// or testimonial claims; the dated CMMC status on every page; every external number sourced.

import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test as nodeTest } from "node:test";
import { fileURLToPath } from "node:url";
import { ACCESS_LIST_FILE } from "../src/access-list.mjs";
import { SHEET_FILE } from "../src/assessment-sheet.mjs";
import { ASSET_FILE } from "../src/asset-inventory.mjs";
import { AUDIT_LOG_FILE } from "../src/audit-log.mjs";
import { AUDIT_SCHEDULE_FILE } from "../src/audit-schedule.mjs";
import { AUTH_FILE } from "../src/authentication.mjs";
import { BOUNDARY_FILE } from "../src/boundary-register.mjs";
import { build, fileFor, htmlToText, normalizeBasePath, withBase } from "../src/build.mjs";
import { CM_FILE } from "../src/config-management.mjs";
import { CONTRACT_REVIEW_FILE } from "../src/contract-review.mjs";
import { CA_LOG_FILE } from "../src/corrective-action-log.mjs";
import { COUNTERFEIT_FILE } from "../src/counterfeit-parts.mjs";
import { CUSTOMER_PROPERTY_FILE } from "../src/customer-property.mjs";
import { DOC_LIST_FILE } from "../src/document-master-list.mjs";
import { GAUGE_LOG_FILE } from "../src/gauge-log.mjs";
import { IR_PLAN_FILE } from "../src/incident-plan.mjs";
import { APP_URL, launchState } from "../src/launch.mjs";
import { LP_FILE } from "../src/least-privilege.mjs";
import { MAINTENANCE_FILE } from "../src/maintenance-log.mjs";
import { MR_FILE } from "../src/management-review.mjs";
import { MEDIA_LOG_FILE } from "../src/media-protection.mjs";
import { SANITIZATION_FILE } from "../src/media-sanitization.mjs";
import { MOBILE_FILE } from "../src/mobile-devices.mjs";
import { NCR_LOG_FILE } from "../src/ncr-log.mjs";
import { OFFBOARDING_FILE } from "../src/offboarding-checklist.mjs";
import { buildPages, SHOTS } from "../src/pages.mjs";
import { PATCH_LOG_FILE } from "../src/patch-antivirus-log.mjs";
import { PHYSICAL_FILE } from "../src/physical-access.mjs";
import { TEMPLATE_FILE } from "../src/poam-template.mjs";
import { POLICY_FILE } from "../src/policy-templates.mjs";
import { QO_FILE } from "../src/quality-objectives.mjs";
import { REMOTE_FILE } from "../src/remote-access.mjs";
import { CROSSWALK_FILE } from "../src/rev2-vs-rev3.mjs";
import { RISK_FILE } from "../src/risk-assessment.mjs";
import { SC_FILE } from "../src/sc-protection.mjs";
import { CA_FILE } from "../src/security-assessment.mjs";
import { GUIDES, JOBSHOP, SOURCES, STATUS_CHECKED } from "../src/site.mjs";
import { SSP_FILE } from "../src/ssp-template.mjs";
import { SUPPLIER_LIST_FILE } from "../src/supplier-list.mjs";
import { TRAINING_FILE } from "../src/training-records.mjs";
import { VISITOR_LOG_FILE } from "../src/visitor-log.mjs";

const SITE = "https://marisstella.app/cmmc";
const APP_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");

/** A WebP's canvas size: extended (VP8X, 24-bit size minus one) or simple lossy (VP8, 14-bit). */
function webpSize(buf) {
  assert.equal(buf.toString("latin1", 0, 4), "RIFF");
  assert.equal(buf.toString("latin1", 8, 12), "WEBP");
  const chunk = buf.toString("latin1", 12, 16);
  if (chunk === "VP8X")
    return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
  assert.equal(chunk, "VP8 ");
  return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
}

// Every check runs on both states of src/launch.mjs: the early-access copy (served by this site's
// own Worker) and the open copy (the catalogue's static copy, sign-up links into the app).
const MODES = [
  ["early access", launchState({ appUrl: null })],
  ["open", launchState({ appUrl: APP_URL ?? "https://cmmc.example.com" })],
];

for (const [mode, launch] of MODES) {
  const out = mkdtempSync(join(tmpdir(), "cmmc-site-"));
  const files = build({ outDir: out, launch });
  const read = (f) => readFileSync(join(out, f), "utf8");
  const PAGES = buildPages(launch);
  const indexable = PAGES.filter((p) => p.indexable !== false);
  const test = (name, fn) => nodeTest(`${mode}: ${name}`, fn);

  test("required pages exist", () => {
    for (const path of [
      "/",
      "/cmmc-level-1-vs-level-2",
      "/what-it-does",
      "/security",
      "/pricing",
      "/privacy",
      ...(launch.open ? [] : ["/early-access"]),
    ])
      assert.ok(
        PAGES.some((p) => p.path === path),
        path,
      );
    for (const f of [
      "sitemap.xml",
      "robots.txt",
      "llms.txt",
      "llms-full.txt",
      "404.html",
      "styles.css",
    ])
      assert.ok(files[f], f);
  });

  test("titles and descriptions are unique and sized; canonicals and JSON-LD on indexable pages", () => {
    const titles = new Set(PAGES.map((p) => p.title));
    assert.equal(titles.size, PAGES.length);
    for (const p of indexable) {
      assert.ok(
        p.description.length >= 70 && p.description.length <= 200,
        `${p.path} description length`,
      );
      const html = read(fileFor(p.path));
      const canonical = p.path === "/" ? `${SITE}/` : `${SITE}${p.path}`;
      assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`), `${p.path} canonical`);
      const ld = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html);
      assert.ok(ld, `${p.path} JSON-LD`);
      const data = JSON.parse(ld[1]);
      assert.ok(data["@graph"].some((n) => n["@type"] === "WebPage"));
      assert.ok(
        !/"(aggregateRating|review)"/i.test(ld[1]),
        "no ratings or reviews in structured data",
      );
    }
    const faq = read("cmmc-level-1-vs-level-2.html");
    assert.match(faq, /"@type":"FAQPage"/);
  });

  test("utility pages are noindex and absent from the sitemap", () => {
    const sitemap = read("sitemap.xml");
    for (const p of PAGES) {
      const loc = `<loc>${p.path === "/" ? `${SITE}/` : `${SITE}${p.path}`}</loc>`;
      if (p.indexable === false) {
        assert.match(read(fileFor(p.path)), /<meta name="robots" content="noindex">/);
        assert.ok(!sitemap.includes(loc), `${p.path} not in sitemap`);
      } else {
        assert.ok(sitemap.includes(loc), `${p.path} in sitemap`);
      }
    }
  });

  test("app stills: shipped only when open, sized to the files, with alt text and base-path src", () => {
    const home = read("index.html");
    for (const s of Object.values(SHOTS)) {
      if (!launch.open) {
        assert.ok(!files[s.file], `${s.file} not shipped before launch`);
        assert.ok(!home.includes(s.file), `${s.file} not on the early-access home page`);
        continue;
      }
      const buf = files[s.file];
      assert.ok(Buffer.isBuffer(buf), s.file);
      assert.deepEqual(webpSize(buf), { width: s.width, height: s.height }, s.file);
      assert.ok(buf.length < 150_000, `${s.file} is ${buf.length} bytes`);
      assert.ok(s.alt.length > 60, `${s.file} alt text`);
      assert.ok(
        home.includes(`<img src="/cmmc/${s.file}" width="${s.width}" height="${s.height}" alt="`),
        `${s.file} img on the home page`,
      );
    }
    // Every still in assets/ is listed (an unlisted file would ship nowhere or be stale).
    const listed = new Set(Object.values(SHOTS).map((s) => s.file));
    for (const f of readdirSync(join(APP_DIR, "assets")))
      assert.ok(listed.has(f), `${f} not in SHOTS`);
    if (launch.open) {
      assert.match(home, /The shop, its gaps and its dates are invented/);
      assert.match(home, /not on sale yet|billed through Paddle/);
    }
  });

  test("internal links carry the base path and point at real pages", () => {
    const known = new Set([
      ...PAGES.map((p) => p.path),
      "/styles.css",
      "/llms.txt",
      "/api/early-access",
      `/${SHEET_FILE}`,
      ...(launch.open ? Object.values(SHOTS).map((s) => `/${s.file}`) : []),
      `/${TEMPLATE_FILE}`,
      `/${SSP_FILE}`,
      `/${GAUGE_LOG_FILE}`,
      `/${CUSTOMER_PROPERTY_FILE}`,
      `/${NCR_LOG_FILE}`,
      `/${CA_LOG_FILE}`,
      `/${CONTRACT_REVIEW_FILE}`,
      `/${AUDIT_SCHEDULE_FILE}`,
      `/${COUNTERFEIT_FILE}`,
      `/${MR_FILE}`,
      `/${QO_FILE}`,
      `/${DOC_LIST_FILE}`,
      `/${SUPPLIER_LIST_FILE}`,
      `/${TRAINING_FILE}`,
      `/${OFFBOARDING_FILE}`,
      `/${ASSET_FILE}`,
      `/${VISITOR_LOG_FILE}`,
      `/${ACCESS_LIST_FILE}`,
      `/${BOUNDARY_FILE}`,
      `/${PATCH_LOG_FILE}`,
      `/${PHYSICAL_FILE}`,
      `/${REMOTE_FILE}`,
      `/${MAINTENANCE_FILE}`,
      `/${AUTH_FILE}`,
      `/${LP_FILE}`,
      `/${CA_FILE}`,
      `/${AUDIT_LOG_FILE}`,
      `/${CM_FILE}`,
      `/${SANITIZATION_FILE}`,
      `/${MEDIA_LOG_FILE}`,
      `/${MOBILE_FILE}`,
      `/${SC_FILE}`,
      `/${IR_PLAN_FILE}`,
      `/${RISK_FILE}`,
      `/${CROSSWALK_FILE}`,
      `/${POLICY_FILE}`,
    ]);
    if (launch.open)
      assert.ok(
        !PAGES.some((p) => p.path.startsWith("/early-access")),
        "no early-access pages once open",
      );
    for (const p of PAGES) {
      const html = read(fileFor(p.path));
      for (const [, attr, target] of html.matchAll(/\b(href|action)="(\/[^"]*)"/g)) {
        assert.ok(target.startsWith("/cmmc/"), `${p.path}: ${attr}=${target} lacks base path`);
        const local = target.slice("/cmmc".length).split(/[?#]/)[0];
        assert.ok(known.has(local), `${p.path}: broken link ${target}`);
      }
    }
    assert.equal(withBase('<a href="/x">', ""), '<a href="/x">');
    assert.equal(withBase('<a href="//cdn">', "/b"), '<a href="//cdn">');
    assert.throws(() => normalizeBasePath("/../x"));
  });

  test("robots.txt allows public pages, disallows the API, names AI crawlers and the sitemap", () => {
    const robots = read("robots.txt");
    assert.match(robots, /User-agent: \*\nAllow: \/cmmc\/\nDisallow: \/cmmc\/api\//);
    assert.match(robots, /User-agent: ClaudeBot/);
    assert.match(robots, /Sitemap: https:\/\/marisstella\.app\/cmmc\/sitemap\.xml/);
  });

  test("llms.txt follows llmstxt.org shape and carries the non-claims and the dated status", () => {
    const llms = read("llms.txt");
    assert.match(llms, /^# .+\n\n> /);
    assert.match(llms, /Not a C3PAO/);
    assert.match(llms, /Phase 2 suspended on 13 Jul 2026/);
    for (const p of indexable)
      assert.ok(llms.includes(p.path === "/" ? `${SITE}/)` : `${SITE}${p.path})`), p.path);
    const full = read("llms-full.txt");
    assert.match(full, /# CMMC Level 1 vs Level 2/);
    assert.ok(!/<[a-z]+[ >]/.test(full.replace(/<\d/g, "")), "no HTML tags left in llms-full.txt");
    assert.equal(
      htmlToText('<a href="/cmmc/pricing">P</a>', SITE, "/cmmc"),
      `[P](${SITE}/pricing)`,
    );
  });

  test("every page shows the dated CMMC phase status or links to it, and the non-claims footer", () => {
    for (const p of PAGES) {
      const html = read(fileFor(p.path));
      assert.match(html, /Not a C3PAO or assessor; not affiliated with or endorsed by the DoD/);
      assert.match(html, /does not certify your shop or guarantee any score/);
    }
    for (const path of ["/", "/cmmc-level-1-vs-level-2", "/what-it-does"]) {
      const html = read(fileFor(path));
      assert.match(html, /Phase 1 has been in effect since 10 Nov 2025/);
      assert.match(html, /suspended on 13 Jul 2026/);
      assert.ok(html.includes("checked 24 Nov 2026"), `${path} status is dated`);
    }
    assert.equal(STATUS_CHECKED, "2026-11-24");
  });

  // Phrases that would claim or imply certification, endorsement, guaranteed results or social proof.
  const FORBIDDEN = [
    /\b(?:get|become|be|are|we're|we are) (?:cmmc[- ])?certified\b/i,
    /\bcmmc[- ]certified\b/i,
    /\bguaranteed (?:score|pass|compliance|certification)/i,
    /\b(?:we|it) guarantees?\b/i,
    // "not affiliated with or endorsed by ..." is a denial (the Terms page says it of the DoD in full).
    /(?<!\bnot affiliated with or )\bendorsed by\b(?! the DoD or the Cyber AB)/i,
    // NIST SP 800-171A 3.12.4[c], quoted word for word on the Level 2 requirements page.
    // 32 CFR 170.17 and 170.21's "an authorized or accredited C3PAO", quoted on the self vs C3PAO page.
    /\b(?<!\bauthorized or )(?:approved|authorized|accredited) (?:by|C3PAO)\b(?! the designated authority as non-applicable)/i,
    /\bC3PAO (?:partner|approved)\b/i,
    /\bofficial (?:CMMC|DoD) (?:tool|partner|software)\b/i,
    /\btestimonial(?!s,)\b/i,
    /\btrusted by\b/i,
    /\b\d[\d,]* (?:shops|customers|contractors) (?:use|trust|rely)/i,
    /\bpass (?:your|the) (?:assessment|audit)\b/i,
  ];

  test("copy guard: no certification, endorsement, guarantee or testimonial claims", () => {
    const texts = [
      ...PAGES.map((p) => [p.path, read(fileFor(p.path))]),
      ["llms.txt", read("llms.txt")],
    ];
    for (const [name, text] of texts) {
      const plain = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
      for (const re of FORBIDDEN)
        assert.ok(!re.test(plain), `${name} matches ${re}: "${plain.match(re)?.[0]}"`);
    }
  });

  test("external links are registered sources (or the sibling product, or a shared guide)", () => {
    // The host site's privacy policy, which /privacy points to for its Web Analytics.
    const allowed = new Set([
      ...SOURCES.map((s) => s.url),
      JOBSHOP.url,
      "https://marisstella.app/privacy/",
    ]);
    // Once open, the app's sign-in, sign-up (tagged with the page) and legal pages.
    const app = launch.appUrl;
    const appLink = (href) =>
      app !== null &&
      (href === `${app}/` ||
        /^\/signup\?from=cmmc-site%2F[a-z0-9-]+$/.test(href.slice(app.length)) ||
        /^\/legal\/(privacy|terms|refunds)$/.test(href.slice(app.length))) &&
      href.startsWith(`${app}/`);
    for (const p of PAGES) {
      const html = read(fileFor(p.path));
      for (const [, href] of html.matchAll(/<a [^>]*href="(https?:[^"]+)"/g))
        assert.ok(
          allowed.has(href) ||
            appLink(href) ||
            (/^[a-z0-9-]+\.html$/.test(href.slice(GUIDES.url.length)) &&
              href.startsWith(GUIDES.url)),
          `${p.path}: unregistered external link ${href}`,
        );
    }
  });

  test("home states the $3k–25k range with its source and cross-links the job-shop product", () => {
    const home = read("index.html");
    assert.match(home, /\$3,000–\$25,000/);
    assert.match(home, /data-source="preveil-costs"/);
    for (const p of ["/", "/what-it-does"])
      assert.ok(read(fileFor(p)).includes(`href="${JOBSHOP.url}"`), p);
  });

  test("pricing compares against FutureFeed and PreVeil with sources, and says prices are proposals", () => {
    const pricing = read("pricing.html");
    assert.match(pricing, /data-source="futurefeed-pricing"/);
    assert.match(pricing, /data-source="preveil-pass"/);
    if (!launch.open) {
      assert.match(pricing, /Early access is free/);
      assert.match(pricing, /prices we propose/);
      // Proposed prices come from the catalog too (2026-11-28: the old $39/$149/$249 proposal
      // survived here after the app's catalog moved to free/$249/$399).
      assert.match(pricing, /Level 2<\/h2><p class="price">\$249/);
      assert.match(pricing, /Level 2 \+ Quality<\/h2><p class="price">\$399/);
      assert.doesNotMatch(
        pricing,
        /\$39<|\$149<|pays less than FutureFeed/,
        "no stale proposed prices",
      );
    } else {
      // The app's plans (src/plans.mjs, checked against plans.ts), paid ones not on sale yet.
      assert.match(pricing, /Level 1<\/h2><p class="price">\$0/);
      assert.match(pricing, /Level 2<\/h2><p class="price">\$249/);
      assert.match(pricing, /Level 2 \+ Quality<\/h2><p class="price">\$399/);
      assert.match(pricing, /or \$2,689 a year · not on sale yet/);
      assert.match(pricing, /or \$4,309 a year · not on sale yet/);
      assert.doesNotMatch(pricing, /\$39<|\$149<|propose/, "no stale proposed prices");
      assert.match(pricing, /href="https:\/\/[^"]+\/signup\?from=cmmc-site%2Fpricing"/);
    }
  });

  test("calls to action match the state: early-access list before launch, app sign-up after", () => {
    for (const p of indexable) {
      const html = read(fileFor(p.path));
      if (launch.open) {
        assert.doesNotMatch(html, /Join early access|\/early-access|Early access\./, p.path);
        assert.ok(html.includes(`${launch.appUrl}/signup?from=`), `${p.path} links to sign-up`);
        assert.doesNotMatch(html, /<form class="signup"/, `${p.path}: no list form once open`);
      } else {
        assert.doesNotMatch(html, /\/signup\?from=/, `${p.path}: no app links before launch`);
      }
    }
    assert.match(
      read("llms.txt"),
      launch.open ? /Level 1 is free \(sign up at / : /Early access; prices are proposals/,
    );
  });

  if (!launch.open)
    test("early-access form posts without JavaScript and has consent and a honeypot", () => {
      const html = read("early-access.html");
      assert.match(html, /<form class="signup" method="post" action="\/cmmc\/api\/early-access">/);
      assert.match(html, /name="consent" value="yes" required/);
      assert.match(html, /name="website"/);
      assert.ok(!/<script(?! type="application\/ld\+json")/.test(html), "no executable scripts");
    });
}
