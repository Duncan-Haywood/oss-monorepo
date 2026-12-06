# Minimal image for the proxy. No dependencies to install: the source is the app.
FROM node:22-alpine
# The node:22-alpine tag lags Alpine's security fixes (busybox 1.37.0-r31, CVE-2026-140044, fixed in
# -r32; alerts #1904-#1906): upgrade the installed packages so each build ships the patched ones.
RUN apk upgrade --no-cache
WORKDIR /app
COPY guard.mjs providers.mjs proxy.mjs simulate.mjs store-file.mjs cli.mjs LICENSE ./
USER node
WORKDIR /data
EXPOSE 8787
# Mount a directory with guard-policy.json at /data; state is written beside it.
CMD ["node", "/app/cli.mjs", "proxy", "/data/guard-policy.json", "--host", "0.0.0.0", "--port", "8787", "--state", "/data/guard-state.json"]
