# Security queue

Open code-scanning alerts, most severe then oldest first. Generated hourly by
`.github/workflows/priv-security-alert-queue.yml` from `platform/ci/security_alerts.py`;
do not edit by hand. Take the first one whose claim branch
(`security-fix/code-scanning-<n>`) does not exist; its file says how.

Triaged already: alerts in `platform/security/codeql-triage.json` are listed apart, at the end; `docs/reports/*security-queue*.md` on main has earlier runs' notes. A false positive you find goes in the JSON file with its reason (only the owner can dismiss alerts).

Scanned commit: `b897e18bbbd9` (the commit most open alerts were last seen on). Fixes merged after it are still listed until CodeQL finishes on a newer main: `git diff --stat b897e18bbbd9 origin/main -- <path>` before fixing (each alert file says how).

- [critical] #1838 `GHSA-ghv9-86vm-4v8m` in `ventures/local-site-studio/package-lock.json:1`: alerts/1838.md
- [high] #1758 `CVE-2026-48815` in `ventures/trial-converter/Dockerfile:1`: alerts/1758.md
- [high] #1864 `GHSA-37g9-w4hg-h9qr` in `ventures/ai-first-markets/package-lock.json:1`: alerts/1864.md
- [high] #1869 `GHSA-37g9-w4hg-h9qr` in `ventures/local-site-studio/package-lock.json:1`: alerts/1869.md
- [high] #1872 `GHSA-37g9-w4hg-h9qr` in `ventures/real-estate-agent-photo-app/docs-site/package-lock.json:1`: alerts/1872.md
- [high] #1878 `CVE-2026-107494` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1878.md
- [high] #1879 `CVE-2026-107494` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1879.md
- [high] #1880 `CVE-2026-107494` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1880.md
- [high] #1881 `CVE-2026-107494` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1881.md
- [high] #1882 `CVE-2026-107494` in `ventures/ca-crypto-acb-calculator/Dockerfile:1`: alerts/1882.md
- [high] #1883 `CVE-2026-107494` in `ventures/ca-crypto-acb-calculator/Dockerfile:1`: alerts/1883.md
- [high] #1884 `CVE-2026-107494` in `ventures/trial-converter/Dockerfile:1`: alerts/1884.md
- [high] #1885 `CVE-2026-107494` in `ventures/trial-converter/Dockerfile:1`: alerts/1885.md
- [high] #1886 `CVE-2026-140252` in `ventures/trial-converter/Dockerfile:1`: alerts/1886.md
- [high] #1887 `CVE-2026-107494` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1887.md
- [high] #1888 `CVE-2026-107494` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1888.md
- [high] #1889 `CVE-2026-140252` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1889.md
- [high] #1890 `CVE-2026-32882` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1890.md
- [high] #1891 `CVE-2026-84384` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1891.md
- [high] #1892 `CVE-2026-84447` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1892.md
- [high] #1893 `CVE-2026-140252` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1893.md

## Triaged, awaiting dismissal

Read and judged false positives (`platform/security/codeql-triage.json`): not work
for a session. The owner dismisses each on its alert page.

- [high] #7 `py/clear-text-storage-sensitive-data` in `platform/security/risk_review.py:611`: alerts/7.md
- [high] #12 `py/clear-text-logging-sensitive-data` in `platform/ci/secrets_inventory.py:261`: alerts/12.md
- [high] #34 `py/clear-text-logging-sensitive-data` in `ventures/einvoice-preflight/src/einvoice_preflight/cli.py:887`: alerts/34.md
- [high] #38 `py/clear-text-logging-sensitive-data` in `portfolio/monetization/monetization.py:325`: alerts/38.md
- [high] #39 `py/clear-text-logging-sensitive-data` in `portfolio/monetization/monetization.py:333`: alerts/39.md
- [high] #42 `py/clear-text-logging-sensitive-data` in `platform/security/risk_review.py:605`: alerts/42.md
- [high] #43 `py/clear-text-logging-sensitive-data` in `platform/security/risk_review.py:612`: alerts/43.md
- [high] #104 `js/regex-injection` in `platform/ci/copy_drift.mjs:189`: alerts/104.md
- [high] #105 `js/regex-injection` in `platform/ci/copy_drift.mjs:190`: alerts/105.md
- [high] #106 `js/regex-injection` in `ventures/dxf-nesting/dxf.mjs:174`: alerts/106.md
- [high] #741 `js/incomplete-sanitization` in `ventures/shopify-to-woocommerce-converter/converter.mjs:69`: alerts/741.md
- [high] #960 `js/xss-through-dom` in `ventures/quick-pick-survey/site/rank.html:461`: alerts/960.md
- [high] #968 `js/xss-through-dom` in `ventures/shed-designer/hoa-page.mjs:59`: alerts/968.md
- [high] #969 `js/xss-through-dom` in `ventures/silence-cutter/index.html:258`: alerts/969.md
- [high] #1049 `js/incomplete-url-substring-sanitization` in `platform/pages/check.mjs:1551`: alerts/1049.md
- [high] #1050 `js/incomplete-url-substring-sanitization` in `platform/pages/custom-domain.test.mjs:161`: alerts/1050.md
- [high] #1086 `js/disabling-certificate-validation` in `ventures/status-keeper/certs.mjs:12`: alerts/1086.md
- [high] #1181 `js/redos` in `ventures/regex-redos-check/cli.test.mjs:81`: alerts/1181.md
- [high] #1182 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:9`: alerts/1182.md
- [high] #1183 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:9`: alerts/1183.md
- [high] #1184 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:9`: alerts/1184.md
- [high] #1185 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:9`: alerts/1185.md
- [high] #1186 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:9`: alerts/1186.md
- [high] #1187 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:9`: alerts/1187.md
- [high] #1188 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:9`: alerts/1188.md
- [high] #1189 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:9`: alerts/1189.md
- [high] #1190 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:16`: alerts/1190.md
- [high] #1191 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:16`: alerts/1191.md
- [high] #1192 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:16`: alerts/1192.md
- [high] #1193 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:16`: alerts/1193.md
- [high] #1194 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:45`: alerts/1194.md
- [high] #1195 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:143`: alerts/1195.md
- [high] #1196 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:143`: alerts/1196.md
- [high] #1197 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:143`: alerts/1197.md
- [high] #1198 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:157`: alerts/1198.md
- [high] #1199 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:157`: alerts/1199.md
- [high] #1200 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:157`: alerts/1200.md
- [high] #1201 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:157`: alerts/1201.md
- [high] #1202 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:167`: alerts/1202.md
- [high] #1203 `js/redos` in `ventures/regex-redos-check/engine.test.mjs:181`: alerts/1203.md
- [high] #1208 `js/redos` in `ventures/devsec-toolkit/tests/fixtures/vulnerable-repo/src/validate.js:1`: alerts/1208.md
- [high] #1434 `py/clear-text-logging-sensitive-data` in `portfolio/smb/cbp_counts.py:150`: alerts/1434.md
- [high] #1543 `js/incomplete-multi-character-sanitization` in `ventures/machine-shop-guides/coc.test.mjs:11`: alerts/1543.md
