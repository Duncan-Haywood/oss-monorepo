// The home page's worked example is computed by the app's pay-app math; these pin the figures a
// person can check by hand, so a change in the math or the example shows up here first.
import { buildSite } from "@site/build";
import { exampleApplication } from "@site/example";
import { describe, expect, it } from "vitest";

describe("home page worked example", () => {
  it("is application #2 with hand-checkable G702-style totals", () => {
    const app = exampleApplication();
    const s = app.summary;
    expect(app.number).toBe(2);
    // 210,000 original + CO 1's 9,500 (approved Oct 14, inside this period)
    expect(s.netChangeByChangeOrdersCents).toBe(950_000);
    expect(s.contractSumToDateCents).toBe(21_950_000);
    // 58,800 (line 1) + 31,000 (line 2) + 12,300 stored (line 3) + 4,750 (line 5, CO 1)
    expect(s.totalCompletedAndStoredCents).toBe(10_685_000);
    // 10% of 94,550 work + 10% of 12,300 stored
    expect(s.retainageOnCompletedWorkCents).toBe(945_500);
    expect(s.retainageOnStoredMaterialsCents).toBe(123_000);
    expect(s.totalRetainageCents).toBe(1_068_500);
    // application #1: 33,600 work + 24,800 stored, less 10%
    expect(s.lessPreviousCertificatesCents).toBe(5_256_000);
    // 106,850 - 10,685 - 52,560
    expect(s.currentPaymentDueCents).toBe(4_360_500);
    expect(app.lines.map((l) => l.percentCompleteBps)).toEqual([7000, 5000, 3000, 0, 5000]);
    expect(app.lines.map((l) => l.scheduledValueCents)).toEqual([
      8_400_000, 6_200_000, 4_100_000, 2_300_000, 950_000,
    ]);
  });

  it("is on the home page, labelled as an example, with no inline styles", () => {
    const home =
      buildSite({ siteUrl: "https://marisstella.app/payapps", appUrl: null }).get("index.html") ??
      "";
    expect(home).toContain("Worked example");
    expect(home).toContain("a made-up electrical job");
    expect(home).toContain("$43,605.00");
    expect(home).toContain("Contract sum to date (CO 1 +$9,500.00)");
    expect(home).not.toContain("style=");
  });
});

describe("home and features page app screenshots", () => {
  it("shows each committed still at its real size, with alt text and lazy loading", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const { SHOTS_DIR } = await import("@site/catalogue");
    const site = buildSite({ siteUrl: "https://marisstella.app/payapps", appUrl: null });
    const home = site.get("index.html") ?? "";
    const features = site.get([...site.keys()].find((k) => k.startsWith("features")) ?? "") ?? "";
    const imgs = [home, features].flatMap((p) => [
      ...p.matchAll(/<img src="\/payapps\/shots\/([^"]+)"([^>]*)>/g),
    ]);
    // Phone versions of a laptop still (<source> in a <picture>), at 2x.
    const sources = [home, features].flatMap((p) => [
      ...p.matchAll(
        /<source media="\(max-width: [\d.]+rem\)" srcset="\/payapps\/shots\/([^" ]+) 2x"([^>]*)>(?=<img )/g,
      ),
    ]);
    expect(sources.length).toBeGreaterThan(0);
    for (const [, name, attrs] of sources) {
      const b = readFileSync(`${SHOTS_DIR}/${name}`);
      expect(b.subarray(12, 16).toString("latin1"), name).toBe("VP8X");
      const [, cw, ch] = /width="(\d+)" height="(\d+)"/.exec(attrs ?? "") ?? [];
      expect(`${b.readUIntLE(24, 3) + 1}x${b.readUIntLE(27, 3) + 1}`, name).toBe(
        `${Number(cw) * 2}x${Number(ch) * 2}`,
      );
    }
    // Every committed still is shown on one of the two pages, and nothing points at a missing file.
    expect([...new Set([...imgs, ...sources].map((m) => m[1]))].sort()).toEqual(
      readdirSync(SHOTS_DIR).sort(),
    );
    for (const [, name, attrs] of imgs) {
      // A VP8X WebP header stores canvas width-1 and height-1 as 24-bit little-endian at 24 and 27.
      const b = readFileSync(`${SHOTS_DIR}/${name}`);
      expect(b.subarray(12, 16).toString("latin1"), name).toBe("VP8X");
      const w = b.readUIntLE(24, 3) + 1;
      const h = b.readUIntLE(27, 3) + 1;
      const [, cw, ch] = /width="(\d+)" height="(\d+)"/.exec(attrs ?? "") ?? [];
      // The phone still is captured at 2x; the attributes give its CSS size.
      const scale = w / Number(cw);
      expect([1, 2], `${name} is ${w}x${h}, attributes say ${cw}x${ch}`).toContain(scale);
      expect(h / scale, name).toBe(Number(ch));
      expect(attrs).toMatch(/loading="lazy"/);
      expect(attrs).toMatch(/alt="[^"]{40,}"/);
    }
    expect(home).toContain("Nothing here is a customer's job.");
  });
});

describe("home page Crew-plan screenshots", () => {
  it("shows the lien waiver card beside both QuickBooks cards, under their own heading", () => {
    const site = buildSite({ siteUrl: "https://marisstella.app/payapps", appUrl: null });
    const home = site.get("index.html") ?? "";
    const row = /<h3 id="shots-crew-h"[\s\S]*?<\/section>/.exec(home)?.[0] ?? "";
    expect(row).toContain("On the Crew plan");
    const order = [
      "lien-waivers-desktop.webp",
      "quickbooks-desktop.webp",
      "quickbooks-sent-desktop.webp",
    ];
    const at = order.map((f) => row.indexOf(`/payapps/shots/${f}`));
    expect(
      at.every((i) => i > 0),
      JSON.stringify(at),
    ).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(row).toContain('href="/payapps/pricing"');
  });
});

describe("features page app screenshots", () => {
  it("shows the job, pay app, cash, change order, lien waiver and QuickBooks (before and after sending) stills under their sections", () => {
    const site = buildSite({ siteUrl: "https://marisstella.app/payapps", appUrl: null });
    const key = [...site.keys()].find((k) => k.startsWith("features"));
    const features = site.get(key ?? "") ?? "";
    for (const [id, file] of [
      ["schedule-of-values", "job-desktop.webp"],
      ["monthly-pay-app", "pay-app-2-desktop.webp"],
      ["cash", "cash-desktop.webp"],
      ["change-orders", "change-order-desktop.webp"],
      ["lien-waivers", "lien-waivers-desktop.webp"],
      ["quickbooks", "quickbooks-desktop.webp"],
      ["quickbooks", "quickbooks-sent-desktop.webp"],
    ]) {
      const section = new RegExp(`<section class="feature" id="${id}">([\\s\\S]*?)</section>`).exec(
        features,
      );
      expect(section?.[1], id).toContain(`/payapps/shots/${file}`);
    }
  });
});
