FROM nginx:1.30-alpine-slim@sha256:e9eaa7298465eab06d618c51556fdcf3fb5061f9ff40bd28ee898fbd7ee7f900
# Take Alpine's security fixes released since the base was built (trivy alerts #1857/#1858:
# libssl3/libcrypto3 3.5.9-r1 in the pinned base, fixed in -r2).
RUN apk upgrade --no-cache
# Static site: the page, its modules and the guides. Tests stay out of the image.
COPY index.html calc.mjs export.mjs handoff.mjs sourcing.mjs share.mjs usage.mjs robots.txt sitemap.xml manifest.webmanifest sw.js *-*.html /usr/share/nginx/html/
COPY icons /usr/share/nginx/html/icons
RUN printf 'types { text/javascript mjs; }\n' > /etc/nginx/conf.d/mjs.conf
EXPOSE 80
HEALTHCHECK CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
