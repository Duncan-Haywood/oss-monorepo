FROM nginx:1.30-alpine@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3
# Static site: the page, its modules and the guides. Tests stay out of the image.
COPY index.html calc.mjs export.mjs handoff.mjs sourcing.mjs share.mjs usage.mjs robots.txt sitemap.xml manifest.webmanifest sw.js *-*.html /usr/share/nginx/html/
COPY icons /usr/share/nginx/html/icons
RUN printf 'types { text/javascript mjs; }\n' > /etc/nginx/conf.d/mjs.conf
EXPOSE 80
HEALTHCHECK CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
