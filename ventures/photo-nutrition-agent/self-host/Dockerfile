# Base: node:22-alpine, pinned by digest so a rebuild is reproducible and the image
# scan reads exactly what is built. node:22-slim (Debian 12) shipped libpam
# (CVE-2025-6020), zlib1g (CVE-2026-85091) and libzstd1 (CVE-2026-124851) without
# their fixes (code-scanning alerts #1808-#1823); the Alpine base has no fixable
# high in its OS packages. To move the pin: pull node:22-alpine and replace the digest.
FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a
# Alpine publishes security fixes faster than the node image is rebuilt: on 2026-12-01
# every node:22-alpine tag still shipped libssl3/libcrypto3 3.5.9-r0 while Alpine 3.24
# had the fix (3.5.9-r2, code-scanning alerts #1861-#1862). Upgrading the OS packages
# at build time installs whatever Alpine has fixed since the pinned base was built.
# The version floor makes the build fail, rather than ship, if the mirror ever lacks
# the OpenSSL fix (3.5.10-r0, the QUIC frame-queueing DoS: alerts #1887-#1888).
RUN apk upgrade --no-cache && apk add --no-cache 'libcrypto3>=3.5.10-r0' 'libssl3>=3.5.10-r0'
# The server runs on node alone (every import is a node: built-in or a local module):
# drop the package managers the base ships and the dependencies bundled with them
# (brace-expansion, ip-address, pacote, picomatch, sigstore, tar: the rest of the alerts).
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
WORKDIR /app
COPY *.mjs package.json ./
ENV NODE_ENV=production DATABASE_PATH=/app/data/nutrition.sqlite PORT=8787
RUN mkdir -p /app/data && chown node:node /app/data
USER node
VOLUME ["/app/data"]
EXPOSE 8787
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:8787/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "server.mjs"]
