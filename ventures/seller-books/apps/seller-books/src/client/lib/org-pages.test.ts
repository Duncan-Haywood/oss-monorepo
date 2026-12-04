// The shop pages start loading before the click that opens them (perf, 2026-12-04;
// docs/history/seller-books-signed-in-prefetch-perf-2026-12-04.md). These checks pin the wiring:
// the router and the shop list share one loader, the list warms it only for a signed-in visitor
// (a signed-out visit downloads nothing more), and links preload their page's code on intent.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadOrgPages, warmOrgPages } from "./org-pages";

const src = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

describe("shop pages loader", () => {
  it("resolves the two components the router names", async () => {
    const mod = await loadOrgPages();
    expect(typeof mod.OrgLayout).toBe("function");
    expect(typeof mod.PnlPage).toBe("function");
  });

  it("warming returns at once and never throws", () => {
    expect(warmOrgPages()).toBeUndefined();
  });

  it("the router loads the shop pages through the shared loader and preloads on intent", () => {
    const router = src("../router.tsx");
    expect(router).toContain('lazyRouteComponent(loadOrgPages, "OrgLayout")');
    expect(router).toContain('lazyRouteComponent(loadOrgPages, "PnlPage")');
    expect(router).not.toContain('import("./routes/org")');
    expect(router).toContain('defaultPreload: "intent"');
  });

  it("the shop list warms the shop pages only once the visitor is signed in", () => {
    const pub = src("../routes/public.tsx");
    const orgsPage = pub.slice(pub.indexOf("export function OrgsPage"));
    expect(orgsPage).toMatch(/const signedIn = Boolean\(me\.data\);/);
    expect(orgsPage).toMatch(/if \(signedIn\) warmOrgPages\(\);/);
  });
});
