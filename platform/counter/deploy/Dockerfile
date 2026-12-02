# Zero-dependency image for the first-party counter (nothing to fetch at build time).
FROM node:22-alpine
# Alpine publishes security fixes before Docker Hub rebuilds this base (busybox 1.37.0-r32,
# CVE-2026-140044, code-scanning alerts #1895 and #1923): upgrade the OS packages at build time.
RUN apk upgrade --no-cache
WORKDIR /app
COPY counter.mjs core.mjs ./
ENV PORT=8787 COUNTER_STORE=/data/counts.json
VOLUME /data
USER node
EXPOSE 8787
CMD ["node", "counter.mjs"]
