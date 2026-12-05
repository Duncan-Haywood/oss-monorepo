// The app screenshots (public/shots/, captured by apps/jobshop-quote `pnpm stills`): every committed
// still is shown, at its real size, with alt text, and the copy says the data is made up.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSite } from "@site/build";
import { LAUNCH } from "@site/config";
import { MODULES } from "@site/module-data";
import { AFTER_SENT, PHONE_SHOT_MAX_WIDTH, SHOTS } from "@site/pages";
import { describe, expect, it } from "vitest";

const SHOTS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "public", "shots");
const files = buildSite({ siteUrl: "https://example.test", basePath: "", launch: LAUNCH });
const html = [...files].filter(([f]) => f.endsWith(".html")).map(([, c]) => c as string);

/** A VP8X WebP header stores canvas width-1 and height-1 as 24-bit little-endian at 24 and 27. */
function webpSize(name: string): [number, number] {
  const b = readFileSync(join(SHOTS_DIR, name));
  expect(b.subarray(12, 16).toString("latin1"), name).toBe("VP8X");
  return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
}

describe("app screenshots", () => {
  it("lists exactly the committed stills", () => {
    expect(
      Object.values(SHOTS)
        .map((s) => s.file)
        .sort(),
    ).toEqual(readdirSync(SHOTS_DIR).sort());
  });

  it.each(Object.values(SHOTS).map((s) => [s.file, s] as const))(
    "%s is shown at its real size, lazily, with alt text",
    (file, s) => {
      const [w, h] = webpSize(file);
      // The phone still is captured at 2x; width and height give its CSS size.
      const scale = w / s.width;
      expect([1, 2], `${file} is ${w}x${h}, SHOTS says ${s.width}x${s.height}`).toContain(scale);
      expect(h / scale, file).toBe(s.height);
      const tags = html.flatMap(
        (p) => p.match(new RegExp(`<img src="/shots/${file}"[^>]*>`, "g")) ?? [],
      );
      expect(tags.length, `${file} is on no page`).toBeGreaterThan(0);
      for (const t of tags) {
        expect(t).toContain(`width="${s.width}" height="${s.height}"`);
        expect(t).toContain('loading="lazy"');
        expect(t).toMatch(/alt="[^"]{80,}"/);
      }
    },
  );

  it("never blows a phone still up to a desktop column", () => {
    // A phone still in a figure of its own would otherwise run the column's width (1,670 px tall at
    // 1280 on the quote-acceptance page before 2026-11-29).
    for (const s of Object.values(SHOTS).filter((x) => x.width <= PHONE_SHOT_MAX_WIDTH)) {
      for (const p of html) {
        for (const fig of p.match(/<figure class="[^"]*"[\s\S]*?<\/figure>/g) ?? []) {
          if (!fig.includes(`/shots/${s.file}"`)) continue;
          expect(fig, s.file).toMatch(/^<figure class="[^"]*\bshot-phone\b/);
        }
      }
    }
  });

  it("keeps the customer-page still short enough for the home band", () => {
    // Cropped at the accept card: the terms are on the PDF still beside it.
    expect(SHOTS.customerPage.height).toBeLessThanOrEqual(960);
  });

  it("shows what happens after a quote is sent on the home page, each still linked to its module page", () => {
    // Before 2026-11-29 the home band stopped at the quote log; Win/loss and Shop load were only on
    // their own module pages.
    const home = files.get("index.html") as string;
    const strip = home.match(/<div class="shot-strip">[\s\S]*?<\/div>/)?.[0] ?? "";
    expect(AFTER_SENT.map((a) => a.shot)).toEqual(["quoteLog", "winLoss", "shopLoad"]);
    for (const a of AFTER_SENT) {
      const m = MODULES.find((x) => x.id === a.module);
      expect(m, a.module).toBeDefined();
      expect(strip).toContain(`<img src="/shots/${SHOTS[a.shot].file}"`);
      expect(strip).toContain(`href="${m?.path}"`);
      // A desktop still: thumbnails of phone stills would be blown up, not shrunk.
      expect(SHOTS[a.shot].width).toBeGreaterThan(PHONE_SHOT_MAX_WIDTH);
    }
  });

  it("shows a turned part's quote line on the turning guide and the quoting module page", () => {
    // Before 2026-11-29 the only quote-line still was the milled bracket, on pages that sell turning.
    const quoting = MODULES.find((m) => m.id === "quoting");
    for (const page of ["how-to-quote-cnc-turning", quoting?.path.slice(1)]) {
      const p = [...files].find(([f]) => f === `${page}.html` || f === `${page}/index.html`)?.[1];
      expect(p, page).toBeDefined();
      expect(p as string, page).toContain(`<img src="/shots/${SHOTS.quoteLineTurned.file}"`);
    }
  });

  it("says the shop and part are made up, on the home page", () => {
    expect(files.get("index.html")).toContain("The shop, customer and part are made up");
  });
});
