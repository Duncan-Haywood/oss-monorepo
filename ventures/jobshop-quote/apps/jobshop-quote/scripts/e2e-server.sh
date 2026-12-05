#!/usr/bin/env bash
# Starts Job Shop Quote for Playwright (playwright.config.ts `webServer`), fully offline:
#  - fresh local D1/R2 in .wrangler/e2e on every run (the demo's .wrangler/demo and the developer's
#    .wrangler/state are never touched); E2E_KEEP_STATE=1 keeps the data from the last run;
#  - schema from the committed D1 migrations, the same files production applies;
#  - FAKE_EXTERNALS=true: rule-based FakeLlm extractor and text converter, no network, no API key.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${E2E_PORT:-5198}"
PERSIST=".wrangler/e2e"
export WRANGLER_SEND_METRICS=false

if [[ "${E2E_KEEP_STATE:-0}" != "1" ]]; then
  rm -rf "$PERSIST"
fi
mkdir -p "$PERSIST"

# Applying the migrations costs ~0.4 s each (wrangler starts a fresh Miniflare per file; payapps'
# 113 took 43 s), so the migrated D1 is kept in .wrangler/e2e-migrated/<key> and copied in on the
# next run. The key covers every migration's name and bytes, wrangler.jsonc and the installed
# wrangler, so an edited or added migration rebuilds it; wrangler still runs below on the copy and
# applies anything missing. E2E_FRESH_D1=1 skips the copy.
# docs/history/bet-e2e-d1-migrations-perf-2026-11-30.md
TEMPLATES=".wrangler/e2e-migrated"
KEY="$({ printf '%s\n' migrations/*.sql; cat migrations/*.sql wrangler.jsonc node_modules/wrangler/package.json; } | sha256sum | cut -c1-16)"
FRESH=1
if [[ "${E2E_KEEP_STATE:-0}" != "1" && "${E2E_FRESH_D1:-0}" != "1" && -d "$TEMPLATES/$KEY" ]]; then
  cp -a "$TEMPLATES/$KEY/." "$PERSIST/"
  FRESH=0
  echo "[e2e] D1 copied from $TEMPLATES/$KEY"
fi

echo "[e2e] applying D1 migrations to $PERSIST"
pnpm exec wrangler d1 migrations apply DB --local --persist-to "$PERSIST" >/dev/null

if [[ "$FRESH" == "1" && "${E2E_KEEP_STATE:-0}" != "1" ]]; then
  rm -rf "$TEMPLATES" && mkdir -p "$TEMPLATES"
  cp -a "$PERSIST" "$TEMPLATES/$KEY.tmp" && mv "$TEMPLATES/$KEY.tmp" "$TEMPLATES/$KEY"
fi

echo "[e2e] starting vite dev on :$PORT"
exec pnpm exec vite dev --config test/e2e/vite.e2e.config.ts --port "$PORT" --strictPort
