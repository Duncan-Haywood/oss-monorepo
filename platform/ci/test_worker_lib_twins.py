"""Security-sensitive worker helpers copied between the hosted apps must stay identical.

payapps and jobshop-quote each carry their own copy of `src/worker/lib/token-box.ts` (AES-GCM
for QuickBooks OAuth tokens at rest) and its tests.
On 2026-11-30 a red-team run found `openJson` accepted a sealed value with trailing segments
and fixed it in payapps; the jobshop-quote copy, byte-for-byte the same bar its HKDF salt,
would have kept the hole with nothing to say so (prompts/runs/2026-11-30-*.json).

This test finds every copy of each file in TWINS under `ventures/*/apps/*/src/worker/lib/`,
replaces the app's own directory name with a placeholder (the salt is "<app>/token-box"), and
fails when two copies disagree. A deliberate difference means taking the file off the list
here, in the same PR, with the reason.
"""
from __future__ import annotations

import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
# errors.ts, validate.ts and logger.ts are also copied, but cmmc and seller-books carry their own
# on purpose (different error codes), so only the crypto file and its tests are held to one body.
TWINS = ("token-box.ts", "token-box.test.ts")


def copies(name: str) -> dict[pathlib.Path, str]:
    out = {}
    for path in sorted(ROOT.glob(f"ventures/*/apps/*/src/worker/lib/{name}")):
        if "node_modules" in path.parts:
            continue
        app = path.parents[3].name
        out[path] = path.read_text(encoding="utf-8").replace(app, "<app>")
    return out


class WorkerLibTwins(unittest.TestCase):
    maxDiff = None

    def test_token_box_has_copies(self):
        # Guards the guard: if the glob stops matching, the comparison below passes on nothing.
        self.assertGreaterEqual(len(copies("token-box.ts")), 2)

    def test_twins_agree(self):
        for name in TWINS:
            found = copies(name)
            if len(found) < 2:
                continue
            first, *rest = found.items()
            for path, text in rest:
                with self.subTest(file=name, copy=str(path.relative_to(ROOT))):
                    self.assertEqual(
                        text,
                        first[1],
                        f"{path.relative_to(ROOT)} differs from {first[0].relative_to(ROOT)}: "
                        "port the fix to every copy (see this file's docstring)",
                    )


if __name__ == "__main__":
    unittest.main()
