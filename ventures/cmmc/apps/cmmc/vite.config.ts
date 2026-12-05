import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { alias } from "./aliases.ts";

// The control library (src/shared/controls) only builds its own lookup tables at load time
// (ROWS.map, new Map, the CSV-import phrase tables), which the bundler cannot prove pure, so a page
// that imports one constant from a module that imports the library kept a bare
// `import "./controls"` and downloaded the whole 110-requirement catalog (about 10 kB gzipped) for
// nothing: the dashboard did, through personnel.ts. Declaring the library free of side effects lets
// an unused import of it drop; a page that uses any of it still gets all the code it needs.
// Anything else keeps the bundler's default (undefined). Before/after: route-closure.mjs, see
// docs/history/cmmc-route-chunks-perf-2026-11-30.md.
const CONTROL_LIBRARY = /[\\/]src[\\/]shared[\\/]controls[\\/][^\\/]+\.(ts|json)$/;
const controlLibraryIsPure = (id: string) => (CONTROL_LIBRARY.test(id) ? false : undefined);

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare()],
  resolve: { alias },
  // Worker source maps stay (upload_source_maps sends them to Cloudflare, not to the public). The
  // browser bundle gets none: dist/client is served as public assets, and its .map files would
  // publish this proprietary app's source (sourcesContent). Guarded by scripts/check-no-client-maps.mjs.
  build: { sourcemap: true },
  environments: {
    client: {
      build: {
        sourcemap: false,
        rolldownOptions: { treeshake: { moduleSideEffects: controlLibraryIsPure } },
      },
    },
  },
});
