#!/usr/bin/env python3
"""Write the CodeQL config for one language of a pull request's analysis.

Why: CodeQL is the slowest thing a pull request waits for. On 2026-12-01 a
PR touching only `ventures/petal-and-wing/` (PR #20872) spent 25 min in the
javascript-typescript analysis and 15 min in python, because every PR
analysed the whole monorepo. The `code_scanning` rule in
.github/rulesets/main.json then holds the merge until those results exist,
so a venture fix could not land in under ~35 minutes even on idle runners
(docs/reports/2026-12-01-venture-fast-lane.md).

What it does: on a pull request whose every changed file is inside
`ventures/<slug>/` (plus the few generated or record files a venture PR
also carries, FAST_LANE_EXTRA), the javascript-typescript and python
analyses are limited to the touched venture folders, the ventures that
reach into them as `../<slug>/`, and an anchor folder so the language always
has some code to extract. Anything else -- a change under platform/,
.github/, portfolio/, prompts/, a root file, more than MAX_VENTURES
ventures, the `actions` language, a push to main, the weekly schedule --
gets the unchanged full config.

What it does not weaken:
  * every PR still uploads all three categories, so the `code_scanning`
    rule and platform/ci/codeql_gate.py see results as before; the gate
    only ever judged the lines a PR changes, and every changed line of a
    fast-lane PR is inside the analysed folders;
  * every push to main and the weekly run still analyse the whole tree, and
    their alerts reach the `security-alerts` queue as before;
  * what is lost is a finding in an *unchanged* file outside the venture
    that a venture change newly makes reachable. No code outside
    `ventures/` changes on this lane, so such a flow would have to start in
    the venture and end outside it; the full analysis on the merge to main
    reports it.

Two more cuts, for every pull request, added 2026-12-01
(docs/history/ci-at-scale-2026-12-01.md):

  * **A language the PR does not touch analyses only the anchor.** PR #21211
    changed workflows, Python and Markdown, and still spent 25.7 min in the
    javascript-typescript analysis of the whole tree. The gate judges only
    the lines a PR changes, so with no changed file of that language there
    is nothing for it to judge. The category still uploads, so the
    `code_scanning` rule sees it. LANGUAGE_FILES lists the extensions; a
    deleted file counts as touched.
  * **`research/` is left out unless the PR touches it.** The research
    portfolio is paused (owner, 2026-11-25) and holds about two thirds of
    the repository's Python (9,151 of ~11,000 files). Same trade as the fast
    lane: a flow from a changed file into unchanged research code is
    reported by the full run on the merge to main.

Stdlib only, no network, reads git and the base config: it runs inside the
analysis job, which also holds `security-events: write`.

    python3 platform/security/codeql_scope.py --language python \
        --base HEAD^1 --config .github/codeql/codeql-config.yml --out cfg.yml
"""
from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys

# Files a venture-only PR may carry beside its own folder: the indexes a new
# venture regenerates and the session's run record. None of them is code a
# CodeQL language here extracts.
FAST_LANE_EXTRA = re.compile(
    r"portfolio/monetization/transition\.json"
    r"|portfolio/monetization/verticals\.json"
    r"|prompts/runs/[^/]+\.json")
SCOPED_LANGUAGES = {"javascript-typescript", "python"}
# One small folder, always analysed, so a scoped database is never empty
# (CodeQL fails a language it finds no code for). A folder, not a file: the
# Python extractor reads every `paths:` entry as a directory and died with
# NotADirectoryError on a file entry (PR #20943, 2026-12-01).
ANCHOR_DIR = "platform/security/codeql-anchor"
ANCHORS = {
    "javascript-typescript": ANCHOR_DIR,
    "python": ANCHOR_DIR,
}
# A sweep across many ventures is a refactor, not a venture change: full run.
MAX_VENTURES = 12
# Files each scoped language's extractor reads. A PR that changes none of
# them leaves nothing for the gate to judge in that language. Kept wide:
# HTML, Vue and template files carry inline script the JS extractor reads.
LANGUAGE_FILES = {
    "javascript-typescript": re.compile(
        r".+\.(?:[cm]?jsx?|[cm]?tsx?|html?|xhtml|vue|hbs|ejs|njk|svelte)", re.IGNORECASE),
    "python": re.compile(r".+\.pyi?|.+\.pyw", re.IGNORECASE),
}

# Paused research: analysed by every push to main and the weekly run, and by
# a pull request that touches it.
PAUSED_TREES = ("research/",)

VENTURE = re.compile(r"ventures/([A-Za-z0-9][A-Za-z0-9._-]*)/.+")


def venture_slugs(changed: list[str]) -> set[str] | None:
    """The touched venture slugs, or None when the diff leaves the fast lane."""
    if not changed:
        return None
    slugs = set()
    for path in changed:
        m = VENTURE.fullmatch(path)
        if m and ".." not in path.split("/"):
            slugs.add(m.group(1))
        elif not FAST_LANE_EXTRA.fullmatch(path):
            return None
    if not slugs or len(slugs) > MAX_VENTURES:
        return None
    return slugs


def dependents(slugs: set[str], git=None) -> set[str]:
    """Ventures whose files name `../<slug>/` for a touched slug."""
    git = git or _git
    found = set()
    for slug in sorted(slugs):
        out = git("grep", "-l", "-F", f"../{slug}/", "--", "ventures/")
        for path in out.splitlines():
            m = VENTURE.fullmatch(path)
            if m:
                found.add(m.group(1))
    return found - slugs


def scoped_config(base_text: str, language: str, slugs: set[str] | None) -> str:
    """The base config, with a `paths:` block when the lane applies."""
    if language not in SCOPED_LANGUAGES or slugs is None:
        return base_text
    if re.search(r"(?m)^paths:", base_text):
        # A base config that already narrows paths: do not second-guess it.
        return base_text
    lines = [f"  - ventures/{s}" for s in sorted(slugs)] + [f"  - {ANCHORS[language]}"]
    return (base_text.rstrip("\n") + "\n\n# Venture-only pull request: platform/security/codeql_scope.py\n"
            "paths:\n" + "\n".join(lines) + "\n")


def touches_language(changed: list[str], language: str) -> bool:
    pattern = LANGUAGE_FILES.get(language)
    return pattern is None or any(pattern.fullmatch(p) for p in changed)


def anchor_only_config(base_text: str, language: str) -> str:
    """Analyse only the anchor folder: the PR changes no file of `language`."""
    if re.search(r"(?m)^paths:", base_text):
        return base_text
    return (base_text.rstrip("\n") + "\n\n# Pull request changes no " + language
            + " file: platform/security/codeql_scope.py\npaths:\n  - " + ANCHORS[language] + "\n")


def without_paused(base_text: str, changed: list[str]) -> str:
    """The base config with untouched paused trees added to `paths-ignore`."""
    skip = [t for t in PAUSED_TREES if not any(p.startswith(t) for p in changed)]
    if not skip:
        return base_text
    entries = "".join(f"  - {t}**\n" for t in skip)
    if re.search(r"(?m)^paths-ignore:\n", base_text):
        return re.sub(r"(?m)^paths-ignore:\n", lambda m: m.group(0) + entries, base_text, count=1)
    return base_text.rstrip("\n") + "\n\npaths-ignore:\n" + entries


def _git(*args: str) -> str:
    r = subprocess.run(["git", *args], capture_output=True, text=True)
    # `git grep` exits 1 for "no match", which is an answer, not a failure.
    if r.returncode != 0 and not (args[0] == "grep" and r.returncode == 1):
        raise subprocess.CalledProcessError(r.returncode, ["git", *args], r.stdout, r.stderr)
    return r.stdout


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--language", required=True)
    ap.add_argument("--base", default="HEAD^1", help="commit to diff against (the PR's base parent)")
    ap.add_argument("--config", default=".github/codeql/codeql-config.yml")
    ap.add_argument("--out", required=True)
    a = ap.parse_args(argv)
    base_text = open(a.config, encoding="utf-8").read()
    slugs = None
    changed = None
    if a.language in SCOPED_LANGUAGES:
        try:
            changed = _git("diff", "--name-only", "--no-renames", a.base, "HEAD").splitlines()
            slugs = venture_slugs(changed)
            if slugs is not None:
                slugs |= dependents(slugs)
                if len(slugs) > MAX_VENTURES:
                    slugs = None
        except (subprocess.CalledProcessError, OSError) as e:
            # Fail open to the full analysis, never to a narrower one.
            print(f"codeql_scope: {e}; full analysis", file=sys.stderr)
            slugs = None
            changed = None
    if changed and not touches_language(changed, a.language):
        text = anchor_only_config(base_text, a.language)
        lane = f"anchor only (no {a.language} file changed)"
    elif slugs is not None:
        text = scoped_config(base_text, a.language, slugs)
        lane = "venture fast lane: " + ", ".join(sorted(slugs))
    elif changed:
        text = without_paused(base_text, changed)
        lane = "full" if text == base_text else "full, without untouched " + ", ".join(
            t for t in PAUSED_TREES if not any(p.startswith(t) for p in changed))
    else:
        text = base_text
        lane = "full"
    with open(a.out, "w", encoding="utf-8") as f:
        f.write(text)
    print(f"codeql_scope ({a.language}): {lane}")
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(f"CodeQL {a.language}: {lane}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
