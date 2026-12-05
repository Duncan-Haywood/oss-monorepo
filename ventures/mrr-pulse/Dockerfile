FROM node:22-alpine
# The base image can lag Alpine's security fixes (busybox 1.37.0-r31, libcrypto3 3.5.9-r0:
# trivy alerts #1974-#1975, #1976-#1977): upgrade the installed packages at build time so
# each rebuild picks up patched system libraries without waiting for a new node tag.
RUN apk upgrade --no-cache
# The server runs on node alone: drop the package managers the base image ships, and the
# dependencies bundled with them (cross-spawn, brace-expansion, ip-address, pacote, picomatch,
# sigstore, tar: trivy alerts #1978-#2008, #2027). server.mjs imports only Node built-ins and the
# modules copied below.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
WORKDIR /app
COPY metrics.mjs stripe.mjs chart.mjs page.mjs alerts.mjs server.mjs ./
RUN mkdir -p /data && chown node /data
USER node
ENV PORT=8080 STATE=/tmp/state.json
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server.mjs"]
