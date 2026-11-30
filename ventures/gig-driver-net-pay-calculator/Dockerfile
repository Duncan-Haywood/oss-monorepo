FROM nginx:1.30-alpine@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3
# Static site: every page, the modules they import and the guides. Tests stay out of the image.
COPY index.html offer.html tax.html calc.mjs offer.mjs tax.mjs share.mjs usage.mjs log.mjs robots.txt sitemap.xml LICENSE vs-*.html how-much-*.html /usr/share/nginx/html/
RUN printf 'types { text/javascript mjs; }\n' > /etc/nginx/conf.d/mjs.conf
EXPOSE 80
HEALTHCHECK CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
