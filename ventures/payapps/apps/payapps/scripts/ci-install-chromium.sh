#!/usr/bin/env bash
# Installs the browser the e2e suite launches, for CI (payapps-ci.yml, job "payapps (browser e2e)").
#
# The suite runs headless with Playwright's default channel, so it launches chromium-headless-shell
# and never the full Chrome for Testing build (187 MiB). `--only-shell` downloads just the shell.
#
# System libraries: `playwright install --with-deps` ran apt on every job (apt-get update plus 19
# packages, about 13 s typically and 4 min once on a slow mirror), although the runner image already
# carries every library the shell links against. So this script checks the shell's binaries the way
# Playwright's own launch-time check does (ldd over every executable and .so in the browser
# directory) and runs `playwright install-deps chromium` only when a library is missing.
# docs/history/payapps-e2e-browser-install-perf-2026-12-04.md has the measurements.
#
# Usage (from apps/payapps): bash scripts/ci-install-chromium.sh
#   CHECK_ONLY=1   report missing libraries and exit 1 if any, installing nothing (for local runs)
set -euo pipefail
cd "$(dirname "$0")/.."

browsers="${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}"

if [[ "${CHECK_ONLY:-}" != "1" ]]; then
  pnpm exec playwright install --only-shell chromium
fi

shopt -s nullglob
dirs=("$browsers"/chromium_headless_shell-*/)
shopt -u nullglob
if [[ ${#dirs[@]} -eq 0 ]]; then
  echo "ci-install-chromium: no chromium_headless_shell-* under $browsers" >&2
  exit 1
fi

missing=""
for dir in "${dirs[@]}"; do
  while IFS= read -r -d '' file; do
    # Only ELF files: ldd on a script or data file says "not a dynamic executable".
    [[ "$(head -c 4 "$file" | od -An -c | tr -d ' ')" == '177ELF' ]] || continue
    # The browser directory's own libraries count as present (Playwright sets the same path).
    out="$(LD_LIBRARY_PATH="$(dirname "$file")${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" ldd "$file" 2>/dev/null || true)"
    found="$(grep 'not found' <<<"$out" | awk '{print $1}' || true)"
    [[ -n "$found" ]] && missing+="$found"$'\n'
  done < <(find "$dir" -type f \( -perm -u+x -o -name '*.so' -o -name '*.so.*' \) -print0)
done
missing="$(sort -u <<<"$missing" | sed '/^$/d')"

if [[ -z "$missing" ]]; then
  echo "ci-install-chromium: every library the headless shell links against is present; apt skipped"
  exit 0
fi

echo "ci-install-chromium: missing libraries:"
echo "$missing" | sed 's/^/  /'
if [[ "${CHECK_ONLY:-}" == "1" ]]; then
  exit 1
fi
pnpm exec playwright install-deps chromium
