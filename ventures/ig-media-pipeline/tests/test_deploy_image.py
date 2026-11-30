"""The worker image's base: pinned, current, and upgraded at build.

Code-scanning alerts #1798-#1803 (2026-11-30) found python:3.12-slim-bookworm
shipping libpam, zlib1g and libzstd1 without their Debian security fixes. The
image scan reads only the FROM ref, so the base must be one whose packages are
fixed, pinned by digest so the scan reads exactly what is built, and the build
must `apt-get upgrade` so fixes released after the pin still reach the image.
"""

import re
from pathlib import Path

DOCKERFILE = Path(__file__).resolve().parents[1] / "deploy" / "Dockerfile"


def _text() -> str:
    return DOCKERFILE.read_text(encoding="utf-8")


def _from_refs() -> list[str]:
    return re.findall(r"^\s*FROM\s+(?:--platform=\S+\s+)?(\S+)", _text(), re.I | re.M)


def test_base_is_pinned_by_digest():
    refs = _from_refs()
    assert refs, "no FROM line"
    for ref in refs:
        assert re.search(r"@sha256:[0-9a-f]{64}$", ref), f"{ref} is not pinned by digest"


def test_base_is_not_bookworm():
    # bookworm's python:3.12-slim carried the unfixed libpam/zlib/libzstd packages
    for ref in _from_refs():
        assert "bookworm" not in ref, ref


def test_build_installs_debian_security_fixes():
    run = re.search(r"^RUN apt-get update(.*?)(?=^\S)", _text(), re.M | re.S)
    assert run, "no apt-get RUN step"
    step = run.group(1)
    assert "apt-get upgrade -y" in step
    assert step.index("apt-get upgrade") < step.index("apt-get install")
    assert "rm -rf /var/lib/apt/lists/*" in step
