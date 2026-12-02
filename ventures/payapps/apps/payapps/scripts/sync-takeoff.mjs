#!/usr/bin/env node
// Copies the residential takeoff's plan-to-material-list modules (ventures/residential-takeoff/
// apps/wall-framing-takeoff/planlist.mjs and every module it imports) into
// src/client/vendor/takeoff/, so the estimates page can re-run a plan kept on an estimate in the
// browser. A copy, not an import across ventures: the deploy workflow checks out ventures/payapps
// alone. src/shared/takeoff-vendor-parity.test.ts fails when the copy and the source differ;
// run this script to bring the copy level:
//
//   node apps/payapps/scripts/sync-takeoff.mjs           # copy
//   node apps/payapps/scripts/sync-takeoff.mjs --check   # exit 1 if the copy is stale
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const SOURCE = join(here, "../../../../residential-takeoff/apps/wall-framing-takeoff");
export const VENDOR = join(here, "../src/client/vendor/takeoff");
export const ENTRY = "planlist.mjs";

/** The entry and every module it reaches through `from "./x.mjs"`, sorted. */
export function closure(root = SOURCE, entry = ENTRY) {
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const f = queue.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    const text = readFileSync(join(root, f), "utf8");
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*"\.\/([^"]+\.mjs)"/g)) queue.push(m[1]);
  }
  return [...seen].sort();
}

/** Files whose copy is missing, different, or no longer reached from the entry. */
export function stale() {
  const want = closure();
  const out = [];
  for (const f of want) {
    const dest = join(VENDOR, f);
    if (!existsSync(dest) || readFileSync(dest, "utf8") !== readFileSync(join(SOURCE, f), "utf8"))
      out.push(f);
  }
  const have = existsSync(VENDOR) ? readdirSync(VENDOR).filter((f) => f.endsWith(".mjs")) : [];
  for (const f of have) if (!want.includes(f)) out.push(f);
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!existsSync(join(SOURCE, ENTRY))) {
    console.error(
      `sync-takeoff: ${join(SOURCE, ENTRY)} not found (check out ventures/residential-takeoff)`,
    );
    process.exit(2);
  }
  const s = stale();
  if (process.argv.includes("--check")) {
    if (s.length) {
      console.error(
        `sync-takeoff: the copy is stale: ${s.join(", ")}. Run node apps/payapps/scripts/sync-takeoff.mjs`,
      );
      process.exit(1);
    }
    console.log("sync-takeoff: the copy matches the source.");
    process.exit(0);
  }
  mkdirSync(VENDOR, { recursive: true });
  const want = closure();
  for (const f of readdirSync(VENDOR))
    if (f.endsWith(".mjs") && !want.includes(f)) rmSync(join(VENDOR, f));
  for (const f of want) writeFileSync(join(VENDOR, f), readFileSync(join(SOURCE, f), "utf8"));
  console.log(`sync-takeoff: ${want.length} modules copied (${s.length} changed).`);
}
