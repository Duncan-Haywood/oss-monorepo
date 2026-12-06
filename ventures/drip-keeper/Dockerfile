FROM node:22-alpine
# The node:22-alpine tag lags Alpine's security fixes (busybox 1.37.0-r31, CVE-2026-140044, fixed in
# -r32; alerts #1904-#1906): upgrade the installed packages so each build ships the patched ones.
RUN apk upgrade --no-cache
WORKDIR /app
COPY engine.mjs server.mjs ./
COPY examples ./examples
RUN mkdir -p /data && chown node /data
USER node
ENV PORT=8080 STATE=/data/state.json SEQUENCES_FILE=/app/examples/sequences.json TRUST_PROXY=true
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server.mjs"]
