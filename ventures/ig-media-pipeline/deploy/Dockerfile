# igmp cloud worker: scores, edits and makes reels from a bucket, continuously (`igmp worker`).
# Build from the package folder:  docker build -f deploy/Dockerfile -t igmp-worker .
# Run: see deploy/README.md. No secrets are baked in; they come from the environment at run time.
#
# Base: Debian 13 (trixie), pinned by digest so a rebuild is reproducible and the
# image scan reads exactly what is built. Bookworm's python:3.12-slim still ships
# libpam (CVE-2025-6020), zlib1g (CVE-2026-85091) and libzstd1 (CVE-2026-124851)
# without their fixes. `apt-get upgrade` then installs the Debian security fixes
# released since this digest (libzstd1 1.5.7+dfsg-1+deb13u1 at the time of pinning), so the
# image that runs is current even when the pin is not. To move the pin: rebuild
# with --pull and replace the digest with the one the new tag points to.
FROM python:3.12-slim-trixie@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016

# ffmpeg: renders and probes; exiftool: metadata; rawtherapee-cli: RAW edits (no GUI is started)
RUN apt-get update \
 && apt-get upgrade -y \
 && apt-get install -y --no-install-recommends ffmpeg libimage-exiftool-perl rawtherapee \
 && rm -rf /var/lib/apt/lists/*

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    IGMP_CONFIG=/config/config.toml \
    HOME=/data

WORKDIR /app
COPY pyproject.toml README.md LICENSE ./
COPY src ./src
COPY style ./style
# editable, so the style guide is found next to the source (config.style_guide_text)
RUN pip install -e '.[cloud]'

RUN useradd --create-home --home-dir /home/igmp --uid 10001 igmp \
 && mkdir -p /data /config \
 && chown igmp:igmp /data
USER igmp
VOLUME ["/data"]

ENTRYPOINT ["igmp", "worker"]
