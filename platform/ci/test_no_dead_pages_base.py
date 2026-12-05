"""P047: platform code must not build URLs on the retired /monorepo-projects/ Pages path."""
import pathlib
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
DEAD = "github.io/monorepo-projects"
# Deliberate mentions: the legacy constant that rewrites old content, and tests of it.
ALLOWED = {"platform/pages/build.mjs", "platform/ci/test_no_dead_pages_base.py",
           "platform/ci/test_research_live_links.py",  # asserts an old-base line is rewritten
           "platform/ci/test_check_llms_txt_links.py",  # fixture: an old-base llms.txt link is flagged
           "platform/pages/readme-live-link.test.mjs"}  # an old-base link still counts as present


def grep_candidates(args):
    """Repo-relative paths under ventures/ that `git grep -l <args>` matches, or None when git grep
    could not run (exit 2 and up: no PCRE, a bad pattern). Exit 1 is "no match". Until 2026-11-30 the
    two venture-wide tests below read all ~42,000 venture files in Python, 4.6 s of CPU on every PR
    that runs the unwired suites; git grep answers in about 0.3 s and the tests still check each hit
    with their own rule (docs/history/ci-perf-2026-11-30-unwired-cpu-hotspots.md)."""
    r = subprocess.run(["git", "grep", "-l", *args, "--", "ventures"], cwd=ROOT, capture_output=True,
                       text=True)
    if r.returncode > 1:
        return None
    return r.stdout.splitlines()


class NoDeadPagesBase(unittest.TestCase):
    def test_platform_does_not_name_the_dead_path(self):
        hits = []
        # Tracked files only: a local site build leaves gitignored output in platform/pages/dist that copies
        # allowed venture text (subpath-robots-check's worked example), which failed this test after any build.
        tracked = subprocess.run(["git", "ls-files", "platform"], cwd=ROOT, capture_output=True, text=True,
                                 check=True).stdout.splitlines()
        for p in (ROOT / rel for rel in tracked):
            if not p.is_file() or "node_modules" in p.parts or p.suffix in {".png", ".jpg", ".woff2", ".ico"}:
                continue
            rel = p.relative_to(ROOT).as_posix()
            if rel in ALLOWED:
                continue
            try:
                text = p.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            if DEAD in text.replace("github\\.io\\/monorepo-projects", DEAD):
                hits.append(rel)
        self.assertEqual(hits, [], "dead Pages base; use https://duncan-haywood.github.io/oss-monorepo/")

    def test_venture_front_doors_do_not_name_the_dead_path(self):
        """The README "Live tool" line and VENTURE.yaml `production:` are what readers and tools follow;
        the build rewrites old links in served pages, but GitHub's README view does not."""
        hits = []
        for v in sorted((ROOT / "ventures").iterdir()):
            for name, marker in (("README.md", "**Live tool:**"), ("VENTURE.yaml", "production:")):
                f = v / name
                if f.is_file() and any(marker in ln and DEAD in ln for ln in f.read_text(encoding="utf-8").splitlines()):
                    hits.append(f.relative_to(ROOT).as_posix())
        self.assertEqual(hits, [], "dead Pages base in a venture front door; use https://duncan-haywood.github.io/oss-monorepo/<slug>/")

    def test_venture_files_do_not_name_the_dead_path(self):
        """Red-team 2026-11-13: 167 venture files (sitemaps, robots.txt, probe User-Agents, SARIF informationUri, a
        pyproject Homepage, an email footer) still named the dead base. The Pages build rewrites served HTML, but the
        self-deploy bundles (platform/deploy/build.mjs), packages and CLI output carry the raw files, so a self-hoster's
        sitemap and every probe's contact link pointed at a 404. Use https://marisstella.app/<slug>/."""
        # subpath-robots-check's worked example is this very path: a project site whose robots.txt nobody reads.
        allowed = ("ventures/subpath-robots-check/",)
        hits = []
        # git grep finds the candidates (tracked and untracked files, as the rglob it replaced did); the
        # Python filter below then applies the same rules to each one.
        candidates = grep_candidates(["-F", "--untracked", DEAD])
        if candidates is None:
            candidates = [p.relative_to(ROOT).as_posix() for p in (ROOT / "ventures").rglob("*")]
        for rel in candidates:
            p = ROOT / rel
            if rel.startswith(allowed):
                continue
            if not p.is_file() or "node_modules" in p.parts or p.suffix in {".png", ".jpg", ".woff2", ".ico", ".pdf", ".stl", ".gz"}:
                continue
            try:
                text = p.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            if DEAD in text:
                hits.append(rel)
        self.assertEqual(hits, [], "dead Pages base in a venture file; use https://marisstella.app/<slug>/")

    def test_venture_files_do_not_link_a_retired_app_host(self):
        """Red-team 2026-11-27: an app's workers.dev address 404s once provisioning attaches its custom
        domain. A guide page or llms.txt that still links it sends a sign-up click nowhere. DEPLOY.md
        files are deploy history and keep the old address on purpose."""
        import sys
        sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
        from check_post_links import RETIRED_HOSTS
        # Candidates from git grep -P (the pattern is plain enough to mean the same in PCRE); the loop
        # below confirms each with RETIRED_HOSTS itself. Without PCRE, every tracked file is read.
        tracked = grep_candidates(["-P", RETIRED_HOSTS.pattern])
        if tracked is None:
            tracked = subprocess.run(["git", "ls-files", "ventures"], cwd=ROOT, capture_output=True, text=True,
                                     check=True).stdout.splitlines()
        hits = []
        for rel in tracked:
            p = ROOT / rel
            if p.name == "DEPLOY.md" or not p.is_file() or p.suffix in {".png", ".jpg", ".woff2", ".ico", ".pdf", ".stl", ".gz", ".xlsx"}:
                continue
            try:
                text = p.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            if RETIRED_HOSTS.search(text):
                hits.append(rel)
        self.assertEqual(hits, [], "retired app host; link the app's custom domain (check_post_links.RETIRED_HOSTS)")


if __name__ == "__main__":
    unittest.main()
