FROM node:22-alpine
# The node:22-alpine tag lags Alpine's security fixes (busybox 1.37.0-r31, CVE-2026-140044, fixed in
# -r32; alerts #1904-#1906): upgrade the installed packages so each build ships the patched ones.
RUN apk upgrade --no-cache
WORKDIR /app
COPY calc.mjs bnp.mjs hub.mjs timeclock.mjs clockguard.mjs payrules.mjs leave.mjs notice.mjs payroll-export.mjs server.mjs ./
RUN mkdir /data && chown node /data
USER node
ENV PORT=8080 STATE=/data/state.json
VOLUME /data
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server.mjs"]
