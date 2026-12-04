// The shop picker (/orgs) fetches the signed-in pages' code while the user reads the list, so a click
// into a shop waits only for its data (routes/public.tsx, OrgsPage). That only works while the picker
// imports the same module the router loads /o/$orgId from: a rename on one side would leave the
// prefetch fetching nothing useful, with no test failing. Perf, 2026-12-04
// (docs/history/seller-books-org-prefetch-perf-2026-12-04.md).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = (p: string) => readFileSync(new URL(`../../src/client/${p}`, import.meta.url), "utf8");

describe("shop picker prefetch", () => {
  it("imports the module the router serves the org layout from", () => {
    const layout = src("router.tsx").match(
      /lazyRouteComponent\(\(\) => import\("\.\/routes\/([^"]+)"\), "OrgLayout"\)/,
    );
    expect(layout?.[1]).toBe("org");
    expect(src("routes/public.tsx")).toContain(`import("./${layout?.[1]}")`);
  });
});
