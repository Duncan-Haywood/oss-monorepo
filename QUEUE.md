# Security queue

Open code-scanning alerts, most severe then oldest first. Generated hourly by
`.github/workflows/priv-security-alert-queue.yml` from `platform/ci/security_alerts.py`;
do not edit by hand. Take the first one whose claim branch
(`security-fix/code-scanning-<n>`) does not exist; its file says how.

Triaged already: alerts in `platform/security/codeql-triage.json` are listed apart, at the end; `docs/reports/*security-queue*.md` on main has earlier runs' notes. A false positive you find goes in the JSON file with its reason (only the owner can dismiss alerts).

Scanned commit: `6aa46378fa14` (the commit most open alerts were last seen on). Fixes merged after it are still listed until CodeQL finishes on a newer main: `git diff --stat 6aa46378fa14 origin/main -- <path>` before fixing (each alert file says how).

- [critical] #1838 `GHSA-ghv9-86vm-4v8m` in `ventures/local-site-studio/package-lock.json:1`: alerts/1838.md
- [high] #1758 `CVE-2026-48815` in `ventures/trial-converter/Dockerfile:1`: alerts/1758.md
- [high] #1869 `GHSA-37g9-w4hg-h9qr` in `ventures/local-site-studio/package-lock.json:1`: alerts/1869.md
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
- [high] #1895 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1895.md
- [high] #1896 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1896.md
- [high] #1897 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1897.md
- [high] #1898 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1898.md
- [high] #1899 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1899.md
- [high] #1900 `CVE-2026-140044` in `platform/counter/deploy/Dockerfile.caddy:1`: alerts/1900.md
- [high] #1901 `CVE-2026-140044` in `ventures/ca-crypto-acb-calculator/Dockerfile:1`: alerts/1901.md
- [high] #1902 `CVE-2026-140044` in `ventures/ca-crypto-acb-calculator/Dockerfile:1`: alerts/1902.md
- [high] #1903 `CVE-2026-140044` in `ventures/ca-crypto-acb-calculator/Dockerfile:1`: alerts/1903.md
- [high] #1904 `CVE-2026-140044` in `ventures/trial-converter/Dockerfile:1`: alerts/1904.md
- [high] #1905 `CVE-2026-140044` in `ventures/trial-converter/Dockerfile:1`: alerts/1905.md
- [high] #1906 `CVE-2026-140044` in `ventures/trial-converter/Dockerfile:1`: alerts/1906.md
- [high] #1907 `CVE-2026-140234` in `ventures/trial-converter/Dockerfile:1`: alerts/1907.md
- [high] #1908 `CVE-2026-140235` in `ventures/trial-converter/Dockerfile:1`: alerts/1908.md
- [high] #1909 `CVE-2026-140236` in `ventures/trial-converter/Dockerfile:1`: alerts/1909.md
- [high] #1910 `CVE-2026-140238` in `ventures/trial-converter/Dockerfile:1`: alerts/1910.md
- [high] #1911 `CVE-2026-140239` in `ventures/trial-converter/Dockerfile:1`: alerts/1911.md
- [high] #1912 `CVE-2026-140240` in `ventures/trial-converter/Dockerfile:1`: alerts/1912.md
- [high] #1913 `CVE-2026-140241` in `ventures/trial-converter/Dockerfile:1`: alerts/1913.md
- [high] #1914 `CVE-2026-140242` in `ventures/trial-converter/Dockerfile:1`: alerts/1914.md
- [high] #1915 `CVE-2026-140244` in `ventures/trial-converter/Dockerfile:1`: alerts/1915.md
- [high] #1916 `CVE-2026-140245` in `ventures/trial-converter/Dockerfile:1`: alerts/1916.md
- [high] #1917 `CVE-2026-140246` in `ventures/trial-converter/Dockerfile:1`: alerts/1917.md
- [high] #1918 `CVE-2026-140247` in `ventures/trial-converter/Dockerfile:1`: alerts/1918.md
- [high] #1919 `CVE-2026-140248` in `ventures/trial-converter/Dockerfile:1`: alerts/1919.md
- [high] #1920 `CVE-2026-140249` in `ventures/trial-converter/Dockerfile:1`: alerts/1920.md
- [high] #1921 `CVE-2026-140250` in `ventures/trial-converter/Dockerfile:1`: alerts/1921.md
- [high] #1922 `CVE-2026-140251` in `ventures/trial-converter/Dockerfile:1`: alerts/1922.md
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
- [high] #1959 `CVE-2026-140230` in `ventures/trial-converter/Dockerfile:1`: alerts/1959.md
- [high] #1960 `CVE-2026-140231` in `ventures/trial-converter/Dockerfile:1`: alerts/1960.md
- [high] #1961 `CVE-2026-140230` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1961.md
- [high] #1962 `CVE-2026-140231` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/1962.md
- [high] #1963 `CVE-2026-140230` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1963.md
- [high] #1964 `CVE-2026-140231` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/1964.md
- [high] #1968 `GHSA-m6qr-m48x-3xhh` in `ventures/local-site-studio/package-lock.json:1`: alerts/1968.md
- [high] #2009 `CVE-2026-107494` in `ventures/retail-pilot-intel/docker-compose.yml:1`: alerts/2009.md
- [high] #2010 `CVE-2026-124709` in `ventures/retail-pilot-intel/docker-compose.yml:1`: alerts/2010.md
- [high] #2011 `CVE-2026-137198` in `ventures/trial-converter/Dockerfile:1`: alerts/2011.md
- [high] #2012 `CVE-2026-137198` in `ventures/photo-nutrition-agent/self-host/Dockerfile:1`: alerts/2012.md
- [high] #2013 `CVE-2026-137198` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/2013.md
- [high] #2014 `CVE-2026-107494` in `ventures/ig-media-pipeline/deploy/Dockerfile:1`: alerts/2014.md
- [high] #2015 `CVE-2026-107494` in `ventures/ig-media-pipeline/deploy/Dockerfile:1`: alerts/2015.md
- [high] #2016 `CVE-2026-107494` in `ventures/ig-media-pipeline/deploy/Dockerfile:1`: alerts/2016.md
- [high] #2019 `CVE-2026-12912` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/2019.md
- [high] #2020 `CVE-2026-52490` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/2020.md
- [high] #2021 `CVE-2026-12912` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/2021.md
- [high] #2022 `CVE-2026-52490` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/2022.md
- [high] #2023 `CVE-2026-12912` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/2023.md
- [high] #2024 `CVE-2026-52490` in `ventures/ubuntu-agent-server/docker/agent-runner/Dockerfile:1`: alerts/2024.md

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
