// The site's Terms, Refund Policy and Acceptable Use pages: the same text the app makes a shop accept
// (apps/jobshop-quote/docs/legal/*.md), rendered safely, linked from every page and from pricing.
// Paddle's website review looks for these on the merchant's domain next to the pricing page.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { catalogueFiles } from "@site/catalogue";
import { LEGAL_PATHS, type LegalKey, legalDoc } from "@site/legal";
import { SITE_LEGAL_MARKDOWN } from "@site/legal-docs";
import { APP_LEGAL_DIR, SITE_LEGAL_KEYS } from "@site/legal-source";
import { inline, markdownToHtml, safeHref } from "@site/markdown";
import { publicRoutes } from "@site/routes";
import { describe, expect, it } from "vitest";

const KEYS = Object.keys(LEGAL_PATHS) as LegalKey[];
const site = catalogueFiles();
const page = (key: LegalKey) => String(site.get(`${LEGAL_PATHS[key].slice(1)}.html`) ?? "");

describe("legal documents", () => {
  it("are the app's own documents, unchanged (run `pnpm sync:legal`)", () => {
    expect(Object.keys(SITE_LEGAL_MARKDOWN).sort()).toEqual([...SITE_LEGAL_KEYS].sort());
    for (const key of SITE_LEGAL_KEYS) {
      const onDisk = readFileSync(join(APP_LEGAL_DIR, `${key}.md`), "utf8");
      expect(SITE_LEGAL_MARKDOWN[key], `${key}.md drifted: pnpm sync:legal`).toBe(onDisk);
    }
  });

  it("name the operator and a version date", () => {
    for (const key of KEYS) {
      const doc = legalDoc(key);
      expect(doc.operator).toBe("Maris Stella Labs LLC");
      expect(doc.version).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe("legal pages", () => {
  it("are written, indexable, in the sitemap and in llms.txt", () => {
    const sitemap = String(site.get("sitemap.xml") ?? "");
    const llms = String(site.get("llms.txt") ?? "");
    for (const key of KEYS) {
      const out = page(key);
      expect(out, key).toContain(`<h1>${legalDoc(key).title}</h1>`);
      expect(out).toContain(
        `<link rel="canonical" href="https://marisstella.app/jobshop${LEGAL_PATHS[key]}">`,
      );
      expect(out).not.toContain("noindex");
      expect(sitemap).toContain(`https://marisstella.app/jobshop${LEGAL_PATHS[key]}</loc>`);
      expect(llms).toContain(LEGAL_PATHS[key]);
    }
  });

  it("carry each document's sections and its contact line", () => {
    const terms = page("terms");
    expect(terms).toContain("<h2>1. Who we are</h2>");
    expect(terms).toContain("<h2>14. Governing law</h2>");
    expect(terms).toContain('<a href="mailto:hello@marisstella.app">hello@marisstella.app</a>');
    // The version line becomes the lede; it is not repeated in the body.
    expect(terms.match(/Version 2026-/g)?.length).toBe(1);
    const refunds = page("refunds");
    expect(refunds).toContain("<h2>30-day money-back guarantee</h2>");
    expect(refunds).toContain("<strong>full refund within 30 days</strong>");
    expect(page("acceptable-use")).toContain("<h2>Honest quoting</h2>");
  });

  it("link to the app's copy, which asks for acceptance", () => {
    for (const key of KEYS) {
      expect(page(key)).toContain(`href="https://jobshop-quote.marisstella.app/legal/${key}"`);
    }
  });

  it("are linked from every page's footer and from the pricing page", () => {
    for (const [rel, contents] of site) {
      if (!rel.endsWith(".html")) continue;
      expect(contents, rel).toContain('<a href="/jobshop/terms">Terms</a>');
      expect(contents, rel).toContain('<a href="/jobshop/refunds">Refunds</a>');
    }
    const pricing = String(site.get("pricing.html") ?? "");
    expect(pricing).toContain("full refund within 30 days of your first paid payment");
    expect(pricing).toContain('<a class="link" href="/jobshop/refunds">Refund Policy</a>');
  });

  it("are built before launch too, without an app link", () => {
    const closed = publicRoutes({
      appUrl: null,
      open: false,
      aiReading: false,
      inboundEmail: false,
      paidPlans: false,
    }).map((r) => r.path);
    for (const key of KEYS) expect(closed).toContain(LEGAL_PATHS[key]);
  });
});

describe("markdown renderer", () => {
  it("escapes raw HTML and drops unsafe links", () => {
    expect(inline('<script>alert(1)</script> & "x"')).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;",
    );
    expect(inline("[x](javascript:alert(1))")).not.toContain("href");
    expect(safeHref("java\tscript:alert(1)")).toBeNull();
    expect(safeHref("//evil.example")).toBeNull();
  });

  it("refuses syntax it does not render, so a document edit cannot publish broken markup", () => {
    expect(() => markdownToHtml("| a | b |\n| --- | --- |")).toThrow(/does not render line 1/);
    expect(() => markdownToHtml("1. one")).toThrow(/does not render/);
  });
});
