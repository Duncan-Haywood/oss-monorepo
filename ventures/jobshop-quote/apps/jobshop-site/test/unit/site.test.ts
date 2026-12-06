// The SEO/AEO contract (same checks as apps/grants' scripts/check-seo.mjs) plus the copy rules.
import { AI_CRAWLERS, buildSite, fileFor, mainText, resolveBuildOptions } from "@site/build";
import { CMMC_SITE_URL, LAUNCH, type Launch } from "@site/config";
import { E2_FACTS, E2_MFG_FEATURES, E2_READ, E2_SOURCES } from "@site/e2-alternative";
import {
  FC_INTEGRATION_EXAMPLES,
  FC_INTEGRATIONS_LISTED,
  FC_READ,
  FC_ROWS,
  FC_SOURCES,
} from "@site/fulcrum-alternative";
import {
  GSS_INTEGRATION_COUNT,
  GSS_READ,
  GSS_ROWS,
  GSS_SOURCES,
} from "@site/global-shop-alternative";
import { esc } from "@site/html";
import { JB_INTEGRATIONS, JB_READ, JB_ROWS, JB_SOURCES } from "@site/jobboss-alternative";
import { statusLine } from "@site/layout";
import {
  MRP_EXAMPLE_USERS,
  MRP_INTEGRATIONS,
  MRP_PLANS,
  MRP_READ,
  MRP_ROWS,
  MRP_SOURCES,
  mrpMonthly,
} from "@site/mrpeasy-alternative";
import { AI_OFF, AI_OFF_SHORT, ALTERNATIVES, SHOTS } from "@site/pages";
import { PP_ERPS, PP_READ, PP_ROWS, PP_SOURCES } from "@site/paperless-alternative";
import { PS_INTEGRATIONS, PS_READ, PS_ROWS, PS_SOURCES } from "@site/proshop-alternative";
import { CSV_FILE } from "@site/quote-template";
import {
  QP_INTEGRATIONS,
  QP_PRICE,
  QP_READ,
  QP_ROWS,
  QP_SOURCES,
} from "@site/quotedpart-alternative";
import { RFQ_CSV_FILE } from "@site/rfq-checklist";
import { PUBLIC_ROUTES, publicRoutes } from "@site/routes";
import { describe, expect, it } from "vitest";

const SITE = "https://example.test/jobshop";
const APP = "https://app.example.test";
/** The state the tests pin: open, nothing optional switched on (the launch state on 2026-11-27). */
const OPEN: Launch = {
  appUrl: APP,
  open: true,
  aiReading: false,
  inboundEmail: false,
  paidPlans: false,
};
const CLOSED: Launch = { ...OPEN, appUrl: null, open: false };
const files = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: OPEN });
const PUBLIC_ROUTES_OPEN = publicRoutes(OPEN);
const pages = PUBLIC_ROUTES_OPEN.map((r) => ({ route: r, html: files.get(fileFor(r.path)) ?? "" }));

function jsonLd(html: string): { "@graph": Record<string, unknown>[] } {
  const m = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
  if (!m?.[1]) throw new Error("no JSON-LD");
  return JSON.parse(m[1]);
}
const types = (html: string) => jsonLd(html)["@graph"].map((n) => n["@type"]);

describe("prerendered pages", () => {
  it.each(pages.map((p) => [p.route.path, p] as const))("%s has complete head tags", (path, p) => {
    const url = path === "/" ? `${SITE}/` : `${SITE}${path}`;
    expect(p.html).toContain(`<title>${p.route.title.replace(/&/g, "&amp;")}</title>`);
    expect(p.html).toContain(`<link rel="canonical" href="${url}">`);
    expect(p.html).toContain(`<meta property="og:url" content="${url}">`);
    expect(p.html).toContain(`<meta property="og:image" content="${SITE}/og.png">`);
    expect(p.html).toMatch(/<meta name="description" content="[^"]{70,160}">/);
    expect(p.html.match(/<h1\b/g)).toHaveLength(1);
    expect(types(p.html)).toContain("WebPage");
    if (path !== "/") expect(types(p.html)).toContain("BreadcrumbList");
  });

  it("uses unique titles and descriptions", () => {
    for (const routes of [publicRoutes(OPEN), publicRoutes(CLOSED)]) {
      expect(new Set(routes.map((r) => r.title)).size).toBe(routes.length);
      expect(new Set(routes.map((r) => r.description)).size).toBe(routes.length);
    }
  });

  it("adds the structured data each route asks for", () => {
    const get = (path: string) => pages.find((p) => p.route.path === path)?.html ?? "";
    expect(types(get("/"))).toEqual(
      expect.arrayContaining(["Organization", "WebSite", "SoftwareApplication"]),
    );
    expect(types(get("/pricing"))).toContain("Product");
    const faq = jsonLd(get("/faq"))["@graph"].find((n) => n["@type"] === "FAQPage") as {
      mainEntity: { name: string }[];
    };
    // Every question in the JSON-LD is visible on the page.
    for (const q of faq.mainEntity)
      expect(get("/faq")).toContain(`<summary>${esc(q.name)}</summary>`);
    expect(faq.mainEntity.length).toBe((get("/faq").match(/<summary>/g) ?? []).length);
  });

  it("never marks up ratings, reviews or paid offers", () => {
    for (const p of pages) {
      expect(p.html).not.toMatch(/AggregateRating|"Review"|ratingValue/);
      for (const n of jsonLd(p.html)["@graph"]) {
        const offers = (n.offers ?? []) as { price: string }[];
        for (const o of offers) expect(o.price).toBe("0");
      }
    }
  });

  it("prefixes every internal link with the base path", () => {
    for (const p of pages) {
      for (const [, href] of p.html.matchAll(/(?:href|action)="([^"]+)"/g)) {
        if (/^(https?:|mailto:|#)/.test(href ?? "")) continue;
        expect(href, `${p.route.path}: ${href}`).toMatch(/^\/jobshop\//);
      }
    }
  });

  it("links only to pages that exist", () => {
    const known = new Set([
      ...PUBLIC_ROUTES_OPEN.map((r) => `/jobshop${r.path === "/" ? "/" : r.path}`),
      "/jobshop/styles.css",
      "/jobshop/favicon.svg",
      `/jobshop/${CSV_FILE}`,
      `/jobshop/${RFQ_CSV_FILE}`,
      ...Object.values(SHOTS).map((s) => `/jobshop/shots/${s.file}`),
    ]);
    for (const p of pages) {
      for (const [, href] of p.html.matchAll(/(?:href|action)="(\/[^"#]*)/g)) {
        expect(known.has(href ?? ""), `${p.route.path} links to ${href}`).toBe(true);
      }
    }
  });

  it("has no early-access pages, form or API once open: sign-up is in the app", () => {
    for (const [rel, contents] of files) {
      expect(rel).not.toMatch(/early-access/);
      expect(contents, rel).not.toMatch(
        /(?:href|action)="[^"]*early-access|<form|Request early access/,
      );
    }
    for (const p of pages) {
      expect(p.html, p.route.path).toContain(`href="${APP}/sign-up?from=jobshop-site%2F`);
      expect(p.html, p.route.path).toContain(`href="${APP}/sign-in"`);
    }
  });

  it("tags each page's Start free link with that page, in the app's source shape", () => {
    const home = pages.find((p) => p.route.path === "/");
    const pricing = pages.find((p) => p.route.path === "/pricing");
    expect(home?.html).toContain(`href="${APP}/sign-up?from=jobshop-site%2Fhome"`);
    expect(pricing?.html).toContain(`href="${APP}/sign-up?from=jobshop-site%2Fpricing"`);
    // Every tag passes the app's own check (apps/jobshop-quote/src/shared/signup-source.ts).
    const shape = /^[a-z0-9][a-z0-9._/-]{0,79}$/;
    for (const p of pages) {
      for (const m of p.html.matchAll(/sign-up\?from=([^"]+)"/g)) {
        const from = decodeURIComponent(m[1] ?? "");
        expect(from, p.route.path).toMatch(shape);
        expect(from.includes("..") || from.includes("//") || from.endsWith("/"), from).toBe(false);
      }
    }
  });

  it("refuses an open site with no app to sign up in", () => {
    expect(() => publicRoutes({ ...OPEN, appUrl: null })).toThrow(/appUrl/);
  });

  it("builds the current launch switch", () => {
    expect(PUBLIC_ROUTES).toEqual(publicRoutes(LAUNCH));
  });
});

describe("closed site (before launch)", () => {
  const closed = buildSite({ siteUrl: SITE, basePath: "/jobshop", launch: CLOSED });
  const closedPages = publicRoutes(CLOSED).map((r) => ({
    route: r,
    html: closed.get(fileFor(r.path)) ?? "",
  }));

  it("says it's in development on every page and offers the early-access list", () => {
    for (const p of closedPages) {
      expect(p.html).toContain("In development");
      expect(p.html).toContain('href="/jobshop/early-access"');
      expect(p.html).not.toContain(APP);
    }
  });

  it("keeps the noindex thank-you page out of the sitemap and llms.txt", () => {
    const thanks = closed.get("early-access/thanks.html") ?? "";
    expect(thanks).toContain('<meta name="robots" content="noindex">');
    expect(closed.get("sitemap.xml")).not.toContain("/early-access/thanks");
    expect(closed.get("llms.txt")).not.toContain("/early-access/thanks");
  });
});

describe("copy rules (README: honesty)", () => {
  const all = pages
    .map((p) => mainText(p.html))
    .join("\n")
    .toLowerCase();

  it("states what is open on every page", () => {
    const line = statusLine({ basePath: "/jobshop", launch: OPEN });
    expect(line).toContain("paid plans not on sale yet");
    for (const p of pages) expect(p.html).toContain(line);
    for (const p of pages) expect(p.html).not.toContain("In development");
  });

  it("says AI reading is off wherever it describes it, while it is off", () => {
    expect(pages.find((p) => p.route.path === "/faq")?.html).toContain(esc(AI_OFF));
    expect(pages.find((p) => p.route.path === "/how-it-works")?.html).toContain(esc(AI_OFF_SHORT));
    const home = mainText(pages.find((p) => p.route.path === "/")?.html ?? "");
    expect(home).toContain("Not switched on yet: reading RFQ emails and drawings with AI");
    expect(home).not.toMatch(/Forward an RFQ email or drop in a PDF drawing/);
    expect(files.get("llms.txt")).toContain("not switched on in the hosted app yet");
  });

  it("walks through what the hosted app does while AI reading is off, with the note once", () => {
    const how = pages.find((p) => p.route.path === "/how-it-works")?.html ?? "";
    expect(how.split(esc(AI_OFF_SHORT)).length - 1).toBe(1);
    expect(how).toContain("It fills in what the RFQ states, and shows where");
    expect(how).not.toContain("A second, separate pass checks every extracted value");
    expect(how).not.toContain("intake address, or upload the PDF drawings");
    expect(how).not.toContain("Steps marked as not switched on yet");
  });

  it("makes no customer, testimonial, rating or time-saved claims", () => {
    expect(all).not.toMatch(
      /trusted by|\bour customers\b|testimonial from|\d+\s?(?:%|x|×) faster|hours saved|saves? \d+/,
    );
    expect(all).not.toMatch(/\bcertified\b|\bcompliant\b|fedramp authorized|itar[- ]registered/);
  });

  it("links the CMMC product's own site and never says it certifies", () => {
    const cmmc = pages.find((p) => p.route.path === "/for-cmmc-shops")?.html ?? "";
    expect(cmmc).toContain(`href="${CMMC_SITE_URL}">About CMMC Workspace</a>`);
    expect(cmmc).toContain("does not certify anyone");
    for (const p of pages) expect(p.html).toContain(`href="${CMMC_SITE_URL}">CMMC Workspace</a>`);
  });

  it("shows proposed prices as not on sale", () => {
    const pricing = pages.find((p) => p.route.path === "/pricing")?.html ?? "";
    expect(pricing).toContain("$199");
    expect(pricing).toContain("they are not on sale yet");
    expect((pricing.match(/Not on sale yet\./g) ?? []).length).toBeGreaterThanOrEqual(2);
    const closedPricing = buildSite({ siteUrl: SITE, basePath: "", launch: CLOSED }).get(
      "pricing.html",
    );
    expect(closedPricing).toContain("Nothing is for sale yet");
  });
});

describe("answer-engine files", () => {
  it("robots.txt allows public pages for named AI crawlers and blocks the API", () => {
    const robots = files.get("robots.txt") ?? "";
    for (const bot of AI_CRAWLERS) expect(robots).toContain(`User-agent: ${bot}\nAllow: /jobshop/`);
    expect(robots).toContain("Disallow: /jobshop/api");
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });

  it("sitemap lists every indexable page", () => {
    const sm = files.get("sitemap.xml") ?? "";
    for (const r of PUBLIC_ROUTES_OPEN.filter((x) => !x.noindex))
      expect(sm).toContain(`<loc>${SITE}${r.path === "/" ? "/" : r.path}</loc>`);
  });

  it("llms.txt follows llmstxt.org: H1, blockquote summary, linked sections", () => {
    const llms = files.get("llms.txt") ?? "";
    expect(llms).toMatch(/^# Job Shop Quote\n\n> /);
    expect(llms).toContain(`- [Sign up](${APP}/sign-up)`);
    expect(llms).toContain(`- [Pricing](${SITE}/pricing): `);
    expect(llms).toContain("no customers yet");
  });

  it("llms-full.txt carries page text, not markup or the form", () => {
    const full = files.get("llms-full.txt") ?? "";
    expect(full).toContain("## How it works");
    expect(full).not.toMatch(/<[a-z]/i);
    expect(full).not.toContain("Leave this empty");
  });
});

describe("resolveBuildOptions", () => {
  it("defaults to the production URL at the host root", () => {
    expect(resolveBuildOptions({})).toEqual({
      siteUrl: "https://marisstella.app/jobshop",
      basePath: "",
    });
  });
  it("normalises BASE_PATH and rejects odd values", () => {
    expect(resolveBuildOptions({ BASE_PATH: "jobshop/" }).basePath).toBe("/jobshop");
    expect(() => resolveBuildOptions({ BASE_PATH: "/../x" })).toThrow();
    expect(() => resolveBuildOptions({ SITE_URL: "ftp://x" })).toThrow();
  });
});

describe("/compare", () => {
  const page = pages.find((p) => p.route.path === "/compare")?.html ?? "";
  it("is built, in the nav, and in the sitemap", () => {
    expect(page).toContain("<h1>Machine shop quoting software, compared honestly</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/compare`);
    expect(pages.find((p) => p.route.path === "/")?.html).toContain('href="/jobshop/compare"');
  });
  it("cites a source and a read date for every price figure", () => {
    for (const a of ALTERNATIVES) {
      if (/\$\d/.test(a.price)) {
        expect(a.source, a.name).toBeDefined();
        expect(a.source?.read).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(page).toContain(esc(a.source?.url ?? ""));
      }
    }
  });
  it("says what the app does not do, AI reading included while it is off", () => {
    expect(page).toContain("What it does not do");
    expect(page).toContain(esc(AI_OFF));
    expect(page).toContain("not on sale yet");
  });
});

describe("/paperless-parts-alternative", () => {
  const page = pages.find((p) => p.route.path === "/paperless-parts-alternative")?.html ?? "";
  it("is built, linked from /compare and the footer, and in the sitemap", () => {
    expect(page).toContain("<h1>A Paperless Parts alternative for smaller job shops</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/paperless-parts-alternative`);
    const compare = pages.find((p) => p.route.path === "/compare")?.html ?? "";
    expect(compare).toContain('href="/jobshop/paperless-parts-alternative"');
    expect(pages.find((p) => p.route.path === "/")?.html).toContain(
      'href="/jobshop/paperless-parts-alternative"',
    );
  });
  it("cites Paperless Parts' own page and the read date on every row", () => {
    expect(PP_READ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const r of PP_ROWS) {
      const src = PP_SOURCES[r.source];
      expect(src.url).toMatch(/^https:\/\/www\.paperlessparts\.com\//);
      expect(page).toContain(esc(src.url));
    }
    expect(page).toContain(`read ${PP_READ}`);
  });
  it("counts the ERP list it cites and quotes no price for Paperless Parts", () => {
    expect(page).toContain(`${PP_ERPS.length} ERPs listed`);
    for (const r of PP_ROWS) expect(r.paperless, r.topic).not.toMatch(/\$\d/);
  });
  it("says where Paperless Parts fits better and what this app does not do", () => {
    expect(page).toContain("When Paperless Parts is the better choice");
    expect(page).toContain("Not for CUI or export-controlled drawings");
    expect(page).toContain("No ERP connection");
    expect(page).toContain("not affiliated with");
    expect(page).toContain("AI reading is not switched on yet");
    expect(page).toContain("not on sale yet");
  });
});

describe("/jobboss-alternative", () => {
  const page = pages.find((p) => p.route.path === "/jobboss-alternative")?.html ?? "";
  it("is built, linked from /compare and the footer, and in the sitemap", () => {
    expect(page).toContain("A JobBOSS² alternative for shops that mainly need quoting");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/jobboss-alternative`);
    const compare = pages.find((p) => p.route.path === "/compare")?.html ?? "";
    expect(compare).toContain('href="/jobshop/jobboss-alternative"');
    expect(pages.find((p) => p.route.path === "/")?.html).toContain(
      'href="/jobshop/jobboss-alternative"',
    );
  });
  it("cites ECI's own page and the read date on every row", () => {
    expect(JB_READ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const r of JB_ROWS) {
      const src = JB_SOURCES[r.source];
      expect(src.url).toMatch(/^https:\/\/www\.ecisolutions\.com\/products\/jobboss2\//);
      expect(page).toContain(esc(src.url));
    }
    expect(page).toContain(`read ${JB_READ}`);
  });
  it("counts the integrations it cites and quotes no price for JobBOSS²", () => {
    expect(page).toContain(`${JB_INTEGRATIONS.length} named on the page`);
    for (const r of JB_ROWS) expect(r.jobboss, r.topic).not.toMatch(/\$\d/);
  });
  it("says where JobBOSS² fits better and what this app does not do", () => {
    expect(page).toContain("When JobBOSS² is the better choice");
    expect(page).toContain("There is no JobBOSS² connection");
    expect(page).toContain("No ERP connection");
    expect(page).toContain("not affiliated with");
    expect(page).toContain("AI reading is not switched on yet");
    expect(page).toContain("not on sale yet");
  });
});

describe("/fulcrum-alternative", () => {
  const page = pages.find((p) => p.route.path === "/fulcrum-alternative")?.html ?? "";
  it("is built, linked from /compare and the footer, and in the sitemap", () => {
    expect(page).toContain("A Fulcrum alternative for shops that mainly need quoting");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/fulcrum-alternative`);
    const compare = pages.find((p) => p.route.path === "/compare")?.html ?? "";
    expect(compare).toContain('href="/jobshop/fulcrum-alternative"');
    expect(pages.find((p) => p.route.path === "/")?.html).toContain(
      'href="/jobshop/fulcrum-alternative"',
    );
  });
  it("cites Fulcrum's own page and the read date on every row", () => {
    expect(FC_READ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const r of FC_ROWS) {
      const src = FC_SOURCES[r.source];
      expect(src.url).toMatch(/^https:\/\/fulcrumpro\.com\//);
      expect(page).toContain(esc(src.url));
    }
    expect(page).toContain(`read ${FC_READ}`);
  });
  it("says the integration list mixes live and planned, and quotes no price for Fulcrum", () => {
    expect(page).toContain(`${FC_INTEGRATIONS_LISTED} listed`);
    expect(page).toContain("ones it sees potential in");
    for (const n of FC_INTEGRATION_EXAMPLES) expect(page).toContain(esc(n));
    for (const r of FC_ROWS) expect(r.fulcrum, r.topic).not.toMatch(/\$\d/);
  });
  it("says where Fulcrum fits better and what this app does not do", () => {
    expect(page).toContain("When Fulcrum is the better choice");
    expect(page).toContain("There is no Fulcrum connection");
    expect(page).toContain("not for CUI or export-controlled drawings");
    expect(page).toContain("not affiliated with");
    expect(page).toContain("AI reading is not switched on yet");
    expect(page).toContain("not on sale yet");
  });
});

describe("/proshop-alternative", () => {
  const page = pages.find((p) => p.route.path === "/proshop-alternative")?.html ?? "";
  it("is built, linked from /compare and the footer, and in the sitemap", () => {
    expect(page).toContain("A ProShop alternative for shops that mainly need quoting");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/proshop-alternative`);
    const compare = pages.find((p) => p.route.path === "/compare")?.html ?? "";
    expect(compare).toContain('href="/jobshop/proshop-alternative"');
    expect(pages.find((p) => p.route.path === "/")?.html).toContain(
      'href="/jobshop/proshop-alternative"',
    );
  });
  it("cites ProShop's own page and the read date on every row", () => {
    expect(PS_READ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const r of PS_ROWS) {
      const src = PS_SOURCES[r.source];
      expect(src.url).toMatch(/^https:\/\/proshoperp\.com\//);
      expect(page).toContain(esc(src.url));
    }
    expect(page).toContain(`read ${PS_READ}`);
  });
  it("counts the integrations it cites and quotes no price for ProShop", () => {
    expect(page).toContain(`${PS_INTEGRATIONS.length} named on the page`);
    for (const r of PS_ROWS) expect(r.proshop, r.topic).not.toMatch(/\$\d/);
  });
  it("says where ProShop fits better and what this app does not do", () => {
    expect(page).toContain("When ProShop is the better choice");
    expect(page).toContain("There is no ProShop connection");
    expect(page).toContain("Not for CUI or export-controlled drawings");
    expect(page).toContain("not affiliated with");
    expect(page).toContain("AI reading is not switched on yet");
    expect(page).toContain("not on sale yet");
  });
});

describe("/mrpeasy-alternative", () => {
  const page = pages.find((p) => p.route.path === "/mrpeasy-alternative")?.html ?? "";
  it("is built, linked from /compare and the footer, and in the sitemap", () => {
    expect(page).toContain("An MRPeasy alternative for job shops quoting one-off drawings");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/mrpeasy-alternative`);
    const compare = pages.find((p) => p.route.path === "/compare")?.html ?? "";
    expect(compare).toContain('href="/jobshop/mrpeasy-alternative"');
    expect(pages.find((p) => p.route.path === "/")?.html).toContain(
      'href="/jobshop/mrpeasy-alternative"',
    );
  });
  it("cites MRPeasy's own page and the read date on every row", () => {
    expect(MRP_READ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const r of MRP_ROWS) {
      const src = MRP_SOURCES[r.source];
      expect(src.url).toMatch(/^https:\/\/www\.mrpeasy\.com\//);
      expect(page).toContain(esc(src.url));
    }
    expect(page).toContain(`read ${MRP_READ}`);
    expect(page).toContain(`${MRP_INTEGRATIONS.length} listed on the page`);
  });
  it("prices the worked example from the published per-user prices", () => {
    const byName = Object.fromEntries(MRP_PLANS.map((p) => [p.name, p])) as Record<
      "Starter" | "Professional" | "Enterprise" | "Unlimited",
      (typeof MRP_PLANS)[number]
    >;
    expect(mrpMonthly(byName.Starter, 3)).toBe(147);
    expect(mrpMonthly(byName.Professional, 3)).toBe(207);
    expect(mrpMonthly(byName.Enterprise, 3)).toBe(297);
    expect(mrpMonthly(byName.Unlimited, 1)).toBe(298);
    expect(() => mrpMonthly(byName.Starter, 11)).toThrow();
    for (const p of MRP_PLANS) expect(page).toContain(`$${mrpMonthly(p, MRP_EXAMPLE_USERS)}`);
  });
  it("says where MRPeasy fits better and what this app does not do", () => {
    expect(page).toContain("When MRPeasy is the better choice");
    expect(page).toContain("There is no MRPeasy connection");
    expect(page).toContain("not affiliated with");
    expect(page).toContain("AI reading is not switched on yet");
    expect(page).toContain("not on sale yet");
  });
});

describe("/quotedpart-alternative", () => {
  const page = pages.find((p) => p.route.path === "/quotedpart-alternative")?.html ?? "";
  it("is built, linked from /compare and the footer, and in the sitemap", () => {
    expect(page).toContain("<h1>A QuotedPart alternative, side by side</h1>");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/quotedpart-alternative`);
    const compare = pages.find((p) => p.route.path === "/compare")?.html ?? "";
    expect(compare).toContain('href="/jobshop/quotedpart-alternative"');
    expect(pages.find((p) => p.route.path === "/")?.html).toContain(
      'href="/jobshop/quotedpart-alternative"',
    );
  });
  it("cites QuotedPart's own page and the read date on every row", () => {
    expect(QP_READ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const r of QP_ROWS) {
      const src = QP_SOURCES[r.source];
      expect(src.url).toMatch(/^https:\/\/quotedpart\.com\//);
      expect(page).toContain(esc(src.url));
    }
    expect(page).toContain(`read ${QP_READ}`);
  });
  it("gives the list and early price, and matches the /compare row", () => {
    expect(page).toContain(`$${QP_PRICE.list} a month per shop`);
    expect(page).toContain(`$${QP_PRICE.early} if you subscribe by ${QP_PRICE.earlyUntil}`);
    const row = ALTERNATIVES.find((a) => a.name === "QuotedPart");
    expect(row?.price).toContain(`$${QP_PRICE.list}`);
    expect(row?.source?.read).toBe(QP_READ);
  });
  it("says where QuotedPart is ahead and what this app does not do", () => {
    expect(page).toContain("When QuotedPart is the better choice");
    expect(page).toContain(`${QP_INTEGRATIONS.length} systems`);
    expect(page).toContain("connects to QuickBooks only, and to no ERP");
    expect(page).toContain("Not for CUI or export-controlled drawings");
    expect(page).toContain("not affiliated with");
    expect(page).toContain("AI reading is not switched on yet");
    expect(page).toContain("not on sale yet");
  });
});

describe("/global-shop-solutions-alternative", () => {
  const page = pages.find((p) => p.route.path === "/global-shop-solutions-alternative")?.html ?? "";
  it("is built, linked from /compare and the footer, and in the sitemap", () => {
    expect(page).toContain(
      "A Global Shop Solutions alternative for shops that mainly need quoting",
    );
    expect(files.get("sitemap.xml")).toContain(`${SITE}/global-shop-solutions-alternative`);
    const compare = pages.find((p) => p.route.path === "/compare")?.html ?? "";
    expect(compare).toContain('href="/jobshop/global-shop-solutions-alternative"');
    expect(pages.find((p) => p.route.path === "/")?.html).toContain(
      'href="/jobshop/global-shop-solutions-alternative"',
    );
  });
  it("cites the vendor's own page and the read date on every row", () => {
    expect(GSS_READ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const r of GSS_ROWS) {
      const src = GSS_SOURCES[r.source];
      expect(src.url).toMatch(/^https:\/\/www\.globalshopsolutions\.com\//);
      expect(page).toContain(esc(src.url));
    }
    expect(page).toContain(`read ${GSS_READ}`);
  });
  it("counts the integrations it cites and quotes no price for the vendor", () => {
    expect(page).toContain(`${GSS_INTEGRATION_COUNT} applications listed on the page`);
    for (const r of GSS_ROWS) expect(r.gss, r.topic).not.toMatch(/\$\d/);
  });
  it("says where the ERP fits better and what this app does not do", () => {
    expect(page).toContain("When Global Shop Solutions is the better choice");
    expect(page).toContain("There is no Global Shop Solutions connection");
    expect(page).toContain("not affiliated");
    expect(page).toContain("AI reading is not switched on yet");
    expect(page).toContain("not on sale yet");
  });
});

describe("/e2-shop-system-alternative", () => {
  const page = pages.find((p) => p.route.path === "/e2-shop-system-alternative")?.html ?? "";
  it("is built, linked from /compare and the footer, and in the sitemap", () => {
    expect(page).toContain("An E2 Shop System alternative");
    expect(files.get("sitemap.xml")).toContain(`${SITE}/e2-shop-system-alternative`);
    const compare = pages.find((p) => p.route.path === "/compare")?.html ?? "";
    expect(compare).toContain('href="/jobshop/e2-shop-system-alternative"');
    expect(pages.find((p) => p.route.path === "/")?.html).toContain(
      'href="/jobshop/e2-shop-system-alternative"',
    );
  });
  it("cites ECI's own page and the read date on every fact", () => {
    expect(E2_READ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const f of E2_FACTS) {
      const src = E2_SOURCES[f.source];
      expect(src.url).toMatch(/^https:\/\/www\.(ecisolutions|shoptech)\.com\//);
      expect(page).toContain(esc(src.url));
    }
    expect(page).toContain(`read ${E2_READ}`);
    expect(page).toContain(E2_MFG_FEATURES[0]);
  });
  it("never claims E2 is discontinued, and quotes no price for ECI", () => {
    expect(page).not.toMatch(/end[- ]of[- ]life|discontinued|sunset/i);
    for (const f of E2_FACTS) expect(f.fact, f.when).not.toMatch(/\$\d/);
  });
  it("says what this app does not do and that there is no E2 connection", () => {
    expect(page).toContain("is not an ERP");
    expect(page).toContain("There is no E2 connection");
    expect(page).toContain("not affiliated with ECI");
    expect(page).toContain("not on sale yet");
  });
});
