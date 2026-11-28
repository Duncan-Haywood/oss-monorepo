import json, os, subprocess, sys, tempfile, unittest
from pathlib import Path

HOOK = Path(__file__).with_name("block_npx_impostor.py")


def run(cmd, cwd):
    return subprocess.run([sys.executable, str(HOOK)],
                          input=json.dumps({"tool_input": {"command": cmd}, "cwd": str(cwd)}),
                          capture_output=True, text=True)


class T(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.bare = root / "bare"
        self.app = root / "app"
        (self.bare / "src").mkdir(parents=True)
        (self.app / "node_modules" / ".bin").mkdir(parents=True)
        (self.app / "src").mkdir()
        for name in ("biome", "tsc"):
            (self.app / "node_modules" / ".bin" / name).write_text("")
        self.root = root

    def tearDown(self):
        self.tmp.cleanup()

    def test_blocks_without_local_binary(self):
        for c in ["npx biome ci .", "npx -y biome check", "npx --yes biome", "npx tsc --noEmit",
                  "ls && npx biome ci .", "cd ../bare && npx biome ci .", "npm exec biome ci",
                  "(cd src; npx tsc)"]:
            r = run(c, self.bare)
            self.assertEqual(r.returncode, 2, c)
            self.assertIn("unrelated package", r.stderr)

    def test_dlx_always_fetches(self):
        self.assertEqual(run("pnpm dlx biome ci .", self.app).returncode, 2)

    def test_after_heredoc_still_blocks(self):
        self.assertEqual(run("cat > f <<'EOF'\nx\nEOF\nnpx biome ci .", self.bare).returncode, 2)
        self.assertEqual(run('cd "../app" && npx biome ci .', self.bare).returncode, 0)

    def test_cd_into_app_with_binary(self):
        self.assertEqual(run(f"cd {self.app} && npx biome ci .", self.bare).returncode, 0)
        self.assertEqual(run("cd ../app/src && npx tsc --noEmit", self.bare).returncode, 0)
        # The last cd before the npx decides.
        self.assertEqual(run(f"cd {self.app} && cd {self.bare} && npx biome ci", self.root).returncode, 2)

    def test_allows(self):
        for c in ["npx biome ci .", "npx tsc --noEmit"]:
            self.assertEqual(run(c, self.app / "src").returncode, 0, c)
        for c in ["npx @biomejs/biome ci .", "npx -y -p @biomejs/biome@2.6.8 biome ci .",
                  "npx -p typescript tsc --noEmit", "pnpm exec biome ci .", "npx biomejs",
                  "echo 'never run npx biome'", 'git commit -m "hook blocks npx biome"',
                  "npx vitest run", "./node_modules/.bin/biome ci .",
                  "python3 - <<'X'\nd = 'ran (npx biome -> 0.3.3)'\n(npx biome\nX\necho ok",
                  "cat > f.json <<EOF\n; npx tsc\nEOF", 'echo "a; npx biome ci"']:
            self.assertEqual(run(c, self.bare).returncode, 0, c)

    def test_bad_input_passes(self):
        r = subprocess.run([sys.executable, str(HOOK)], input="not json", capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)


if __name__ == "__main__":
    unittest.main()
