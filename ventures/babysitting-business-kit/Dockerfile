FROM node:22-alpine
# The node:22-alpine tag lags Alpine's security fixes (busybox 1.37.0-r31, CVE-2026-140044, fixed in
# -r32; alerts #1904-#1906): upgrade the installed packages so each build ships the patched ones.
RUN apk upgrade --no-cache
WORKDIR /app
COPY engine.mjs server.mjs usage.mjs taxes.mjs index.html slots.mjs intake.mjs meet-and-greet.html references.mjs site.mjs print.mjs qr.mjs automations.mjs automations-server.mjs automations-ui.mjs content.mjs content-ui.mjs byok.mjs agreements.mjs agreements-ui.mjs backup.mjs admin.html tabs.mjs sw.js manifest.webmanifest icon.svg icon-192.png icon-512.png icon-maskable-512.png apple-touch-icon.png babysitting-taxes.html how-to-start-a-babysitting-business.html how-much-to-charge-for-babysitting.html babysitting-references.html self-host.html network.mjs network-server.mjs network-ui.mjs safety.mjs safety-server.mjs safety-ui.mjs credentials.mjs credentials-ui.mjs babysitting-business-setup.html insights.mjs insights-ui.mjs sitreport.mjs sitreport-ui.mjs invoices.mjs invoices-server.mjs invoices-ui.mjs packages.mjs packages-ui.mjs waitlist.mjs waitlist-server.mjs waitlist-ui.mjs activities.mjs activities-ui.mjs ./
RUN mkdir /data && chown node /data
USER node
ENV PORT=8080 STATE=/data/desk.json
VOLUME /data
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server.mjs"]
