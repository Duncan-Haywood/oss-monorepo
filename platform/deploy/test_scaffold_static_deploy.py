"""The nginx base image every static venture builds from.

Code-scanning alert #1666 (CVE-2026-111497, brotli-libs in nginx:1.27-alpine)
and about 70 more trivy-image findings came from 28 Dockerfiles on an old,
unpinned tag that the scaffold kept writing. These tests keep the scaffold and
the Dockerfiles on one digest-pinned image, so a bump is one search-and-replace
and an old tag cannot creep back in through a new scaffold.
"""
import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import scaffold_static_deploy as scaffold  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
NGINX_FROM = re.compile(r"^FROM\s+(nginx:\S+)", re.M)


def scaffold_base() -> str:
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        app = root / "demo-app"
        app.mkdir()
        (app / "index.html").write_text("<script type=module src=./calc.mjs></script>")
        (root / "reverb-fee-calculator").mkdir()
        (root / "reverb-fee-calculator" / "deploy.test.mjs").write_text("")
        old = scaffold.ROOT
        scaffold.ROOT = root
        try:
            scaffold.scaffold("demo-app")
        finally:
            scaffold.ROOT = old
        return NGINX_FROM.search((app / "Dockerfile").read_text())[1]


class NginxBase(unittest.TestCase):
    def test_scaffold_pins_by_digest(self):
        base = scaffold_base()
        self.assertRegex(base, r"^nginx:[\w.-]+@sha256:[0-9a-f]{64}$")
        self.assertNotIn("1.27-alpine", base)

    def test_ventures_use_the_scaffold_base(self):
        base = scaffold_base()
        stale = []
        for df in sorted((REPO / "ventures").glob("*/Dockerfile")):
            for ref in NGINX_FROM.findall(df.read_text()):
                if re.match(r"nginx:\d", ref) and ref != base:
                    stale.append(f"{df.relative_to(REPO)}: {ref}")
        self.assertEqual(stale, [], f"nginx Dockerfiles off the scaffold's base {base}")


if __name__ == "__main__":
    unittest.main()
