import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { alias } from "./aliases.ts";
import { normalizeBasePath } from "./src/shared/base-path.ts";

// BASE_PATH=/seller-books/app serves the app under https://marisstella.app/seller-books/app/ next to the
// marketing site (docs/DEPLOY.md, "Path prefix"). Empty (the default) serves it at the host root:
// local dev, tests, or a host of its own. The client reads it back as import.meta.env.BASE_URL
// (src/client/lib/base-path.ts).
const BASE_PATH = normalizeBasePath(process.env.BASE_PATH);

const require = createRequire(import.meta.url);
const tesseractJs = require.resolve("tesseract.js/package.json");
// The WebAssembly builds are tesseract.js's own dependency, at the version it pins.
const tesseractCore = createRequire(tesseractJs).resolve("tesseract.js-core/package.json");
const engData = require.resolve("@tesseract.js-data/eng/package.json");
const versionOf = (pkg: string): string => JSON.parse(readFileSync(pkg, "utf8")).version;

/**
 * The OCR files' directory carries the versions of what is in it (tesseract.js, which pins its WebAssembly
 * core, and the English model package), so a file at a given URL never changes and `public/_headers` can
 * let the browser keep it for a year without asking again (perf, 2026-12-01). tesseract.js picks the core
 * and model by file name, so the version goes in the directory, not the name. A dependency bump changes the
 * directory and the next visit fetches the new files once.
 */
export const OCR_DIR = `ocr/tesseract-${versionOf(tesseractJs)}-eng-${versionOf(engData)}`;

/**
 * The OCR engine that reads a receipt photo into the "Add a lot" form (src/client/lib/ocr.ts), served by the
 * app itself under <base>/ocr/ so the photo never leaves the browser to be read and no CDN is fetched:
 * tesseract.js's worker, the three LSTM-only WebAssembly builds (the worker picks one by the browser's SIMD
 * support) and the English model. Emitted into the browser build; served from node_modules by `vite dev`.
 * The same arrangement as payapps' scanned-SOV import.
 */
const OCR_FILES: Record<string, string> = {
  [`${OCR_DIR}/worker.min.js`]: join(dirname(tesseractJs), "dist/worker.min.js"),
  ...Object.fromEntries(
    ["", "simd-", "relaxedsimd-"].map((v) => [
      `${OCR_DIR}/core/tesseract-core-${v}lstm.wasm.js`,
      join(dirname(tesseractCore), `tesseract-core-${v}lstm.wasm.js`),
    ]),
  ),
  [`${OCR_DIR}/lang/eng.traineddata.gz`]: join(
    dirname(engData),
    "4.0.0_best_int/eng.traineddata.gz",
  ),
};

export function ocrAssets(): Plugin {
  return {
    name: "seller-books-ocr-assets",
    // src/client/lib/ocr.ts reads the directory back (it falls back to plain "ocr" where no build runs).
    config: () => ({ define: { "import.meta.env.OCR_DIR": JSON.stringify(OCR_DIR) } }),
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? "").split("?")[0] ?? "";
        const path = (url.startsWith(`${BASE_PATH}/`) ? url.slice(BASE_PATH.length) : url).replace(
          /^\//,
          "",
        );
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
    writeBundle(options) {
      // Cloudflare matches _headers rules against the full request path, prefix included (the asset
      // worker's attachCustomHeaders runs on the request URL, not the base_path-stripped one), so under
      // BASE_PATH the long-cache rule for /ocr/* needs the prefix too.
      if (this.environment?.name !== "client" || !BASE_PATH || !options.dir) return;
      const headers = join(options.dir, "_headers");
      if (!existsSync(headers)) return;
      writeFileSync(
        headers,
        readFileSync(headers, "utf8").replace(/^\/ocr\/\*$/m, `${BASE_PATH}/ocr/*`),
      );
    },
  };
}

export default defineConfig({
  base: `${BASE_PATH}/`,
  plugins: [
    react(),
    tailwindcss(),
    cloudflare({
      // The built wrangler.json (what the deploy uploads) carries the same prefix: assets are looked
      // up under it, only <base>/api/* runs the Worker first, and the Worker strips it.
      config: (worker) => {
        if (!BASE_PATH) return;
        worker.vars = { ...worker.vars, BASE_PATH };
        if (worker.assets) {
          worker.assets.base_path = `${BASE_PATH}/`;
          worker.assets.run_worker_first = [`${BASE_PATH}/api/*`];
        }
      },
    }),
    ocrAssets(),
  ],
  resolve: { alias },
  // Worker source maps stay (upload_source_maps sends them to Cloudflare, not to the public). The
  // browser bundle gets none: dist/client is served as public assets, and its .map files would
  // publish this proprietary app's source (sourcesContent). Guarded by scripts/check-no-client-maps.mjs.
  build: { sourcemap: true },
  environments: { client: { build: { sourcemap: false } } },
});
