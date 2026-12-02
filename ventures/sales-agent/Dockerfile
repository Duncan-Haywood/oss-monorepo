# Build from this directory: docker build -t sales-agent .
# (dockerfile.test.mjs fails if a module the server imports is not copied below)
FROM node:22-alpine
# The node:22-alpine tag lags Alpine's security fixes (busybox 1.37.0-r31, CVE-2026-140044, fixed in
# -r32; alerts #1904-#1906): upgrade the installed packages so each build ships the patched ones.
RUN apk upgrade --no-cache
WORKDIR /app
COPY engine.mjs ai.mjs byok.mjs learn.mjs model.mjs research.mjs prep.mjs followup.mjs suppression.mjs slots.mjs invite.mjs voice.mjs mime.mjs mailfile.mjs daily.mjs holidays.mjs ./
COPY self-host/agent.mjs self-host/imap.mjs self-host/smtp.mjs self-host/oauth.mjs self-host/crm.mjs ./self-host/
RUN mkdir -p /data && chown node /data
USER node
ENV PORT=8787 HOST=0.0.0.0 DATA_DIR=/data
EXPOSE 8787
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8787/healthz || exit 1
CMD ["node", "self-host/agent.mjs"]
