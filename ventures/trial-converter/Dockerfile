FROM node:22-alpine
# The server runs on node alone: drop the package managers the base image ships, and the
# dependencies bundled with them (sigstore, brace-expansion, picomatch: trivy alerts #1749-#1758).
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
WORKDIR /app
COPY trial.mjs templates.mjs engine.mjs stripe.mjs admin.mjs server.mjs ./
# The server imports only Node built-ins, so the package managers the base
# image bundles are never used. Remove them: npm's own dependencies
# (brace-expansion, ip-address, pacote, picomatch) carry the CVEs Trivy
# reports against node:22-alpine (alerts #1749-#1757).
RUN mkdir -p /data && chown node /data \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
USER node
ENV PORT=8080 STATE=/tmp/state.json
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server.mjs"]
