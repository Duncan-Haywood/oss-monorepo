import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { alias } from "./aliases.ts";

const require = createRequire(import.meta.url);
const tesseractJs = require.resolve("tesseract.js/package.json");
// The WebAssembly builds are tesseract.js's own dependency, at the version it pins.
const tesseractCore = createRequire(tesseractJs).resolve("tesseract.js-core/package.json");
const engData = require.resolve("@tesseract.js-data/eng/package.json");

/**
 * The OCR engine for scanned drawings with no text layer (src/client/lib/ocr.ts), served by the app
 * itself under /ocr/ so a drawing never leaves the browser and no CDN is fetched: tesseract.js's
 * worker, the three LSTM-only WebAssembly builds of Tesseract (the worker picks one by the
 * browser's SIMD support) and the English model. Emitted into the build; served from node_modules
 * by `vite dev`. The same setup as PayApps' scanned schedule of values import.
 */
const OCR_FILES: Record<string, string> = {
  "ocr/worker.min.js": join(dirname(tesseractJs), "dist/worker.min.js"),
  ...Object.fromEntries(
    ["", "simd-", "relaxedsimd-"].map((v) => [
      `ocr/core/tesseract-core-${v}lstm.wasm.js`,
      join(dirname(tesseractCore), `tesseract-core-${v}lstm.wasm.js`),
    ]),
  ),
  "ocr/lang/eng.traineddata.gz": join(dirname(engData), "4.0.0_best_int/eng.traineddata.gz"),
};

export function ocrAssets(): Plugin {
  return {
    name: "jobshop-ocr-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0]?.replace(/^\//, "") ?? "";
        const file = OCR_FILES[path];
        if (!file) return next();
        res.setHeader(
          "Content-Type",
          path.endsWith(".js") ? "text/javascript" : "application/octet-stream",
        );
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      // Only the browser build carries them; the Worker has no use for them.
      if (this.environment?.name !== "client") return;
      for (const [fileName, file] of Object.entries(OCR_FILES))
        this.emitFile({ type: "asset", fileName, source: readFileSync(file) });
    },
  };
}

/**
 * False for this app's schema modules (src/shared/*-schema.ts), true for everything else. A schema
 * module only declares zod schemas: building one changes nothing another module can see.
 */
export function schemaModuleHasSideEffects(id: string): boolean {
  return !/[\\/]src[\\/]shared[\\/][^/\\?]+-schema\.ts$/.test(id);
}

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare(), ocrAssets()],
  resolve: { alias },
  // Worker source maps stay (upload_source_maps sends them to Cloudflare, not to the public). The
  // browser bundle gets none: dist/client is served as public assets, and its .map files would
  // publish this proprietary app's source (sourcesContent). Guarded by scripts/check-no-client-maps.mjs.
  build: { sourcemap: true },
  environments: {
    client: {
      build: {
        sourcemap: false,
        // zod schemas are built by top-level calls, which the bundler keeps "for their side effects"
        // even when nothing uses the schema. src/shared keeps them in *-schema.ts files, and saying
        // those have none lets the browser build drop one whose exports no page uses (costing.ts
        // re-exports its schemas, computeCost parses with them, and no page calls it), so a page
        // that uses one helper does not download zod. The Worker build is unchanged.
        // docs/history/jobshop-quote-schemas-perf-2026-12-01.md.
        rolldownOptions: { treeshake: { moduleSideEffects: schemaModuleHasSideEffects } },
      },
    },
  },
});
