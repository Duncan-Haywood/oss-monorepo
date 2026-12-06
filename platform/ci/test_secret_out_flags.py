"""A script that writes a secret to a file named by a flag must not take the next flag as the name.

Red-team run of 2026-12-04: `paddle-webhook.ts --secret-out --apply` read "--apply" as the file
name and wrote the Paddle signing secret to ./--apply, in whatever directory the deploy ran from
(often the repository root, where `git add -A` picks it up). The billing scripts now return "" for
a flag whose next word is another flag, and stop with the usage line.

This test finds every tracked script under ventures/ and platform/ that both writes a file with
mode 0600 (how the repository marks a secret file) and reads a flag's value as
`process.argv[i + 1]`, and requires it to reject a value starting with "--". Runs with no agent
in the loop: unwired_checks.py picks up platform/ci/test_*.py.

    python3 -m unittest platform/ci/test_secret_out_flags.py
"""

from __future__ import annotations

import re
import subprocess
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SECRET_WRITE = re.compile(r"mode:\s*0o600")
FLAG_VALUE = re.compile(r"process\.argv\[\s*i\s*\+\s*1\s*\]")
GUARD = re.compile(r"""\.startsWith\(\s*["']--["']\s*\)""")


def offenders(paths: list[Path]) -> list[str]:
    bad = []
    for p in paths:
        try:
            text = p.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        if SECRET_WRITE.search(text) and FLAG_VALUE.search(text) and not GUARD.search(text):
            bad.append(str(p.relative_to(REPO)) if p.is_relative_to(REPO) else str(p))
    return bad


def tracked_scripts() -> list[Path]:
    out = subprocess.run(
        ["git", "ls-files", "-z", "--", "ventures", "platform"],
        cwd=REPO,
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    exts = (".ts", ".mts", ".mjs", ".js", ".cjs")
    return [
        REPO / f
        for f in out.split("\0")
        if f.endswith(exts) and "/node_modules/" not in f and not f.endswith(".d.ts")
    ]


class SecretOutFlags(unittest.TestCase):
    def test_tree_has_no_unguarded_secret_out_flag(self):
        files = tracked_scripts()
        self.assertGreater(len(files), 100, "git ls-files found the scripts")
        self.assertEqual(offenders(files), [], "reject a flag value that starts with --")

    def test_detects_the_2026_12_04_shape(self):
        import tempfile

        with tempfile.TemporaryDirectory() as d:
            before = Path(d, "before.ts")
            before.write_text(
                "function arg(n){const i=process.argv.indexOf(n);"
                "return i > 0 ? process.argv[i + 1] : undefined;}\n"
                'writeFileSync(out, s, { mode: 0o600 });\n'
            )
            after = Path(d, "after.ts")
            after.write_text(
                "function arg(n){const i=process.argv.indexOf(n);if(i<=0)return undefined;"
                'const v = process.argv[i + 1];return v===undefined||v.startsWith("--")?"":v;}\n'
                'writeFileSync(out, s, { mode: 0o600 });\n'
            )
            plain = Path(d, "plain.ts")  # not a secret file: out of scope
            plain.write_text("const v = process.argv[i + 1];\nwriteFileSync(v, s);\n")
            self.assertEqual(offenders([before, after, plain]), [str(before)])


if __name__ == "__main__":
    unittest.main()
