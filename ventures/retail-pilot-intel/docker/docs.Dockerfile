# Pilot docs server (docker-compose.yml `docs`). nginx alpine-slim (no
# libxml2), pinned by digest: the same base the static ventures use.
# Upstream had not rebuilt the tag on 2026-12-06, so the pinned base still
# carries busybox 1.37.0-r31 and libssl3 3.5.9-r1 (code-scanning alerts
# #2038-#2042). Pulling the image as is shipped them; upgrading from a fresh
# index installs Alpine's fixed releases before anything runs, as every static
# venture's Dockerfile does. The site and nginx config are mounted read-only
# by the compose file, so the image holds no pilot data.
FROM nginx:1.30-alpine-slim@sha256:e9eaa7298465eab06d618c51556fdcf3fb5061f9ff40bd28ee898fbd7ee7f900
RUN apk upgrade --no-cache
EXPOSE 80
HEALTHCHECK CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
