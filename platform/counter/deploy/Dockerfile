# Zero-dependency image for the first-party counter (nothing to fetch at build time).
FROM node:22-alpine
# The node:22-alpine tag lags Alpine's security fixes (busybox 1.37.0-r31, CVE-2026-140044, fixed in
# -r32; alerts #1904-#1906): upgrade the installed packages so each build ships the patched ones.
RUN apk upgrade --no-cache
WORKDIR /app
COPY counter.mjs core.mjs ./
ENV PORT=8787 COUNTER_STORE=/data/counts.json
VOLUME /data
USER node
EXPOSE 8787
CMD ["node", "counter.mjs"]
