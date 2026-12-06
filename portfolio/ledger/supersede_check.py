#!/usr/bin/env python3
"""Decide, from git alone, whether closing a pull request as superseded would
drop work that exists nowhere else.

`CLAUDE.md` already carries a rule about closing duplicates, written after the
2026-08-24 `#948`/`#953` incident: two sessions each closed their pull request
pointing at the other's as the survivor, and two complete implementations of the
same calculator shipped nothing. The rule it grew -- verify the survivor is
still open, before and after -- addresses that shape exactly, and does not
address the one that followed.

Twice in the hour of 2026-08-24T17:00Z a session closed a finished, tested
feature with a comment saying the work was already represented on `main`:

    #1006  "Closed as superseded by the merged eBay calculator follow-up
            work; this branch is conflicted and duplicates the active
            seller-tool direction."
    #1016  "Closed as superseded by the merged no-show scenario work already
            represented on main; no additional merge required."

Neither claim was true. `main` had no `share.mjs` and no `compareFeeScenarios`;
the features existed only on the branches being closed. Both were reopened or
recovered by later sessions, at the cost of two runs that shipped nothing else.

The failure is not carelessness. A session looking at a conflicted branch and a
`main` that has moved eight commits since sees genuine overlap -- the same
venture, the same file, adjacent features -- and "this is already handled" is a
reasonable-feeling inference. What it cannot do cheaply is check. So it doesn't,
and the close is irreversible in the way that matters: the work stays written,
but no one reads it again.

Checking is cheap. A pull request is superseded only if everything it adds is
already reachable from the base branch. That is decidable without running the
product, reviewing the diff, or trusting anyone's summary:

    added lines on the branch, minus lines already present on the base

If the remainder is empty, the close is safe. If it is not, the remainder is
precisely the work the close would drop, and the tool prints it.

That scan is deliberately conservative, and on a repository where `main` moves
this fast it went silent: sibling branches keep landing the same feature under a
different filename with reworded comments, so the lines still read as absent. On
2026-08-27 the scan said NOT SUPERSEDED for 65 of the 66 open pull requests, none
of which could be merged either. A gate that never opens is a gate nobody uses.

So there is a second, independent question, decided by git rather than by string
matching:

    replay the branch on top of the base, resolving every conflicting hunk in
    the base's favour, and compare the resulting tree to the base's

Identical trees mean the branch contributes no content -- the same tree object,
not merely equivalent content -- and that holds however the base spells the
feature. A file the base lacks merges cleanly and changes the tree, so the
strategy hides nothing. Either proof is enough for exit 0; the report names
which one fired and what it does not cover.

Two deliberate biases in the line scan, both toward keeping work:

*Textual, not semantic.* A feature reimplemented on `main` with different
wording reads as not-superseded here. That is a false positive, and the right
direction for one: its cost is a maintainer reading a diff, against a false
negative's cost of silently destroying a shipped feature.

*Whole tree, not same path.* An added line is searched for across the entire
base tree, not just its own path, so work that landed under a different filename
is still recognised as present.

What this does not do: it does not decide whether a pull request is *good*, or
whether two open branches overlap enough that one should yield. It answers one
question -- would closing this drop something that exists nowhere else -- which
is the question both of the closes above got wrong.

Usage:
    python3 portfolio/ledger/supersede_check.py 1006
    python3 portfolio/ledger/supersede_check.py some-branch --base origin/main
    python3 portfolio/ledger/supersede_check.py 1006 --no-fetch

Exit status is 0 when the branch adds nothing the base lacks (safe to close as
superseded) and 1 when it would drop work, so it can gate an automated close.
"""

from __future__ import annotations

import argparse
import bisect
import difflib
import multiprocessing
import os
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

# Lines that carry no evidence of a feature. A close is not made safe by the
# base branch also containing a `}` or a blank line, and counting those as
# "already present" is how a real addition gets averaged away into a
# reassuring percentage.
_TRIVIAL = re.compile(r"^[\s{}()\[\];,.:+*/<>|&#=~`'\"-]*$")

# Short fragments match incidentally almost anywhere in a tree of this size, so
# they are evidence of nothing in either direction.
_MIN_SIGNIFICANT_LENGTH = 12


# A line and its closest twin in the base tree, with the ratio that paired them.
# `base_path` is where the twin lives, which is the whole point: it is almost
# always a *different* file from the one the branch edited.
@dataclass
class NearMatch:
    line: str
    base_line: str
    base_path: str
    ratio: float


# Two lines this similar are the same line with identifiers renamed. Below it,
# ordinary same-language boilerplate starts pairing with itself -- every
# `const x = Number(...)` in a calculator resembles every other -- and the
# report turns into noise that hides the real twins.
_RENAME_RATIO = 0.75

# The share of one file's unmatched lines that must have a twin before it is
# called a rename rather than a few coincidental echoes.
#
# Measured per file, not across the branch. A rename lands in one module: the
# #1323 shape is a `calc.mjs` that is entirely the base's own `calc.mjs` with
# `largestCostComponent` written where the base says `largestCostDriver`, sat
# beside a genuinely new test file and a new usage note. Averaged over the
# branch that reads 44% and stays silent; the module that matters is at 63%.
_RENAME_SHARE = 0.6

# Below this, a single coincidence in a small file clears the share on its own.
_RENAME_MIN_TWINS = 3

# Append-only records are exempt from the rename report. They are not features
# and cannot be renamed into one: every reading in `usage.yaml` is the same six
# keys with a different number, so `local_comparisons: 0` pairs at 95% with
# `local_comparisons: 1`, and `reports_exported: 0` at 80% with an unrelated
# venture's `shortlist_exported: 0`. Both pairs are true and neither means the
# branch's work exists already -- which is the only question here.
# Run records (`prompts/runs/*.json`, one per session) are the same: 6,000 files
# of the same keys, so `"tool_minutes": 10.86` twins `"tool_minutes": 10.8`. On
# 2026-11-11 a check of PR 14702 spent most of four minutes building that pairing.
_RECORD_FILES = re.compile(
    r"(^|/)(usage/usage\.yaml"
    r"|prompts/runs/[^/]+\.json"
    r"|ledger/\d{4}-\d{2}\.yaml"
    r"|ledger/(verifications|asks)\.yaml"
    r"|progress-log\.ts)$"
)

# The share of a branch's carrying files on which the base must have moved more
# recently before the branch reads as an older draft rather than newer work.
#
# Not 1.0: a branch of any size usually touches one file nobody else has --
# a test, a sitemap entry -- and one such file should not clear the signal.
_STALE_SHARE = 0.8

# Same-file twins needed across the branch before recency means anything.
#
# Recency alone is far too weak to report: `main` moves constantly here, so
# "the base touched these files after you did" is true of almost every branch
# and says nothing about whether the work is already shipped. What makes it
# evidence is the pairing -- the branch's unmatched lines having close twins
# *in the very file it is editing*, which is what redrafted prose looks like.
_STALE_MIN_TWINS = 3


@dataclass
class FileVerdict:
    path: str
    added: int
    unmatched: list[str] = field(default_factory=list)
    missing_from_base: bool = False
    near: list[NearMatch] = field(default_factory=list)
    # Whether the base's last commit touching this path is newer than the
    # branch's. `None` when the path has no history on the base at all, which
    # is a genuinely new file and the one case that is never stale.
    base_newer: bool | None = None

    @property
    def renamed_twins(self) -> list[NearMatch]:
        """Twins living somewhere other than the file the branch edited.

        The split is the whole distinction between the two reports below. A
        rename means the base re-implemented this work *elsewhere*, under
        another name -- `nearest_in_base` searches a whole venture directory
        precisely because the twin is "almost always a *different* file".
        A twin in the same file is not that: it is the base's own, later
        wording of the line the branch is proposing to add.
        """
        return [m for m in self.near if m.base_path != self.path]

    @property
    def redraft_twins(self) -> list[NearMatch]:
        return [m for m in self.near if m.base_path == self.path]

    @property
    def rename_suspected(self) -> bool:
        if _RECORD_FILES.search(self.path):
            return False
        twins = self.renamed_twins
        if len(twins) < _RENAME_MIN_TWINS:
            return False
        return len(twins) / len(self.unmatched) >= _RENAME_SHARE


@dataclass
class Verdict:
    base: str
    head: str
    merge_base: str
    files: list[FileVerdict]
    identical_merge: bool = False

    @property
    def superseded(self) -> bool:
        return self.identical_merge or not any(f.unmatched for f in self.files)

    @property
    def unmatched_total(self) -> int:
        return sum(len(f.unmatched) for f in self.files)

    @property
    def near_total(self) -> int:
        return sum(len(f.near) for f in self.files)

    @property
    def renamed_files(self) -> list[FileVerdict]:
        return [f for f in self.files if f.rename_suspected]

    @property
    def rename_suspected(self) -> bool:
        """Whether some file's unmatched lines are the base's own code, renamed.

        Deliberately not folded into `superseded`. A twin at 93% similarity is
        strong evidence and still not proof: the one word that differs can be
        the fix the branch exists to make -- `> ` where the base has `>=` is a
        99% twin and an off-by-one either way. This flags the branch to be
        read, and leaves the exit code saying "do not close".
        """
        return not self.superseded and bool(self.renamed_files)

    @property
    def carrying_files(self) -> list[FileVerdict]:
        return [f for f in self.files if f.unmatched]

    @property
    def redraft_total(self) -> int:
        return sum(
            len(f.redraft_twins) for f in self.carrying_files
            if not _RECORD_FILES.search(f.path)
        )

    @property
    def stale_files(self) -> list[FileVerdict]:
        return [f for f in self.carrying_files if f.base_newer]

    @property
    def stale_draft_suspected(self) -> bool:
        """Whether the branch is an older draft of what the base already says.

        The case neither proof above catches. The line scan asks whether the
        base contains these lines, and the replay asks whether the branch's
        tree survives a merge; both answer "this is unshipped work" for a
        branch that wrote an *earlier, thinner* version of a page the base has
        since rewritten. Merging it then reverts the better copy.

        Measured on `marketing/vs-smartmoving-moving-bid-calculator`: 67 lines
        "nowhere in main", a clean NOT SUPERSEDED, and every one of them an
        older wording of a line `main` carries -- including a mirror comment
        that would have put all 169 mirrored tools back to `noindex`.

        Two independent signals have to agree, because either alone is noise:
        the base moved later on effectively every file the branch carries
        (recency), and those unmatched lines have close twins *in those same
        files* (redrafting). Advisory only, exactly like `rename_suspected` --
        the exit code still says do not close, because an older draft can
        still carry the one fix the branch exists to make.
        """
        if self.superseded:
            return False
        carrying = self.carrying_files
        if not carrying or self.redraft_total < _STALE_MIN_TWINS:
            return False
        return len(self.stale_files) / len(carrying) >= _STALE_SHARE


def _git(*args: str, check: bool = True) -> str:
    """Run git; output is decoded with surrogateescape, never strictly.

    `git grep -I` and `git show` pass Latin-1 text files through, and a strict
    UTF-8 decode crashed the whole check on PR 21442 (byte 0xf3, 2026-12-06).
    `errors="replace"` would not do: it maps every bad byte to U+FFFD, so two
    different lines could compare equal and read as superseded. Surrogate
    escapes keep each byte distinct, and survive the round trip into
    `base_contains`'s pattern file.
    """
    result = subprocess.run(
        ["git", *args], capture_output=True, text=True,
        errors="surrogateescape", check=False,
    )
    if check and result.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {result.stderr.strip()}")
    return result.stdout


def significant(line: str) -> bool:
    """Whether an added line is evidence that a feature exists."""
    stripped = line.strip()
    if _TRIVIAL.match(stripped):
        return False
    return len(stripped) >= _MIN_SIGNIFICANT_LENGTH


def resolve_head(ref: str, *, fetch: bool = True) -> str:
    """Accept a pull request number, a branch name, or any commit-ish.

    A scheduled session's clone holds `main` and its own branch, so a pull
    request it did not open is not present locally. Fetching `refs/pull/N/head`
    on demand is the difference between this tool answering and this tool
    reporting that it cannot see the commit -- which is its own defeat
    condition, since the caller then falls back to guessing.
    """
    if ref.isdigit() and fetch:
        return _fetch_pull_head(ref)
    out = _git("rev-parse", "--verify", "--quiet", f"{ref}^{{commit}}", check=False)
    if not out.strip():
        raise RuntimeError(f"{ref!r} does not resolve to a commit in this clone")
    return out.strip()


def _fetch_pull_head(number: str) -> str:
    """The head commit of pull request `number`, fetched if this clone lacks it.

    Two things here are deliberate (2026-11-13). The commit lands in a ref of
    its own, not `FETCH_HEAD`, which every other fetch in the clone rewrites: a
    concurrent fetch made one run report PR #15460's verdict as #12885's. And a
    shallow clone fetches it with `--depth=1`; unbounded, an old pull request's
    commit came with its whole 17,802-commit history (a 5.2 GB pack, ten
    minutes). `_find_merge_base` deepens from there only as far as it must.
    A commit already present is not refetched, since `--depth` would truncate
    the history the clone already holds for it.
    """
    listed = _git("ls-remote", "origin", f"refs/pull/{number}/head",
                  check=False).split()
    if listed and _git("cat-file", "-t", listed[0], check=False).strip() == "commit":
        return listed[0]
    local = f"refs/supersede-check/pull/{number}"
    _git("fetch", "--quiet", *(["--depth=1"] if is_shallow() else []),
         "origin", f"+refs/pull/{number}/head:{local}", check=False)
    out = _git("rev-parse", "--verify", "--quiet", f"{local}^{{commit}}",
               check=False).strip()
    if out:
        return out
    raise RuntimeError(
        f"could not fetch refs/pull/{number}/head -- is #{number} a pull "
        "request in this repository?"
    )


def added_lines(merge_base: str, head: str, path: str) -> list[str]:
    diff = _git(
        "diff", "--no-color", "--unified=0", f"{merge_base}..{head}", "--", path
    )
    return [
        line[1:]
        for line in diff.splitlines()
        if line.startswith("+") and not line.startswith("+++")
    ]


def binary_paths(merge_base: str, head: str) -> set[str]:
    """Paths whose diff between `merge_base` and `head` is binary.

    `git diff --numstat` reports `-\t-\t<path>` for a binary file instead of
    add/delete counts -- the one place this distinction is available without
    reading file content, which is the thing that crashes on a binary file
    (`base_tree_lines` decodes `git show` output as UTF-8). A `.gz` mirror
    shard is not an edge case here: `platform/marketing/front-door-tools.mjs`
    commits one alongside almost every venture change, so any PR touching a
    mirrored venture's `index.html` carries one.

    `--no-renames` matters: without it, numstat abbreviates a renamed binary
    pair to a common-prefix path like `dir/{old.gz => new.gz}`, while the
    `--name-only` call in `evaluate()` that this set is diffed against prints
    the real new path -- so the two never match, the binary path leaks past
    `skip`, and `base_tree_lines` crashes decoding it as UTF-8. Observed on
    `agent/claude/issue-3821`: a mirror shard renamed from
    `actions-injection-check__LICENSE.gz` to
    `actions-cache-poisoning-check__LICENSE.gz` reached this exact crash.
    """
    out = _git("diff", "--no-renames", "--numstat", f"{merge_base}..{head}")
    paths: set[str] = set()
    for line in out.splitlines():
        parts = line.split("\t", 2)
        if len(parts) == 3 and parts[0] == "-" and parts[1] == "-":
            paths.add(parts[2])
    return paths


def base_tree_lines(base: str, paths: list[str]) -> set[str]:
    """Every stripped line reachable from the base commit, for the paths given.

    Read as one batch: `git show` per path costs a process each, and a branch
    touching thirty files is ordinary here.
    """
    lines: set[str] = set()
    for path in paths:
        content = _git("show", f"{base}:{path}", check=False)
        for line in content.splitlines():
            stripped = line.strip()
            if stripped:
                lines.add(stripped)
    return lines


def base_contains(base: str, needles: list[str]) -> set[str]:
    """Which of `needles` appear anywhere in the base tree.

    The per-path check above misses work that landed under a different name, so
    anything it does not account for gets a whole-tree search before being
    called missing. `git grep -F` treats each pattern as a fixed string, which
    matters: added lines are code, full of regex metacharacters.

    One search over the tree, not one per needle. The base here is 51k files
    (1 GB), so a `git grep` per line cost about 1.7 s each, and a branch with a
    few hundred unaccounted lines ran for over ten minutes with no output
    (2026-11-11 run records, PR 14842). `git grep -F -f` with many patterns is
    no cure: on PR 14702's 190 lines it took 89 s, because git matches the
    patterns one by one. GNU `grep -F -f` matches them all in one pass
    (Aho-Corasick), so the tree is streamed out of `git archive` into it: 11 s
    for the same 169,712 matching lines. A needle is present exactly when it is
    a substring of one of the printed lines, since every line holding it is
    printed. `git grep` remains the fallback where tar or grep is missing.
    """
    wanted = sorted({n for n in needles if n and "\n" not in n})
    if not wanted:
        return set()
    with tempfile.NamedTemporaryFile(
        "w", suffix=".txt", encoding="utf-8", errors="surrogateescape"
    ) as patterns:
        patterns.write("\n".join(wanted) + "\n")
        patterns.flush()
        if shutil.which("tar") and shutil.which("grep"):
            archive = subprocess.Popen(["git", "archive", base], stdout=subprocess.PIPE)
            untar = subprocess.Popen(["tar", "-xOf", "-"], stdin=archive.stdout,
                                     stdout=subprocess.PIPE)
            archive.stdout.close()
            result = subprocess.run(
                ["grep", "-a", "-h", "--fixed-strings", "-f", patterns.name],
                stdin=untar.stdout, capture_output=True, text=True,
                errors="surrogateescape", check=False,
            )
            untar.stdout.close()
            if untar.wait() != 0 or archive.wait() != 0:
                raise RuntimeError(f"git archive {base} | tar -xO failed")
        else:
            result = subprocess.run(
                ["git", "grep", "-I", "-h", "--fixed-strings", "-f", patterns.name, base],
                capture_output=True, text=True, errors="surrogateescape", check=False,
            )
    if result.returncode not in (0, 1):
        raise RuntimeError(f"grep failed: {result.stderr.strip()}")
    hits = result.stdout.splitlines()
    exact = {line.strip() for line in hits}
    found: set[str] = set()
    for needle in wanted:
        if needle in exact or any(needle in line for line in hits):
            found.add(needle)
    return found


def neighbourhood(paths: list[str]) -> list[str]:
    """The directories a renamed twin would plausibly live in.

    A feature re-implemented under another filename lands beside the original:
    `site/csv.mjs` against `site/export.mjs`, `draft.mjs` against `share.mjs`.
    Searching the whole tree instead would pair a calculator's arithmetic with
    the same arithmetic in an unrelated venture, which is true and useless.

    Two levels is what `ventures/<slug>` and `platform/<area>` need. A path
    one level down contributes only its directory's own files, not the tree
    under it: `portfolio/flagships.yaml` once made all of `portfolio/` (257k
    lines) the corpus, and the twin search ran past ten minutes (PR 15471,
    2026-11-13).
    """
    dirs: set[str] = set()
    for path in paths:
        parts = path.split("/")
        dirs.add("/".join(parts[:2]) if len(parts) > 2 else (
            f":(glob){parts[0]}/*" if len(parts) > 1 else ""
        ))
    return sorted(d for d in dirs if d)


def base_neighbourhood_lines(base: str, dirs: list[str]) -> dict[str, str]:
    """Every significant line in those directories on the base, to its file.

    One `git grep` over the base tree rather than a `git show` per file: a
    venture here runs to thirty-odd files and the whole point is that this
    stays cheap enough to run on every close.

    A line living in more than one file keeps the first seen. The report names
    a twin so a reader can go and look; which of two identical copies it names
    does not change what they will find.
    """
    if not dirs:
        return {}
    result = subprocess.run(
        ["git", "grep", "-I", "-n", "-e", "", base, "--", *dirs],
        capture_output=True,
        text=True,
        errors="surrogateescape",
        check=False,
    )
    lines: dict[str, str] = {}
    prefix = f"{base}:"
    for entry in result.stdout.splitlines():
        if not entry.startswith(prefix):
            continue
        rest = entry[len(prefix):]
        path, _, tail = rest.partition(":")
        _, _, content = tail.partition(":")
        stripped = content.strip()
        if stripped and significant(stripped) and stripped not in lines:
            lines[stripped] = path
    return lines


_NEAR_KEYS: list[str] = []
_NEAR_LENGTHS: list[int] = []


def _closest_key(stripped: str) -> str | None:
    """The best twin of one line among `_NEAR_KEYS` inside its length window."""
    c = _RENAME_RATIO
    n = len(stripped)
    lo = bisect.bisect_left(_NEAR_LENGTHS, n * c / (2 - c) - 1)
    hi = bisect.bisect_right(_NEAR_LENGTHS, n * (2 - c) / c + 1)
    close = difflib.get_close_matches(stripped, _NEAR_KEYS[lo:hi], n=1, cutoff=c)
    return close[0] if close else None


def nearest_in_base(
    unmatched: list[str], corpus: dict[str, str]
) -> list[NearMatch]:
    """Pair each unmatched line with its closest twin in the base, if any.

    `difflib` on every pair would be quadratic over tens of thousands of lines.
    `get_close_matches` does the same comparison but stops early on candidates
    whose length alone puts them out of reach, which is most of them.

    The length window below makes that early stop cheap. A ratio is at most
    2*min(a, b)/(a + b), so a key shorter than L*c/(2-c) or longer than
    L*(2-c)/c can never reach cutoff c, and `get_close_matches` would reject it
    on its first bound anyway. Sorting keys by length and bisecting to the
    window gives the same answer without visiting the rest: on PR 14702 the
    corpus was about 700k lines and this function took most of the run.

    Lines are independent, so they are spread over the cores by a forked pool
    (the children inherit the sorted keys); the answers are the same in any
    order. Without fork (or for a handful of lines) it runs in this process.
    """
    if not corpus:
        return []
    global _NEAR_KEYS, _NEAR_LENGTHS
    _NEAR_KEYS = sorted(corpus, key=len)
    _NEAR_LENGTHS = [len(k) for k in _NEAR_KEYS]
    stripped_lines = [line.strip() for line in unmatched]
    workers = min(os.cpu_count() or 1, 8)
    if (workers > 1 and len(stripped_lines) >= 8
            and "fork" in multiprocessing.get_all_start_methods()):
        with multiprocessing.get_context("fork").Pool(workers) as pool:
            closest = pool.map(_closest_key, stripped_lines, chunksize=1)
    else:
        closest = [_closest_key(line) for line in stripped_lines]
    matches: list[NearMatch] = []
    for stripped, twin in zip(stripped_lines, closest):
        if twin is None:
            continue
        matches.append(
            NearMatch(
                line=stripped,
                base_line=twin,
                base_path=corpus[twin],
                ratio=difflib.SequenceMatcher(None, stripped, twin).ratio(),
            )
        )
    return matches


def last_touched(ref: str, path: str) -> int | None:
    """Commit timestamp of the last change to `path` on `ref`, or None.

    None means the path has no history on that ref at all -- a file the branch
    created. Committer date, not author date: a branch cherry-picked or
    rebased forward keeps its original author dates, and the question here is
    which side wrote its version of this file into its history last.
    """
    out = _git("log", "-1", "--format=%ct", ref, "--", path, check=False).strip()
    return int(out) if out else None


def is_shallow() -> bool:
    """Whether this clone's history is truncated."""
    return _git("rev-parse", "--is-shallow-repository", check=False).strip() == "true"


def _fetch_name(ref: str | None, sha: str) -> str:
    """What to ask origin for when deepening the history behind `ref`.

    A bare `git fetch --deepen=200 origin` deepened every branch the remote
    advertises; on this repository that was 2.6M objects, minutes of transfer
    and a held `.git/shallow.lock` (six run records, 2026-11-11 to 11-13). Only
    the two histories being compared need deepening, so name them: a pull
    request number is `refs/pull/N/head`, `origin/X` is the branch `X`, and
    anything else is fetched by its commit id (GitHub serves reachable ids).
    """
    if ref and ref.isdigit():
        return f"refs/pull/{ref}/head"
    if ref and ref.startswith("origin/"):
        return f"refs/heads/{ref[len('origin/'):]}"
    return sha


def _deepen(names: list[str], *flags: str) -> None:
    """Fetch more history for `names` only; every ref if origin refuses them."""
    result = subprocess.run(
        ["git", "fetch", "--quiet", *flags, "origin", *names],
        capture_output=True, text=True,
    )
    if result.returncode != 0:
        _git("fetch", "--quiet", *flags, "origin", check=False)


def _find_merge_base(
    base: str, head: str, *, fetch: bool = True,
    base_ref: str | None = None, head_ref: str | None = None,
) -> str:
    """The commit `base` and `head` diverged from, deepening the clone if needed.

    A scheduled session's clone is shallow. Both histories are then cut off
    before they meet, `git merge-base` exits non-zero, and every branch in the
    repository reads as unrelated to `main` -- so this tool answers "cannot
    decide" for the entire queue and the caller falls back to the guess it
    exists to replace. That is not a hypothetical: on 2026-08-27 a session found
    all 66 open pull requests reporting no merge base, from a clone that was
    simply shallow.

    A shallow fetch only helps when the divergence is recent. Two branches cut
    from `main` a few thousand commits back need the whole history of those
    two refs, so that is the last step -- and only when the clone really is
    truncated, since on a complete clone a missing merge base is the genuine
    answer.
    """
    merge_base = _git("merge-base", base, head, check=False).strip()
    if merge_base or not fetch or not is_shallow():
        if merge_base:
            return merge_base
        raise RuntimeError(
            f"{base} and {head} have no common ancestor"
            + ("" if is_shallow() else " -- they are unrelated histories, and "
               "supersession is not a question git can answer about them")
        )

    names = [_fetch_name(base_ref, base), _fetch_name(head_ref, head)]
    print(
        "supersede_check: shallow clone, deepening "
        + " and ".join(names) + " to find the merge base",
        file=sys.stderr,
    )
    # `--depth` from the named tips, not `--deepen`: git applies `--deepen`
    # to every shallow root in the clone whatever refs are named (measured
    # here on 2026-11-13: an unrelated branch went from 1 commit to 3).
    # 2147483647 is git's own spelling of "the whole history" for `--depth`.
    # `--depth=N` also truncates a tip the clone already holds deeper than N
    # (a 1,065-deep `main` would drop to 200), so each step counts on from the
    # deeper of the two histories already here.
    have = max(
        int(_git("rev-list", "--count", tip, check=False).strip() or 0)
        for tip in (base, head)
    )
    for depth in (have + 200, have + 2000, 2147483647):
        if depth == 2147483647:
            print("supersede_check: still no merge base; fetching the full "
                  "history of those refs (can take minutes)", file=sys.stderr)
        _deepen(names, f"--depth={depth}")
        merge_base = _git("merge-base", base, head, check=False).strip()
        if merge_base:
            return merge_base
    raise RuntimeError(
        f"{base} and {head} have no common ancestor even with their full "
        "history fetched -- they are unrelated histories"
    )


def merges_to_base(base: str, head: str) -> bool:
    """Whether merging `head` into `base`, base winning, changes nothing at all.

    The textual scan above is deliberately conservative, and on this repository
    that makes it silent: `main` absorbs a branch's feature from a sibling
    branch, reworded and under a different filename, and every line still reads
    as absent. On 2026-08-27 that was the verdict for 65 of 66 open pull
    requests -- none closable, none mergeable, the queue growing.

    This is the second, independent question, and it is decided by git rather
    than by string matching: replay the branch on top of the base, resolving
    every conflicting hunk in the base's favour, and compare the resulting tree
    to the base's. Identical trees mean the branch contributes no content --
    not "equivalent content", the same tree object. A new file the base lacks
    merges cleanly and changes the tree, so nothing is hidden by the strategy.

    The one thing it folds into "superseded": an edit that conflicts with work
    the base has since done in the same place. Base wins, so the edit vanishes.
    That is the right reading here -- the branch edited a version of the code
    that no longer exists, and reapplying it is re-derivation against the new
    code rather than a merge -- but it is a judgement, so `render` says so.

    Decided by `git merge-tree --write-tree` (git 2.38+), which merges in the
    object store: no checkout, about 0.1 s. The worktree replay it replaced
    checked out all ~51k files first and took 136 of a 171 s run on PR #15460
    (2026-11-13). A path merge-tree reports as conflicted resolves to the
    base's side, so it equals the base by construction; the trees are then
    identical exactly when every other path is. Leftovers such as
    `path~branch` from a file/directory clash are not in the conflict list,
    so they read as a difference: the safe direction.
    """
    tree = subprocess.run(
        ["git", "merge-tree", "--write-tree", "-X", "theirs", "--name-only",
         "--no-messages", head, base],
        capture_output=True, text=True, check=False,
    )
    lines = [line for line in tree.stdout.split("\n") if line]
    if tree.returncode in (0, 1) and lines:
        merged, *conflicted = lines
        # check=True: an empty diff from a failed command would read as
        # "superseded" and greenlight a wrongful close.
        changed = _git("diff", "--name-only", "--no-renames", merged, base)
        return not (set(changed.split("\n")) - {""} - set(conflicted))
    return _replay_in_worktree(base, head)


def _replay_in_worktree(base: str, head: str) -> bool:
    """`merges_to_base` for git older than 2.38: the same merge, checked out.

    Runs in a throwaway worktree: the caller's checkout is never touched.
    """
    with tempfile.TemporaryDirectory() as scratch:
        worktree = str(Path(scratch) / "replay")
        if subprocess.run(
            ["git", "worktree", "add", "--detach", "--quiet", worktree, head],
            capture_output=True, text=True, check=False,
        ).returncode != 0:
            return False
        try:
            def wt(*args: str) -> subprocess.CompletedProcess:
                return subprocess.run(
                    ["git", *args], cwd=worktree,
                    capture_output=True, text=True, check=False,
                )

            if wt("merge", "-X", "theirs", "--no-edit", base).returncode != 0:
                # add/add and modify/delete conflicts survive `-X theirs`, so
                # finish the same policy by hand: take the base's side, and
                # drop what the base does not have.
                for path in wt("diff", "--diff-filter=U", "--name-only").stdout.split("\n"):
                    if not path:
                        continue
                    if wt("checkout", "--theirs", "--", path).returncode == 0:
                        wt("add", "--", path)
                    else:
                        wt("rm", "--quiet", "-f", "--", path)
                if wt("commit", "--no-edit", "--quiet").returncode != 0:
                    return False
            merged = wt("rev-parse", "HEAD^{tree}").stdout.strip()
        finally:
            subprocess.run(
                ["git", "worktree", "remove", "--force", worktree],
                capture_output=True, text=True, check=False,
            )
    base_tree = _git("rev-parse", f"{base}^{{tree}}", check=False).strip()
    return bool(merged) and merged == base_tree


def evaluate(head_ref: str, base_ref: str, *, fetch: bool = True) -> Verdict:
    head = resolve_head(head_ref, fetch=fetch)
    base = resolve_head(base_ref, fetch=False)

    merge_base = _find_merge_base(
        base, head, fetch=fetch, base_ref=base_ref, head_ref=head_ref
    )

    all_paths = [p for p in _git(
        "diff", "--name-only", f"{merge_base}..{head}"
    ).splitlines() if p]

    # Binary files (chiefly the `.gz` front-door mirror shards regenerated
    # alongside most venture changes) carry no text lines to compare and
    # crash `base_tree_lines`'s UTF-8 decode if included. Excluded from the
    # line-based proof entirely; `merges_to_base`'s replay still covers them
    # since it operates on the real git trees, not on decoded text.
    skip = binary_paths(merge_base, head)
    paths = [p for p in all_paths if p not in skip]

    base_lines = base_tree_lines(base, paths)
    existing_paths = {
        p for p in paths
        if subprocess.run(
            ["git", "cat-file", "-e", f"{base}:{p}"],
            capture_output=True, check=False
        ).returncode == 0
    }

    per_path: list[tuple[str, list[str], list[str]]] = []
    for path in paths:
        candidates = [l for l in added_lines(merge_base, head, path) if significant(l)]
        if not candidates:
            continue
        per_path.append((path, candidates, [l for l in candidates if l.strip() not in base_lines]))
    # One whole-tree search for every file's leftovers, not one per file.
    elsewhere = base_contains(base, [l.strip() for _, _, left in per_path for l in left])

    files: list[FileVerdict] = []
    for path, candidates, unaccounted in per_path:
        unaccounted = [l for l in unaccounted if l.strip() not in elsewhere]
        base_at = last_touched(base, path)
        head_at = last_touched(head, path)
        files.append(
            FileVerdict(
                path=path,
                added=len(candidates),
                unmatched=unaccounted,
                missing_from_base=path not in existing_paths,
                # A file the base has never had cannot be a redraft of it.
                base_newer=(
                    None if base_at is None or head_at is None
                    else base_at > head_at
                ),
            )
        )

    # Only asked when the cheap scan says work would be dropped: it cannot
    # change a verdict that is
    # already "superseded".
    identical = bool(any(f.unmatched for f in files)) and merges_to_base(base, head)

    # Nor is the rename search worth its `git grep` when the branch is already
    # accounted for, or when the merge replay just proved the same thing more
    # cheaply.
    # Record files never report a rename (`_RECORD_FILES`), so they get no twin
    # search and add no directory to the corpus.
    searchable = [f for f in files if f.unmatched and not _RECORD_FILES.search(f.path)]
    if not identical and searchable:
        # Each file's lines against its own neighbourhood only: one corpus for
        # all of them searched a venture's code against every blog post too.
        groups: dict[str, list[FileVerdict]] = {}
        for f in searchable:
            for scope in neighbourhood([f.path]):
                groups.setdefault(scope, []).append(f)
        for scope, group in groups.items():
            corpus = base_neighbourhood_lines(base, [scope])
            twins = {m.line: m for m in nearest_in_base(
                [l for f in group for l in f.unmatched], corpus)}
            for f in group:
                f.near = [twins[l.strip()] for l in f.unmatched if l.strip() in twins]

    return Verdict(
        base=base,
        head=head,
        merge_base=merge_base,
        files=files,
        identical_merge=identical,
    )


def render(verdict: Verdict, ref: str, base_ref: str, samples: int = 3) -> str:
    out: list[str] = []
    if verdict.identical_merge:
        out.append(
            f"SUPERSEDED (identical-merge proof) — replaying {ref} on top of "
            f"{base_ref},"
        )
        out.append(f"resolving every conflict in {base_ref}'s favour, produces "
                   f"{base_ref}'s tree exactly.")
        out.append("")
        out.append(
            f"The line scan below found {verdict.unmatched_total} line(s) it could "
            "not match, but"
        )
        out.append("the merge says they carry no content: git produces the same tree "
                   "object either")
        out.append("way. That covers the case the line scan cannot — a feature "
                   f"{base_ref} re-implemented")
        out.append("under a different filename or with different wording.")
        out.append("")
        out.append("One judgement is folded in: an edit that conflicts with work "
                   f"{base_ref} has since")
        out.append("done in the same place loses, and so reads as superseded. That is "
                   "the intended")
        out.append(f"reading — the branch edited code {base_ref} no longer has, so "
                   "reapplying it is")
        out.append("re-derivation, not a merge — but check the lines below if the "
                   "branch was")
        out.append("supposed to change behaviour rather than add a surface.")
        out.append("")
        out.append("Closing drops no content. Say what supersedes it in the close "
                   "comment anyway,")
        out.append("so the next session does not have to re-derive this.")
        out.append("")
        for f in [f for f in verdict.files if f.unmatched]:
            out.append(f"  {f.path} — {len(f.unmatched)}/{f.added} lines the scan "
                       "could not match")
        return "\n".join(out).rstrip()
    if verdict.superseded:
        out.append(f"SUPERSEDED — {ref} adds nothing {base_ref} does not already have.")
        out.append("")
        out.append("Closing it drops no work. Say what supersedes it in the close")
        out.append("comment anyway, so the next session does not have to re-derive this.")
        return "\n".join(out)

    carrying = [f for f in verdict.files if f.unmatched]
    out.append(
        f"NOT SUPERSEDED — {ref} carries {verdict.unmatched_total} line(s) "
        f"that are nowhere in {base_ref}."
    )
    out.append("")
    out.append("Closing it would drop them. If a survivor genuinely covers this work,")
    out.append("it is not this base branch — name the branch and check that instead.")
    out.append("")
    for f in carrying:
        marker = "  (file does not exist on base at all)" if f.missing_from_base else ""
        out.append(f"  {f.path} — {len(f.unmatched)}/{f.added} added lines absent{marker}")
        for line in f.unmatched[:samples]:
            out.append(f"      {line.strip()[:100]}")
        if len(f.unmatched) > samples:
            out.append(f"      ... and {len(f.unmatched) - samples} more")
        out.append("")

    if verdict.rename_suspected:
        out.append(_render_rename(verdict, ref, base_ref, samples))
    if verdict.stale_draft_suspected:
        out.append(_render_stale_draft(verdict, ref, base_ref, samples))
    return "\n".join(out).rstrip()


def _render_stale_draft(
    verdict: Verdict, ref: str, base_ref: str, samples: int
) -> str:
    """The older-draft report appended under a NOT SUPERSEDED verdict.

    Separate from the rename report for the same reason that one is separate
    from the verdict: it says something the scan above cannot. The rename
    report says the work shipped *elsewhere*; this says the base has a later
    version of these very lines, in these very files.
    """
    stale = verdict.stale_files
    carrying = verdict.carrying_files
    out = [
        f"STALE DRAFT SUSPECTED — {base_ref} has committed to "
        f"{len(stale)} of {len(carrying)} of these",
        f"file(s) more recently than {ref} did, and {verdict.redraft_total} of the "
        "unmatched lines have a",
        "close twin in the same file on the base. That is what an older draft "
        "looks like:",
        f"not work {base_ref} lacks, but wording {base_ref} has since replaced.",
        "",
        "The scan above cannot see this. It asks whether the base contains these "
        "lines,",
        "and an earlier draft's lines are genuinely absent — so a thinner, older "
        "copy of",
        "a page the base rewrote reads as unshipped work. Merging it reverts the "
        "better",
        "copy, and the revert looks like a feature in the diff.",
        "",
        "This does not license a close, and the exit code still says so. Compare "
        "each",
        "pair below and decide which reads better. If the base's is the later and "
        "fuller",
        f"wording throughout, {ref} is spent — close it naming the file, not this "
        "report.",
        "If any branch line says something the base's does not, that difference is "
        "the",
        "work, and it still has to merge.",
        "",
    ]
    for f in stale:
        twins = sorted(f.redraft_twins, key=lambda m: -m.ratio)
        out.append(
            f"  {f.path} — {len(f.unmatched)} unmatched, "
            f"{len(twins)} with a later twin in this same file"
        )
        for match in twins[:samples]:
            out.append(f"      branch  {match.line.strip()[:88]}")
            out.append(f"      base    {match.base_line.strip()[:88]}")
            out.append(f"              ↳ {match.ratio:.0%} alike")
        if len(twins) > samples:
            out.append(f"      ... and {len(twins) - samples} more pair(s)")
        out.append("")
    return "\n".join(out).rstrip()


def _render_rename(verdict: Verdict, ref: str, base_ref: str, samples: int) -> str:
    """The renamed-twin report appended under a NOT SUPERSEDED verdict.

    Its own function because it says the opposite of the verdict above it and
    the two must not read as one paragraph: the scan says do not close, and
    this says the work may nonetheless already be shipped under other names.
    Both are true, and only reading the pairs settles it.
    """
    flagged = verdict.renamed_files
    twins = sum(len(f.near) for f in flagged)
    out = [
        f"RENAME SUSPECTED — in {len(flagged)} file(s), most unmatched lines "
        f"({twins} of",
        f"{sum(len(f.unmatched) for f in flagged)}) have a close twin already in "
        f"{base_ref}, under a different name.",
        "",
        "The scan above compares lines, so a feature "
        f"{base_ref} re-implemented with its",
        "functions, files, or ids renamed reads as missing when it is present. "
        "Each pair",
        "below is one line and the base line it most resembles.",
        "",
        "This does not license a close, and the exit code still says so. Read the "
        "pairs:",
        f"if they are the same feature, {ref} is spent and should be closed naming "
        "the",
        "twin's file — not this scan. If the branch changes what the twin does, "
        "that",
        "difference is the work, and it still has to merge.",
        "",
    ]
    for f in flagged:
        out.append(f"  {f.path} — {len(f.near)}/{len(f.unmatched)} with a twin")
        for match in sorted(f.near, key=lambda m: -m.ratio)[:samples]:
            out.append(f"      branch  {match.line[:88]}")
            out.append(f"      base    {match.base_line[:88]}")
            out.append(f"              ↳ {match.base_path}  ({match.ratio:.0%} alike)")
        if len(f.near) > samples:
            out.append(f"      ... and {len(f.near) - samples} more pair(s)")
        out.append("")
    return "\n".join(out).rstrip()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Check whether closing a pull request as superseded would "
                    "drop work that exists nowhere else."
    )
    parser.add_argument("ref", help="pull request number, branch name, or commit-ish")
    parser.add_argument(
        "--base", default="origin/main",
        help="branch the work is claimed to be superseded by (default: origin/main)",
    )
    parser.add_argument(
        "--no-fetch", action="store_true",
        help="do not fetch; use only what this clone already has",
    )
    args = parser.parse_args(argv)

    try:
        verdict = evaluate(args.ref, args.base, fetch=not args.no_fetch)
    except RuntimeError as error:
        print(f"supersede_check: {error}", file=sys.stderr)
        return 2

    # Lines from Latin-1 files arrive surrogate-escaped (see `_git`); print
    # them as "?" rather than crash on the way out.
    sys.stdout.reconfigure(errors="replace")
    print(render(verdict, args.ref, args.base))
    return 0 if verdict.superseded else 1


if __name__ == "__main__":
    raise SystemExit(main())
