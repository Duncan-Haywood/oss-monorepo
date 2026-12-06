# Image the agent runner executes each headless CLI invocation inside,
# when use_docker_sandbox: true. Gives real OS-level isolation uniformly
# across all four tools — including the two (Antigravity, opencode) whose
# own sandbox flags are less battle-tested than Claude Code's/Codex's.
#
# UNTESTED: built from the same install commands used on the host
# (roles/agent_clis, roles/agent_runner), but never actually built or run
# — there's no box to build it on yet. Treat this as a starting point to
# debug against, not a working artifact.
#
# Runs as an unprivileged `agent` user, not root. AGENT_UID/AGENT_GID are
# set by roles/docker/tasks/main.yml to agent_user's ids on the host, and
# agent_runner.py also passes `--user <uid>:<gid>` to `docker run`, so
# anything the tool writes into the bind-mounted workspace is owned by
# agent_user on the host with no root chown afterwards.
#
# `apt-get upgrade` pulls the Debian security fixes released since the
# base image was tagged, and npm (with its bundled dependencies) is
# deleted once the CLIs are installed, so neither the stale Debian
# packages nor npm's own vulnerable deps are in the image that runs.
# Rebuild (make provision, which passes --pull) to pick up new fixes.
#
# The -slim variant, not the full node:22-bookworm: the full one is built on
# buildpack-deps, which carries hundreds of -dev and media libraries
# (libtiff, libheif, librsvg, the kernel headers, ...) that nothing here
# uses, and each new CVE in one of them was another security alert
# (#1890-#1892, #2019-#2024). The few everyday tools the agents may reach
# for that slim lacks are installed explicitly below.

FROM node:22-bookworm-slim

ARG AGENT_UID=1000
ARG AGENT_GID=1000

RUN apt-get update \
    && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends \
      git curl ca-certificates gnupg python3 \
      openssh-client procps less unzip make \
    && rm -rf /var/lib/apt/lists/*

# The base image's `node` user usually holds uid 1000, the same uid the
# host's first user tends to have; drop it so `agent` can take that uid.
RUN (userdel -r node 2>/dev/null || true) \
    && groupadd -o -g "${AGENT_GID}" agent \
    && useradd -o -m -u "${AGENT_UID}" -g agent -s /bin/bash agent

# gh CLI — same repo/key as roles/agent_runner/tasks/main.yml, duplicated
# here deliberately: this is a separate build environment (container image
# vs. host), not the same install run twice.
RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      -o /usr/share/keyrings/githubcli-archive-keyring.gpg \
    && echo "deb [signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list \
    && apt-get update && apt-get install -y --no-install-recommends gh \
    && rm -rf /var/lib/apt/lists/*

RUN npm install -g \
      @anthropic-ai/claude-code@latest \
      @openai/codex@latest \
      opencode-ai@latest

# npm is only needed to install the CLIs above. Remove it (and corepack)
# so its bundled dependencies are not in the image the agents run in, and
# turn off the CLIs' self-updaters: the image is rebuilt to update them.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
ENV DISABLE_AUTOUPDATER=1

# roles/docker/tasks/main.yml syncs the same runner scripts the host uses
# (roles/agent_runner/files/runners/) into this build context's runners/
# subdir before building — one source of truth, not a duplicate baked
# straight into the image from a different path. Copied before the switch
# to USER agent, so the scripts stay root-owned and read-only to the agent.
COPY runners /runners
RUN chmod 0755 /runners/*.sh

USER agent
ENV HOME=/home/agent
ENV PATH="/home/agent/.npm-global/bin:/home/agent/.local/bin:/home/agent/bin:${PATH}"

# Antigravity CLI: not installed in this image. Its only install route is
# piping a remote install script into a shell, with nothing to pin or
# checksum, which this repo does not run in a build. In Docker mode antigravity.sh exits with
# "agy CLI not found"; use the host path (use_docker_sandbox: false) for it,
# or add a pinned, checksummed install here.

WORKDIR /workspace

ENTRYPOINT []
