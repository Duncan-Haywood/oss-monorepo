# Security queue

Open code-scanning alerts, most severe then oldest first. Generated hourly by
`.github/workflows/priv-security-alert-queue.yml` from `platform/ci/security_alerts.py`;
do not edit by hand. Take the first one whose claim branch
(`security-fix/code-scanning-<n>`) does not exist; its file says how.

Triaged already: alerts in `platform/security/codeql-triage.json` are listed apart, at the end; `docs/reports/*security-queue*.md` on main has earlier runs' notes. A false positive you find goes in the JSON file with its reason (only the owner can dismiss alerts).

Scanned commit: `6aa46378fa14` (the commit most open alerts were last seen on). Fixes merged after it are still listed until CodeQL finishes on a newer main: `git diff --stat 6aa46378fa14 origin/main -- <path>` before fixing (each alert file says how).

- [critical] #1838 `GHSA-ghv9-86vm-4v8m` in `ventures/local-site-studio/package-lock.json:1`: alerts/1838.md
- [critical] #1984 `CVE-2026-137199` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1984.md
- [high] #1869 `GHSA-37g9-w4hg-h9qr` in `ventures/local-site-studio/package-lock.json:1`: alerts/1869.md
- [high] #1878 `CVE-2026-107494` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1878.md
- [high] #1879 `CVE-2026-107494` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1879.md
- [high] #1880 `CVE-2026-107494` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1880.md
- [high] #1881 `CVE-2026-107494` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1881.md
- [high] #1887 `CVE-2026-107494` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1887.md
- [high] #1888 `CVE-2026-107494` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1888.md
- [high] #1889 `CVE-2026-140252` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1889.md
- [high] #1893 `CVE-2026-140252` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1893.md
- [high] #1895 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1895.md
- [high] #1896 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1896.md
- [high] #1897 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1897.md
- [high] #1898 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1898.md
- [high] #1899 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1899.md
- [high] #1900 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1900.md
- [high] #1923 `CVE-2026-140044` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1923.md
- [high] #1924 `CVE-2026-140044` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1924.md
- [high] #1925 `CVE-2026-140044` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1925.md
- [high] #1926 `CVE-2026-140234` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1926.md
- [high] #1927 `CVE-2026-140235` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1927.md
- [high] #1928 `CVE-2026-140236` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1928.md
- [high] #1929 `CVE-2026-140238` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1929.md
- [high] #1930 `CVE-2026-140239` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1930.md
- [high] #1931 `CVE-2026-140240` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1931.md
- [high] #1932 `CVE-2026-140241` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1932.md
- [high] #1933 `CVE-2026-140242` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1933.md
- [high] #1934 `CVE-2026-140244` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1934.md
- [high] #1935 `CVE-2026-140245` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1935.md
- [high] #1936 `CVE-2026-140246` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1936.md
- [high] #1937 `CVE-2026-140247` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1937.md
- [high] #1938 `CVE-2026-140248` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1938.md
- [high] #1939 `CVE-2026-140249` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1939.md
- [high] #1940 `CVE-2026-140250` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1940.md
- [high] #1941 `CVE-2026-140251` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1941.md
- [high] #1942 `CVE-2026-140234` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1942.md
- [high] #1943 `CVE-2026-140235` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1943.md
- [high] #1944 `CVE-2026-140236` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1944.md
- [high] #1945 `CVE-2026-140238` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1945.md
- [high] #1946 `CVE-2026-140239` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1946.md
- [high] #1947 `CVE-2026-140240` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1947.md
- [high] #1948 `CVE-2026-140241` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1948.md
- [high] #1949 `CVE-2026-140242` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1949.md
- [high] #1950 `CVE-2026-140244` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1950.md
- [high] #1951 `CVE-2026-140245` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1951.md
- [high] #1952 `CVE-2026-140246` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1952.md
- [high] #1953 `CVE-2026-140247` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1953.md
- [high] #1954 `CVE-2026-140248` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1954.md
- [high] #1955 `CVE-2026-140249` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1955.md
- [high] #1956 `CVE-2026-140250` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1956.md
- [high] #1957 `CVE-2026-140251` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1957.md
- [high] #1958 `javascript.lang.security.detect-insecure-websocket.detect-insecure-websocket` in `platform/security/tools.yaml:54`: alerts/1958.md
- [high] #1961 `CVE-2026-140230` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1961.md
- [high] #1962 `CVE-2026-140231` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1962.md
- [high] #1963 `CVE-2026-140230` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1963.md
- [high] #1964 `CVE-2026-140231` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1964.md
- [high] #1968 `GHSA-m6qr-m48x-3xhh` in `ventures/local-site-studio/package-lock.json:1`: alerts/1968.md
- [high] #1969 `CVE-2026-140044` in `ventures/uk-crypto-cgt-calculator/Dockerfile:1`: alerts/1969.md
- [high] #1970 `CVE-2026-140044` in `ventures/uk-crypto-cgt-calculator/Dockerfile:1`: alerts/1970.md
- [high] #1971 `CVE-2026-107494` in `ventures/uk-crypto-cgt-calculator/Dockerfile:1`: alerts/1971.md
- [high] #1972 `CVE-2026-107494` in `ventures/uk-crypto-cgt-calculator/Dockerfile:1`: alerts/1972.md
- [high] #1973 `CVE-2026-140044` in `ventures/uk-crypto-cgt-calculator/Dockerfile:1`: alerts/1973.md
- [high] #1979 `CVE-2026-102276` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1979.md
- [high] #1980 `CVE-2026-102278` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1980.md
- [high] #1981 `CVE-2026-13149` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1981.md
- [high] #1982 `CVE-2026-14257` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1982.md
- [high] #1983 `CVE-2026-69152` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1983.md
- [high] #1985 `CVE-2026-69192` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1985.md
- [high] #1986 `CVE-2026-9496` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1986.md
- [high] #1987 `CVE-2026-9496` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1987.md
- [high] #1988 `CVE-2026-33671` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1988.md
- [high] #1989 `CVE-2026-48815` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1989.md
- [high] #1990 `CVE-2026-140230` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1990.md
- [high] #1991 `CVE-2026-140231` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1991.md
- [high] #1992 `CVE-2026-140234` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1992.md
- [high] #1993 `CVE-2026-140235` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1993.md
- [high] #1994 `CVE-2026-140236` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1994.md
- [high] #1995 `CVE-2026-140238` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1995.md
- [high] #1996 `CVE-2026-140239` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1996.md
- [high] #1997 `CVE-2026-140240` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1997.md
- [high] #1998 `CVE-2026-140241` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1998.md
- [high] #1999 `CVE-2026-140242` in `ventures/mrr-pulse/Dockerfile:1`: alerts/1999.md
- [high] #2000 `CVE-2026-140244` in `ventures/mrr-pulse/Dockerfile:1`: alerts/2000.md
- [high] #2001 `CVE-2026-140245` in `ventures/mrr-pulse/Dockerfile:1`: alerts/2001.md
- [high] #2002 `CVE-2026-140246` in `ventures/mrr-pulse/Dockerfile:1`: alerts/2002.md
- [high] #2003 `CVE-2026-140247` in `ventures/mrr-pulse/Dockerfile:1`: alerts/2003.md
- [high] #2004 `CVE-2026-140248` in `ventures/mrr-pulse/Dockerfile:1`: alerts/2004.md
- [high] #2005 `CVE-2026-140249` in `ventures/mrr-pulse/Dockerfile:1`: alerts/2005.md
- [high] #2006 `CVE-2026-140250` in `ventures/mrr-pulse/Dockerfile:1`: alerts/2006.md
- [high] #2007 `CVE-2026-140251` in `ventures/mrr-pulse/Dockerfile:1`: alerts/2007.md
- [high] #2008 `CVE-2026-140252` in `ventures/mrr-pulse/Dockerfile:1`: alerts/2008.md
- [high] #2009 `CVE-2026-107494` in `ventures/retail-pilot-intel/docker-compose.yml:1`: alerts/2009.md
- [high] #2010 `CVE-2026-124709` in `ventures/retail-pilot-intel/docker-compose.yml:1`: alerts/2010.md
- [high] #2012 `CVE-2026-137198` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/2012.md
- [high] #2013 `CVE-2026-137198` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/2013.md
- [high] #2014 `CVE-2026-107494` in `ventures/ig-media-pipeline/deploy/Dockerfile:1`: alerts/2014.md
- [high] #2015 `CVE-2026-107494` in `ventures/ig-media-pipeline/deploy/Dockerfile:1`: alerts/2015.md
- [high] #2016 `CVE-2026-107494` in `ventures/ig-media-pipeline/deploy/Dockerfile:1`: alerts/2016.md
- [high] #2026 `GHSA-w3gc-668g-rf8f` in `ventures/local-site-studio/package-lock.json:1`: alerts/2026.md
- [high] #2027 `CVE-2026-137198` in `ventures/mrr-pulse/Dockerfile:1`: alerts/2027.md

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
