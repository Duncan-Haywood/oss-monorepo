#!/usr/bin/env python3
"""Red team: seed faults into the repository and measure how many its guards catch.

    python3 prompts/redteam.py targets [--limit N] [--seed S] [--under DIR] [--probe SECONDS]
    python3 prompts/redteam.py campaign [--target FILE | --under DIR] [--mutants 8] [--seed S] [--record RUN.json]
    python3 prompts/redteam.py rerun RUN.json          # blue team: re-run escaped mutants
    python3 prompts/redteam.py tally [RUN.json ...]    # catch rate from run records
    python3 prompts/redteam.py attach CAMPAIGN.json RUN.json   # move a saved campaign into a run record
    python3 prompts/redteam.py recover                  # put back any file a killed run left mutated
    python3 prompts/redteam.py open [RUN.json ...]     # real defects nobody has patched yet (blocked ones on one line each)

A *mutant* is one small, deliberate defect in a source file: a flipped
comparison, `+` for `-`, `true` for `false`, a constant off by one. The
campaign applies one mutant at a time, runs the file's own test suite, and
puts the file back byte for byte. A failing suite **caught** the mutant; a
passing one let it **escape**. The catch rate is the share caught, and it is
the repository's measured answer to "if a session shipped this bug, would
anything notice?".

The red-team sub-prompt (`prompts/redteam/prompt-<n>.md`) says how a run uses
this; the blue half is the run's job, not this tool's: triage every escaped
mutant (a real gap, or an `equivalent` mutant that changes no behaviour), add
the guard that catches each gap, and prove it with `rerun`. The track is a
purple team (owner, 2026-11-03): whatever the red half finds, the run fixes,
and `open` lists the real defects earlier runs left unpatched so the next run
starts on them.

Every number this prints comes from a test run it made. `--record` writes the
campaign into the run record so nobody copies numbers by hand, and
`promptctl.py measure` derives the rates from the mutants themselves. Without
`--record` the campaign is still saved, to `.redteam/campaign-<seed>.json`
(two campaigns were lost to a skipped flag, 2026-10-31 and 11-02); `rerun`
works on that file and `attach` moves it into the run record.

Before a mutant is written, the original goes to `.redteam/backup/`. A kill
that skips `finally` (SIGKILL, a tool timeout's second signal) used to leave
the mutant in the file (2026-11-03); every command now puts such files back
first, and `recover` does only that.

Standard library only.
"""

from __future__ import annotations

import argparse
import contextlib
import importlib.util
import json
import os
import random
import re
import signal
import shlex
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

REPO = Path(__file__).resolve().parent.parent

# Trees a red-team run never mutates: generated or vendored trees have no
# suite of their own.
EXCLUDED_PREFIXES = ("node_modules/", "gitops/prod/", ".git/")

TIMEOUT_SECONDS = 300
FOREGROUND_SECONDS = 540  # agent tool calls are killed at 600 s; warn before that
PROBE_SECONDS = 20  # a random draw skips suites slower than this


# --------------------------------------------------------------------------
# Mutation operators. Each is (name, languages, pattern, replacement). Binary
# operators must be surrounded by spaces, which keeps `<` in HTML template
# strings and `-` in identifiers or CSS out of reach.

@dataclass(frozen=True)
class Operator:
    name: str
    langs: tuple[str, ...]
    pattern: re.Pattern[str]
    replace: Any  # str or callable(match) -> str


def _op(name: str, langs: str, pattern: str, replace: Any) -> Operator:
    return Operator(name, tuple(langs.split()), re.compile(pattern), replace)


OPERATORS: tuple[Operator, ...] = (
    _op("eq-flip", "js", r"(?<= )===(?= )", "!=="),
    _op("neq-flip", "js", r"(?<= )!==(?= )", "==="),
    _op("eq-flip", "py", r"(?<= )==(?= )", "!="),
    _op("neq-flip", "py", r"(?<= )!=(?= )", "=="),
    _op("lt-to-le", "js py", r"(?<= )<(?= )", "<="),
    _op("le-to-lt", "js py", r"(?<= )<=(?= )", "<"),
    _op("gt-to-ge", "js py", r"(?<= )>(?= )", ">="),
    _op("ge-to-gt", "js py", r"(?<= )>=(?= )", ">"),
    _op("plus-to-minus", "js py", r"(?<= )\+(?= )", "-"),
    _op("minus-to-plus", "js py", r"(?<= )-(?= )", "+"),
    _op("times-to-div", "js py", r"(?<= )\*(?= )", "/"),
    _op("div-to-times", "js py", r"(?<= )/(?= )", "*"),
    _op("and-to-or", "js", r"(?<= )&&(?= )", "||"),
    _op("or-to-and", "js", r"(?<= )\|\|(?= )", "&&"),
    _op("and-to-or", "py", r"(?<= )and(?= )", "or"),
    _op("or-to-and", "py", r"(?<= )or(?= )", "and"),
    _op("true-to-false", "js", r"\btrue\b", "false"),
    _op("false-to-true", "js", r"\bfalse\b", "true"),
    _op("true-to-false", "py", r"\bTrue\b", "False"),
    _op("false-to-true", "py", r"\bFalse\b", "True"),
    _op("max-to-min", "js", r"\bMath\.max\b", "Math.min"),
    _op("min-to-max", "js", r"\bMath\.min\b", "Math.max"),
    _op("max-to-min", "py", r"(?<![\w.])max\(", "min("),
    _op("min-to-max", "py", r"(?<![\w.])min\(", "max("),
    _op("const-plus-one", "js py", r"(?<![\w.])(\d+)(?![\w.])",
        lambda m: str(int(m.group(1)) + 1)),
)

SKIP_LINE = re.compile(
    r"^\s*(//|#|\*|/\*|import\b|from\s+\S+\s+import\b|export\s*\{|\"\"\"|'''"
    r"|if __name__ == "
    # TypeScript declarations: type-only, so esbuild/Node strip them and no
    # mutant there can change behaviour.
    r"|(?:export\s+)?(?:declare\s|interface\s|type\s+\w+\s*[=<]))")


# Docstrings and block comments, which span lines and change no behaviour.
BLOCK_OPEN = {"py": re.compile(r'^\s*(?:[rbuRBU]{0,2})("""|\'\'\')'),
              "js": re.compile(r"^\s*(/\*)")}
BLOCK_CLOSE = {'"""': '"""', "'''": "'''", "/*": "*/"}


def lang_of(path: Path) -> str | None:
    # TypeScript takes the JS operators: the mutated syntax is the same.
    return {".mjs": "js", ".js": "js", ".ts": "js", ".py": "py"}.get(path.suffix)


@dataclass(frozen=True)
class Site:
    line: int      # 1-based
    col: int       # 0-based offset of the match in the line
    operator: str
    before: str    # the line as it stands
    after: str     # the line with this one mutation


def _in_string(line: str, col: int) -> bool:
    """Crude: an odd number of unescaped quotes of any kind before col."""
    head = re.sub(r"\\.", "", line[:col])
    return any(head.count(q) % 2 for q in ("'", '"', "`"))


def sites(text: str, lang: str) -> list[Site]:
    """Every place one operator applies, outside comments and string literals."""
    out = []
    in_block = None  # the closing token of a docstring or /* */ comment we are inside
    for n, line in enumerate(text.split("\n"), 1):
        if in_block:
            if in_block in line:
                in_block = None
            continue
        opener = BLOCK_OPEN[lang].match(line)
        if opener:
            close = BLOCK_CLOSE[opener.group(1)]
            if line.count(close) < (2 if close == opener.group(1) else 1):
                in_block = close
            continue
        if SKIP_LINE.match(line) or "redteam: skip" in line:
            continue
        code = line.split("//", 1)[0] if lang == "js" else line.split("  #", 1)[0]
        for op in OPERATORS:
            if lang not in op.langs:
                continue
            for m in op.pattern.finditer(code):
                if _in_string(line, m.start()):
                    continue
                rep = op.replace(m) if callable(op.replace) else op.replace
                after = line[:m.start()] + rep + line[m.end():]
                if after != line:
                    out.append(Site(n, m.start(), op.name, line, after))
    return out


def apply(text: str, site: Site) -> str:
    lines = text.split("\n")
    if lines[site.line - 1] != site.before:
        raise ValueError(f"line {site.line} no longer reads {site.before!r}")
    lines[site.line - 1] = site.after
    return "\n".join(lines)


# --------------------------------------------------------------------------
# Targets: a source file and the command that runs the suite guarding it.


def _has_pytest() -> bool:
    return importlib.util.find_spec("pytest") is not None


def suite_for(path: Path, repo: Path = REPO) -> tuple[list[str], Path] | None:
    """(argv, cwd) for the suite that guards `path`, or None if none does."""
    rel = path.relative_to(repo).as_posix()
    if rel.startswith(EXCLUDED_PREFIXES) or path.name.startswith("test_") \
            or ".test." in path.name or "/tests/" in f"/{rel}":
        return None
    if path.suffix == ".ts":
        return _ts_suite(path, repo)
    lang = lang_of(path)
    parts = rel.split("/")
    if lang == "js":
        if parts[0] == "ventures" and len(parts) >= 3:
            vdir = repo / "ventures" / parts[1]
            if any(vdir.rglob("*.test.mjs")):
                # node expands the quoted glob itself, so this reaches suites
                # kept in a subdirectory (CLAUDE.md's checklist, same shape).
                cmd = ["node", "--test", f"ventures/{parts[1]}/**/*.test.mjs"]
                contract = repo / "platform" / "ci" / "usage_contract.mjs"
                if len(parts) == 3 and path.name == "usage.mjs" and contract.is_file():
                    # CI also runs this contract over every copy (portfolio-validate,
                    # check_storage_guard.py), so a mutant it rejects is caught by
                    # the repository's tests. Measuring the venture suite alone read
                    # 43 of 152 usage.mjs mutants as escaped (2026-11-15).
                    chain = " && ".join(shlex.join(c) for c in (
                        cmd, ["node", "platform/ci/usage_contract.mjs", "ventures"]))
                    return ["sh", "-c", chain], repo
                guards = venture_guards(path, vdir, repo)
                if guards:
                    return ["node", "--test", *guards], repo
                if (app := _vitest_app(path, repo)) is not None:
                    # A plain-JS file inside a vitest app (payapps' vendored takeoff
                    # copy) that no *.test.mjs reaches: the venture glob runs the
                    # repo scripts' node tests, which never load it, so a campaign
                    # read 8 of 8 mutants as escaped in 0.2 s (red team 2026-12-03).
                    # Its guards are the app's vitest suites, or none.
                    return _vitest_suite(path, app)
                return cmd, repo
            return None
        sibling = path.with_name(path.stem + ".test.mjs")
        if sibling.is_file():
            return ["node", "--test", sibling.relative_to(repo).as_posix()], repo
        # No sibling: a directory-level suite that imports this file guards it.
        # platform/billing/ (server.mjs, client.mjs: the Paddle webhook and
        # licence code) is tested by one billing.test.mjs, so 40 platform files
        # read as unguarded and no campaign could reach them (2026-11-25).
        spec = re.compile(r"""["']\./""" + re.escape(path.name) + r"""["']""")
        importers = sorted(t.relative_to(repo).as_posix() for t in path.parent.glob("*.test.mjs")
                           if spec.search(t.read_text(encoding="utf-8", errors="replace")))
        if importers:
            return ["node", "--test", *importers], repo
        return None
    if lang == "py":
        candidates = [path.with_name(f"test_{path.name}"),
                      path.parent / "tests" / f"test_{path.name}",
                      path.parent.parent / "tests" / f"test_{path.name}"]
        for test in candidates:
            if test.is_file():
                if _has_pytest():
                    return [sys.executable, "-m", "pytest", "-q", "-x", "-p",
                            "no:cacheprovider", test.name], test.parent
                # Without pytest only unittest-style suites can run: a pytest-style
                # file (plain test_ functions) would run zero tests, pass, and make
                # every mutant read as escaped.
                if "unittest.TestCase" not in test.read_text(encoding="utf-8", errors="replace"):
                    return None
                return [sys.executable, "-m", "unittest", test.stem], test.parent
        return None
    return None


VENTURE_SCAN = (".mjs", ".js", ".cjs", ".ts", ".html")

# Per-directory indexes while a whole-tree scan runs: `targets` asks about every tracked
# file, and rebuilding a venture's (or a vitest app's) index for each one made the scan
# take over ten minutes and cost 22 of the prompts suite's 41 s (perf 2026-12-02). None
# outside such a scan, so a campaign always reads the files as they are now.
_SCAN_CACHE: dict[tuple[str, Path], Any] | None = None


@contextlib.contextmanager
def _scan_cache():
    global _SCAN_CACHE
    outer = _SCAN_CACHE
    if outer is None:
        _SCAN_CACHE = {}
    try:
        yield
    finally:
        _SCAN_CACHE = outer


# A reference to a file is its basename right after a quote or a slash and right before a
# quote, `?` or `#` (imports, readFileSync, script tags). Every such run in a text, read once,
# answers "does this text name X?" for each X by a set lookup.
REF_STOPS = "\"'`/?#"
REF_TOKEN = re.compile(r"""(?<=["'`/])([^"'`/?#]+)(?=["'`?#])""")


def _venture_refs(vdir: Path) -> tuple[list[Path], dict[str, set[Path]], dict[Path, str]]:
    """(files, {referenced name: files naming it}, {file: text}) for one venture."""
    if _SCAN_CACHE is not None and ("venture", vdir) in _SCAN_CACHE:
        return _SCAN_CACHE[("venture", vdir)]
    files = [f for f in vdir.rglob("*") if f.suffix in VENTURE_SCAN and f.is_file()
             and "node_modules" not in f.parts]
    texts = {f: f.read_text(encoding="utf-8", errors="replace") for f in files}
    named: dict[str, set[Path]] = {}
    for f, text in texts.items():
        for token in set(REF_TOKEN.findall(text)):
            named.setdefault(token, set()).add(f)
    out = (files, named, texts)
    if _SCAN_CACHE is not None:
        _SCAN_CACHE[("venture", vdir)] = out
    return out


def venture_guards(path: Path, vdir: Path, repo: Path = REPO) -> list[str]:
    """The venture's *.test.mjs files that reach `path`, directly or through other files.

    The whole-venture glob made every file of a large plain-JS venture read as ">20s (too
    slow)" (residential-takeoff: 168 suites, all 111 files ruled out, 2026-11-29 friction), so
    the bet with construction priority could not be campaigned. A test that never references
    the file, nor any file that does, cannot catch its mutant, so the narrower suite measures
    the same thing. References are read loosely (the basename in quotes or after a slash:
    imports, readFileSync, script tags), which over-includes rather than misses; an empty
    result, or one that is every suite anyway, falls back to the glob.
    """
    files, named, texts = _venture_refs(vdir)
    tests = {f for f in files if f.name.endswith(".test.mjs")}
    reached, frontier, hit = {path}, [path], set()
    while frontier:
        name = frontier.pop().name
        if any(c in REF_STOPS for c in name):
            ref = re.compile(r"""["'`/]""" + re.escape(name) + r"""["'`?#]""")
            naming = {f for f, text in texts.items() if ref.search(text)}
        else:
            naming = named.get(name, set())
        for f in naming:
            if f in reached:
                continue
            reached.add(f)
            if f in tests:
                hit.add(f)
            else:
                frontier.append(f)
    if not hit or hit == tests:
        return []
    return sorted(t.relative_to(repo).as_posix() for t in hit)


NODE_TS_TEST = re.compile(
    r'node(?:\s+--[\w-]+(?:=[\w-]+)?)*\s+--test(?:\s+--[\w-]+(?:=[\w-]+)?)*'
    r'(?:\s+"?[\w./*{},-]+\.ts"?)+')


def _ts_suite(path: Path, repo: Path) -> tuple[list[str], Path] | None:
    """The nearest package.json's `test` script, when it is a plain `node --test`
    over .ts files (Node 22.18+ strips types, so it needs no install).

    The paid bets moved into ventures/ on 2026-11-27 (payapps, jobshop-quote,
    seller-books) are pnpm workspaces in TypeScript, and two red-team runs that
    day found no file of theirs among the targets. Their packages (lien
    waivers, billing, qbo-sync, cad-features) test with `node --test`; the apps
    test with vitest: `_vitest_suite` reaches them once `pnpm install` has run."""
    rel = path.relative_to(repo).as_posix()
    if path.name.endswith(".d.ts") or "/test/" in f"/{rel}":
        return None
    d = path.parent
    while d != repo and repo in d.parents:
        pkg = d / "package.json"
        if pkg.is_file():
            try:
                script = json.loads(pkg.read_text(encoding="utf-8")).get("scripts", {}).get("test", "")
            except (ValueError, AttributeError):
                return None
            # Only a plain `node [--flags] --test <globs>.ts`, run as argv with no
            # shell: a package.json in the tree must not be able to run anything else.
            if isinstance(script, str) and NODE_TS_TEST.fullmatch(script.strip()):
                return shlex.split(script), d
            return _vitest_suite(path, d)
        d = d.parent
    return None


VITEST_UNIT_CONFIG = "vitest.unit.config.ts"
VITEST_WORKER_CONFIG = "vitest.worker.config.ts"


def _vitest_app(path: Path, repo: Path) -> Path | None:
    """The directory of the nearest package.json above `path` when it has a vitest unit config."""
    d = path.parent
    while d != repo and repo in d.parents:
        if (d / "package.json").is_file():
            return d if (d / VITEST_UNIT_CONFIG).is_file() else None
        d = d.parent
    return None


def _vitest_suite(path: Path, app: Path) -> tuple[list[str], Path] | None:
    """The unit suites that import `path` under the app's unit vitest config, once its
    dependencies are installed (`node_modules/.bin/vitest` exists).

    The paid bets' apps (jobshop-quote, payapps, seller-books) test with vitest,
    so their pricing, page-count and quoting code was out of every campaign's
    reach (2026-11-28: a PDF sent as application/x-pdf counted as zero drawing
    pages in jobshop-quote's src/shared/upload-pages.ts, and nothing could
    measure the suite that guards it). The argv is fixed: the installed vitest
    binary, the app's unit config and the test files, with no shell."""
    vitest = app / "node_modules" / ".bin" / "vitest"
    if not (vitest.is_file() and (app / VITEST_UNIT_CONFIG).is_file()):
        return None
    guards, config = vitest_guards(path, app), VITEST_UNIT_CONFIG
    if not guards and (app / VITEST_WORKER_CONFIG).is_file():
        # A Worker service (payapps' digest.ts, say) is tested only by the Workers-pool
        # suites that import it: with no unit importer, those are its guards. Before
        # 2026-12-06 such a file was scored on an unrelated unit suite (see `_specifiers`)
        # and read 0 of 10 caught, or was out of every campaign's reach.
        guards, config = vitest_guards(path, app, worker=True), VITEST_WORKER_CONFIG
    if not guards:
        return None
    return ([str(vitest), "run", "--config", config,
             *(t.relative_to(app).as_posix() for t in guards)], app)


# `"@shared": fileURLToPath(new URL("./src/shared", import.meta.url))` in an app's aliases.ts.
ALIAS_DIR = re.compile(r"""["'](@[\w-]+)["']\s*:\s*fileURLToPath\(\s*new URL\(\s*["']\./([\w./-]+)["']""")
# A module specifier: any string literal that starts with ./, ../ or @ (an import, a
# re-export, a dynamic import or a vi.mock path; extra matches only add a suite to run).
SPECIFIER = re.compile(r"""["']((?:\.{1,2}/|@)[^"'\s]+|\.{1,2})["']""")
TS_EXT = re.compile(r"\.(?:[cm]?[jt]sx?)$")
# `new URL("../worker/", import.meta.url)`: a path a test reads files from, not a module it loads.
FILE_URL = re.compile(r"""new\s+URL\(\s*["'][^"']*["']""")
# `export * from "./x"`, `export * as n from "./x"` or `export {\n a,\n b,\n} from "./x"`.
REEXPORT = re.compile(r"""\bexport\s*(?:type\s*)?(?:\*(?:\s*as\s+\w+)?|\{[^}]*\})\s*from\s*["']([^"']+)["']""")


def _specifiers(text: str) -> set[str]:
    """The module specifiers in `text`, leaving out `new URL(...)` file paths: payapps'
    attachments.test.ts reads src/worker/ with `new URL("../worker/")`, which resolved
    to the Worker entry src/worker/index.ts and so "guarded" every Worker file it
    imports; a campaign on digest.ts ran that suite alone and scored 0 of 10
    (red team 2026-12-06)."""
    return set(SPECIFIER.findall(FILE_URL.sub("", text)))


def _app_guard_index(app: Path, worker: bool = False) -> tuple[list[tuple[Path, frozenset[str]]], list[tuple[str, frozenset[str]]]]:
    """Each unit test file of `app` in scan order (with `worker`, each Workers-pool one:
    test/worker/** and src/**/*.worker.test.ts), with every path its specifiers
    resolve to (as resolved, with the script extension dropped, and as a directory's
    index), and the same for each barrel (src/**/index.ts), keyed by its own path."""
    cache_key = ("vitest-worker" if worker else "vitest", app)
    if _SCAN_CACHE is not None and cache_key in _SCAN_CACHE:
        return _SCAN_CACHE[cache_key]
    aliases: dict[str, Path] = {}
    try:
        text = (app / "aliases.ts").read_text(encoding="utf-8", errors="replace")
        aliases = {name: (app / rel).resolve() for name, rel in ALIAS_DIR.findall(text)}
    except OSError:
        pass

    def resolved(test: Path, spec: str) -> str | None:
        if spec.startswith("."):
            return (test.parent / spec).resolve().as_posix()
        name, _, rest = spec.partition("/")
        if name not in aliases or not rest:
            return None
        return (aliases[name] / rest).resolve().as_posix()

    index: list[tuple[Path, frozenset[str]]] = []
    for root in (("test/worker", "src") if worker else ("src", "test/unit")):
        for t in sorted((app / root).rglob("*.test.ts*")):
            if t.suffix not in (".ts", ".tsx") or "node_modules" in t.parts:
                continue
            is_worker = t.name.endswith(".worker.test.ts") or root == "test/worker"
            if is_worker != worker:
                continue
            body = t.read_text(encoding="utf-8", errors="replace")
            keys: set[str] = set()
            for spec in _specifiers(body):
                if (got := resolved(t, spec)) is not None:
                    # `from "."` or `from "./sov-import"` is the directory's index.ts.
                    keys.update((got, TS_EXT.sub("", got), f"{got}/index"))
            index.append((t, frozenset(keys)))
    # Barrels (src/**/index.ts) with the same keys, so a test that imports one
    # guards whatever it re-exports.
    barrels: list[tuple[str, frozenset[str]]] = []
    src_root = app / "src"
    for b in sorted(src_root.rglob("index.ts")) if src_root.is_dir() else []:
        if "node_modules" in b.parts:
            continue
        keys = set()
        for spec in _specifiers(b.read_text(encoding="utf-8", errors="replace")):
            if (got := resolved(b, spec)) is not None:
                keys.update((got, TS_EXT.sub("", got), f"{got}/index"))
        barrels.append((TS_EXT.sub("", b.resolve().as_posix()), frozenset(keys)))
    # Any other source module that re-exports (`export {...} from "./x"`, `export *
    # from`) is a barrel for what it re-exports, not for what it merely imports.
    for f in sorted(src_root.rglob("*.ts*")) if src_root.is_dir() else []:
        if f.suffix not in (".ts", ".tsx") or f.name == "index.ts" \
                or ".test." in f.name or "node_modules" in f.parts:
            continue
        found = REEXPORT.findall(f.read_text(encoding="utf-8", errors="replace"))
        keys = set()
        for spec in set(found):
            if (got := resolved(f, spec)) is not None:
                keys.update((got, TS_EXT.sub("", got), f"{got}/index"))
        if keys:
            barrels.append((TS_EXT.sub("", f.resolve().as_posix()), frozenset(keys)))
    out = (index, barrels)
    if _SCAN_CACHE is not None:
        _SCAN_CACHE[cache_key] = out
    return out


def vitest_guards(path: Path, app: Path, worker: bool = False) -> list[Path]:
    """Unit test files (the sibling first) that import `path`, by relative path or alias.

    Running only the sibling `<name>.test.ts` read caught mutants as escaped twice:
    payapps' state-bond.test.ts guards lien-deadline.ts from the same directory
    (red team 2026-11-29), and test/unit/plan-features.test.ts guards
    src/shared/plans.ts through `@shared/plans`: a campaign on plans.ts ran 4 of its
    tests and scored 0 of 8 (red team 2026-11-29, later). So every file in the unit
    config's usual include (src/**, test/unit/**) whose specifiers resolve to `path`
    runs, whatever directory it sits in. So does one that imports a module re-exporting
    `path` (`export {...} from "./pay-dates"` in payapps' cash-report.ts, through any
    chain of re-exports): its cash-report.test.ts caught 3 mutants of pay-dates.ts that
    a campaign running only pay-dates.test.ts read as escaped (red team 2026-12-02)."""
    # A test that imports a barrel (`from "."`, an index.ts that re-exports the
    # file) guards the file too: payapps' sov-import tests all import from ".",
    # so a campaign on schedule.ts ran 3 of its 8 suites and scored 38% when the
    # rest catch most of what escaped (red team 2026-12-02). Barrels count to
    # any depth: an index.ts that re-exports an index.ts that re-exports the file.
    index, barrels = _app_guard_index(app, worker)
    me = TS_EXT.sub("", path.resolve().as_posix())
    wants = {me}
    grew = True
    while grew:
        grew = False
        for key, keys in barrels:
            if key not in wants and key != me and keys & wants:
                wants.add(key)
                grew = True
    sibling = path.with_name(path.stem + (".worker.test.ts" if worker else ".test.ts"))
    found = [t for t, keys in index if t != sibling and keys & wants]
    return ([sibling] if sibling.is_file() else []) + found


def vitest_gap(path: Path, repo: Path = REPO) -> Path | None:
    """The app directory when `path` would be a vitest target but the app's
    dependencies are not installed, so `targets` can say why it lists nothing
    there (doc_friction 2026-11-28: `targets --under ventures/payapps/apps/payapps/src/shared`
    printed 0 with no hint that `pnpm install` was the missing step)."""
    if path.suffix != ".ts" or path.name.endswith(".d.ts") or ".test." in path.name:
        return None
    d = _vitest_app(path, repo)
    if d is not None and not (d / "node_modules" / ".bin" / "vitest").is_file() \
            and vitest_guards(path, d):
        return d
    return None


def _tracked_under(repo: Path, under: str | None) -> list[str]:
    tracked = subprocess.run(["git", "ls-files", "*.mjs", "*.js", "*.ts", "*.py"], cwd=repo,
                             capture_output=True, text=True, check=True).stdout.split()
    under = under.strip("/") if under else ""
    prefix = under + "/" if under else ""
    if under and not (repo / under).exists():
        prefix = under
    return [rel for rel in tracked if rel.startswith(prefix) or rel == under]


def uninstalled_apps(repo: Path = REPO, under: str | None = None) -> dict[Path, int]:
    """{app dir: files out of reach} for vitest apps under `under` with no node_modules."""
    gaps: dict[Path, int] = {}
    with _scan_cache():
        for rel in _tracked_under(repo, under):
            path = repo / rel
            if path.is_file() and (app := vitest_gap(path, repo)) is not None:
                gaps[app] = gaps.get(app, 0) + 1
    return gaps


def list_targets(repo: Path = REPO, under: str | None = None) -> list[Path]:
    """Guarded files; `under` keeps those below a repo-relative directory, or that one
    file when it names a file (doc_friction 2026-11-25: a file path printed 0 targets).
    A path that is neither is read as a name prefix, so `ventures/x/salestax` lists
    salestax-rules.mjs and salestaxreturn.mjs (three doc_friction reports, 2026-11-25/26)."""
    out = []
    with _scan_cache():
        for rel in _tracked_under(repo, under):
            path = repo / rel
            if path.is_file() and suite_for(path, repo) is not None:
                out.append(path)
    return out


def sibling_copies(path: Path, repo: Path = REPO) -> list[Path]:
    """The same file in other ventures' copies of a shared package.

    `ventures/<v>/packages/<pkg>/` is copied into several products (billing in five), and
    check_shared_package_drift.py / check_billing_copies.py fail a PR whose fix reaches one
    copy only (doc_friction 2026-11-28, two red-team runs: nothing said so before the fix).
    """
    parts = path.resolve().relative_to(repo).parts
    if len(parts) < 5 or parts[0] != "ventures" or parts[2] != "packages":
        return []
    rest = Path(*parts[3:])
    return sorted(c for c in (repo / "ventures").glob(f"*/packages/{rest.as_posix()}")
                  if c.is_file() and c.resolve() != path.resolve())


def sibling_note(path: Path, repo: Path = REPO) -> str | None:
    sibs = sibling_copies(path, repo)
    if not sibs:
        return None
    names = ", ".join(s.relative_to(repo).parts[1] for s in sibs)
    pkg = path.resolve().relative_to(repo).parts[3]
    check = ("platform/ci/check_billing_copies.py and check_shared_package_drift.py"
             if pkg == "billing" else "platform/ci/check_shared_package_drift.py")
    return (f"note: this file is one copy of a shared package; {len(sibs)} sibling cop"
            f"{'y' if len(sibs) == 1 else 'ies'} ({names}). Port a fix or a new test to every "
            f"copy, or the PR goes red ({check}).")


# --------------------------------------------------------------------------
# Running


def run_suite(cmd: list[str], cwd: Path, timeout: int = TIMEOUT_SECONDS,
              output: list[str] | None = None) -> tuple[bool, float]:
    """(passed, seconds). A timeout counts as a failure: the suite noticed.

    With `output`, the suite's stdout and stderr are appended to it as text.
    """
    start = time.monotonic()
    try:
        # No .pyc written: a same-size mutant's pyc (mtime+size match) would
        # keep serving the mutant after the file is restored.
        env = {**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
        # Its own process group, so a timeout kills the suite's children too: a
        # looping mutant's per-file `node --test` child used to outlive its parent
        # and spin into later mutants, timing them out as "caught" (2026-11-14).
        proc = subprocess.Popen(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                env=env, start_new_session=True)
        try:
            out, err = proc.communicate(timeout=timeout)
            passed = proc.returncode == 0
            if output is not None:
                output.append(out.decode("utf-8", "replace") + err.decode("utf-8", "replace"))
        except subprocess.TimeoutExpired:
            passed = False
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            proc.communicate()
    except OSError:
        passed = False
    return passed, round(time.monotonic() - start, 1)


# How each runner reports skipped tests: node --test "# skipped 3" (TAP) or
# "ℹ skipped 3" (the spec reporter, which CI gets), pytest
# "2 passed, 3 skipped", unittest "OK (skipped=3)".
_SKIPPED = (
    re.compile(r"^(?:#|\u2139) skipped (\d+)\s*$", re.M),
    re.compile(r"\b(\d+) skipped\b"),
    re.compile(r"\bskipped=(\d+)\b"),
)


def skipped_tests(output: str) -> int:
    """Tests a suite's output says it skipped (the largest count any runner line gives).

    A skipped test catches no mutant, so a campaign over a suite that skips
    tests here (missing optional dependencies, 2026-11-27: einvoice-preflight's
    Peppol readiness tests skip without slimdom and fontoxpath, which CI
    installs) measures a lower catch rate than CI would.
    """
    counts = [int(n) for rx in _SKIPPED for n in rx.findall(output)]
    return max(counts, default=0)


def mutated_before(runs: Path | None = None) -> set[str]:
    """Repo-relative files an earlier campaign in any run record already mutated.

    `--fresh` drops them, so a run can aim at code no campaign has measured
    (doc_friction 2026-11-25: finding a product's never-mutated files took a
    hand grep over prompts/runs/*.json).
    """
    runs = runs or REPO / "prompts" / "runs"
    seen: set[str] = set()
    for path in runs.glob("*.json"):
        try:
            rec = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        rt = rec.get("redteam") if isinstance(rec, dict) else None
        camps = rt.get("campaigns") if isinstance(rt, dict) else None
        for camp in camps if isinstance(camps, list) else []:
            if isinstance(camp, dict) and isinstance(camp.get("target"), str):
                seen.add(camp["target"])
    return seen


def drop_mutated(targets: list[Path], seen: set[str], repo: Path = REPO) -> list[Path]:
    return [t for t in targets if t.relative_to(repo).as_posix() not in seen]


def draw_fast_target(pool: list[Path], seed: int, probe: int = PROBE_SECONDS,
                     tries: int = 6) -> Path:
    """The seeded random draw, redrawn (up to `tries`) past suites slower than `probe`
    seconds: a campaign runs the suite once per mutant, so a slow suite wastes the run."""
    rng = random.Random(seed)
    for _ in range(tries):
        target = rng.choice(pool)
        suite = suite_for(target) if probe else None
        if suite is None:
            return target
        _, secs = run_suite(*suite, probe)
        if secs < probe:
            return target
        print(f"skipping {target.relative_to(REPO)}: suite slower than {probe}s",
              file=sys.stderr)
    return target


def _commit(repo: Path) -> str | None:
    proc = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=repo,
                          capture_output=True, text=True)
    return proc.stdout.strip() or None


def _dirty(path: Path, repo: Path) -> bool:
    proc = subprocess.run(["git", "status", "--porcelain", "--", str(path)], cwd=repo,
                          capture_output=True, text=True)
    return bool(proc.stdout.strip())


def _backup_path(target: Path, repo: Path) -> Path:
    return repo / ".redteam" / "backup" / target.relative_to(repo).as_posix().replace("/", "__")


def _mutate(target: Path, original: bytes, mutated: str, repo: Path) -> None:
    """Keep the original on disk before the mutant is written, so a hard kill is recoverable."""
    bk = _backup_path(target, repo)
    bk.parent.mkdir(parents=True, exist_ok=True)
    (bk.parent / (bk.name + ".path")).write_text(target.relative_to(repo).as_posix())
    bk.write_bytes(original)
    target.write_text(mutated)


def _restored(target: Path, original: bytes, repo: Path) -> None:
    target.write_bytes(original)
    bk = _backup_path(target, repo)
    bk.unlink(missing_ok=True)
    (bk.parent / (bk.name + ".path")).unlink(missing_ok=True)


def recover(repo: Path = REPO) -> list[str]:
    """Put back every file a killed run left mutated; return their paths."""
    d = repo / ".redteam" / "backup"
    fixed = []
    for marker in sorted(d.glob("*.path")) if d.is_dir() else []:
        rel = marker.read_text().strip()
        bk = marker.with_suffix("")
        if bk.is_file():
            (repo / rel).write_bytes(bk.read_bytes())
            bk.unlink()
            fixed.append(rel)
        marker.unlink()
    return fixed


def _on_term(*_: Any) -> None:
    sys.exit(143)


def _merge_base(repo: Path, base: str) -> str:
    proc = subprocess.run(["git", "merge-base", "HEAD", base], cwd=repo,
                          capture_output=True, text=True)
    if proc.returncode != 0 or not proc.stdout.strip():
        raise SystemExit(f"--changed: no merge base between HEAD and {base}; fetch it first "
                         f"(`python3 platform/ci/fetch_ref.py main`) or pass --base")
    return proc.stdout.strip()


def added_lines(path: Path, base: str, repo: Path = REPO) -> set[int]:
    """1-based line numbers of `path` that the branch added or changed since `base`."""
    diff = subprocess.run(["git", "diff", "-U0", base, "HEAD", "--",
                           path.relative_to(repo).as_posix()],
                          cwd=repo, capture_output=True, text=True, check=True).stdout
    lines: set[int] = set()
    for m in re.finditer(r"^@@ -\S+ \+(\d+)(?:,(\d+))? @@", diff, re.M):
        start, count = int(m.group(1)), int(m.group(2) or 1)
        lines.update(range(start, start + count))
    return lines


def changed_targets(repo: Path = REPO, base: str = "origin/main") -> list[tuple[Path, set[int]]]:
    """Guarded source files this branch changed since its merge base with `base`, each with
    the lines it added, most mutable added lines first.

    P133: 103 of 158 quality audits found a seeded bug in core logic that the subject's own
    tests missed. The playbook asked authors to seed one by hand before merge, which needs
    them to pick the text to change; this aims the campaign at the code the branch wrote."""
    mb = _merge_base(repo, base)
    names = subprocess.run(["git", "diff", "--name-only", "--diff-filter=AM", mb, "HEAD"],
                           cwd=repo, capture_output=True, text=True, check=True).stdout.split()
    ranked = []
    with _scan_cache():
        for rel in names:
            path = repo / rel
            lang = lang_of(path)
            if lang is None or not path.is_file() or suite_for(path, repo) is None:
                continue
            lines = added_lines(path, mb, repo)
            n = sum(1 for s in sites(path.read_text(errors="replace"), lang) if s.line in lines)
            if n:
                ranked.append((n, rel, path, lines))
    ranked.sort(key=lambda r: (-r[0], r[1]))
    return [(path, lines) for _, _, path, lines in ranked]


def campaign(target: Path, mutants: int, seed: int, repo: Path = REPO,
             timeout: int = TIMEOUT_SECONDS, lines: set[int] | None = None) -> dict[str, Any]:
    """`lines`, when given, keeps mutants on those 1-based lines (the branch's own code)."""
    found = suite_for(target, repo)
    if found is None:
        raise SystemExit(f"{target}: no suite guards this file; pick another target")
    cmd, cwd = found
    if _dirty(target, repo):
        raise SystemExit(f"{target}: has uncommitted changes; commit or stash them first")
    lang = lang_of(target)
    assert lang is not None
    original = target.read_bytes()
    text = original.decode()

    base_output: list[str] = []
    ok, base_seconds = run_suite(cmd, cwd, timeout, output=base_output)
    base_skipped = skipped_tests("".join(base_output))
    if not ok and base_seconds >= timeout:
        raise SystemExit(f"baseline timed out after {timeout}s: `{' '.join(cmd)}` may be slow, "
                         "not red. Re-run with a larger --timeout before calling it a defect.")
    if not ok:
        raise SystemExit(f"baseline is red: `{' '.join(cmd)}` fails on the unmutated tree. "
                         "That is a real defect: fix it (blue team) before measuring.")

    pool = sites(text, lang)
    if lines is not None:
        pool = [s for s in pool if s.line in lines]
    n = min(mutants, len(pool))
    print(f"baseline green in {base_seconds}s; {n} mutants will take about "
          f"{round(base_seconds * n / 60, 1)} min. If a slow suite makes you kill this, "
          "run `git status` afterwards: a suite may rewrite tracked files outside the target.",
          file=sys.stderr)
    if base_skipped:
        print(f"warning: the baseline skipped {base_skipped} test(s). Skipped tests catch no "
              "mutant, so an escape here may be caught in CI; install what they need (the "
              "skip reason says) or check each escape against the skipped tests before "
              "calling it a gap.", file=sys.stderr)
    if base_seconds * n > FOREGROUND_SECONDS:
        print(f"WARNING: about {round(base_seconds * n)} s in all, past the ~600 s foreground "
              f"tool limit. Run it in the background, or use --mutants "
              f"{max(1, int(FOREGROUND_SECONDS // max(base_seconds, 1)))}. A later `rerun` of "
              "the escapes costs the same per mutant.", file=sys.stderr)
    rng = random.Random(seed)
    chosen = sorted(rng.sample(pool, min(mutants, len(pool))), key=lambda s: (s.line, s.col))
    results = []
    # A tool-timeout kill is SIGTERM, which skips `finally` unless it raises.
    old_term = signal.signal(signal.SIGTERM, _on_term)
    try:
        for i, site in enumerate(chosen, 1):
            _mutate(target, original, apply(text, site), repo)
            passed, seconds = run_suite(cmd, cwd, timeout)
            _restored(target, original, repo)
            results.append({
                "file": target.relative_to(repo).as_posix(), "line": site.line,
                "col": site.col, "operator": site.operator,
                "before": site.before.strip(), "after": site.after.strip(),
                "line_text": site.before, "caught": not passed, "seconds": seconds,
                "triage": None, "caught_after_fix": None, "note": "",
            })
            print(f"  [{i}/{len(chosen)}] line {site.line} {site.operator}: "
                  f"{'caught' if not passed else 'ESCAPED'} ({seconds}s)", file=sys.stderr)
    finally:
        signal.signal(signal.SIGTERM, old_term)
        _restored(target, original, repo)
    if target.read_bytes() != original:
        raise SystemExit(f"{target}: could not restore the original; check `git diff`")
    return {
        "target": target.relative_to(repo).as_posix(),
        "test": " ".join(cmd) + (f"  (in {cwd.relative_to(repo).as_posix() or '.'})"),
        "seed": seed, "commit": _commit(repo), "sites": len(pool),
        **({"lines": "added by this branch"} if lines is not None else {}),
        "baseline_seconds": base_seconds, "baseline_skipped": base_skipped, "mutants": results,
    }


def _rerun_note(m: dict[str, Any], why: str | None) -> None:
    """Set the mutant's one `[rerun: ...]` tag (or drop it, with None), keeping the rest of its note.

    Each rerun used to append its tag, so two reruns on a red suite doubled the text and the
    note had to be cleaned by hand (doc_friction 2026-11-26). A later rerun that runs the
    mutant drops the stale tag, since it no longer describes the record.
    """
    base = _RERUN_TAG.sub("", m.get("note") or "").rstrip()
    m["note"] = f"{base} [rerun: {why}]".lstrip() if why else base


_RERUN_TAG = re.compile(r"\s*\[rerun: [^\]]*\]")


def rerun(record_path: Path, repo: Path = REPO, timeout: int = TIMEOUT_SECONDS) -> dict[str, Any]:
    """Re-apply every escaped, non-equivalent mutant and set `caught_after_fix`."""
    rec = json.loads(record_path.read_text())
    # Same SIGTERM guard as `campaign`: this loop runs a suite per escape, and a
    # tool-timeout kill here once left a mutant in the file (2026-11-03).
    old_term = signal.signal(signal.SIGTERM, _on_term)
    try:
        _rerun_campaigns(rec, repo, timeout)
    finally:
        signal.signal(signal.SIGTERM, old_term)
    record_path.write_text(json.dumps(rec, indent=2) + "\n")
    return rec


def _rerun_campaigns(rec: dict[str, Any], repo: Path, timeout: int) -> None:
    # A suite that is red without the mutant fails with it too, which proves
    # nothing (2026-11-10): run each suite clean once and skip its mutants if red.
    clean: dict[tuple[str, ...], bool] = {}
    for camp in (rec.get("redteam") or {}).get("campaigns", []):
        for m in camp["mutants"]:
            if m["caught"] or m.get("triage") == "equivalent":
                continue
            target = repo / m["file"]
            found = suite_for(target, repo)
            if found is None or not target.is_file():
                m["caught_after_fix"] = None
                _rerun_note(m, "target or suite gone")
                continue
            key = (str(found[1]), *found[0])
            if key not in clean:
                clean[key] = run_suite(*found, timeout=timeout)[0]
            if not clean[key]:
                m["caught_after_fix"] = None
                _rerun_note(m, "suite is red without the mutant; fix it first")
                continue
            original = target.read_bytes()
            lines = original.decode().split("\n")
            # The blue team may have edited the file, so find the line by its
            # text, nearest the original line number.
            hits = [i for i, l in enumerate(lines, 1) if l == m["line_text"]]
            col, moved = m["col"], None
            if not hits:
                # A fix that wraps the line in a try block or moves it into a helper
                # re-indents it (four red-team records, 2026-11-25 to 26, triaged
                # those by hand). One line with the same text, indentation aside, is
                # that line; the column shifts by the change in indentation.
                text = m["line_text"].strip()
                same = [i for i, l in enumerate(lines, 1) if l.strip() == text] if text else []
                if len(same) != 1:
                    m["caught_after_fix"] = None
                    _rerun_note(m, "line changed; triage by hand" + (
                        f" ({len(same)} lines match it ignoring indentation)" if same else ""))
                    continue
                hits = same
                indent = lambda s: len(s) - len(s.lstrip())  # noqa: E731
                col += indent(lines[same[0] - 1]) - indent(m["line_text"])
                moved = same[0]
            line = min(hits, key=lambda i: abs(i - m["line"]))
            site = next((s for s in sites(original.decode(), lang_of(target) or "")
                         if s.line == line and s.col == col
                         and s.operator == m["operator"]), None)
            if site is None:
                m["caught_after_fix"] = None
                _rerun_note(m, "mutation no longer applies")
                continue
            try:
                _mutate(target, original, apply(original.decode(), site), repo)
                passed, _ = run_suite(*found, timeout=timeout)
            finally:
                _restored(target, original, repo)
            m["caught_after_fix"] = not passed
            _rerun_note(m, f"re-indented line found at {moved}" if moved else None)


def rerun_pending(rec: dict[str, Any]) -> list[str]:
    """One line per escaped mutant `rerun` could not settle (`caught_after_fix`
    still null), with its reason, so a `line changed` is not lost inside the
    record: the tally alone hid them (two red-team runs' doc friction,
    2026-11-28 to 30, prompts/redteam/prompt-0.md)."""
    out = []
    for camp in (rec.get("redteam") or {}).get("campaigns", []):
        for m in camp.get("mutants", []):
            if m.get("caught") or m.get("triage") == "equivalent":
                continue
            if m.get("caught_after_fix") is not None:
                continue
            why = _RERUN_TAG.search(m.get("note") or "")
            reason = why.group(0).strip()[len("[rerun: "):-1] if why else "not re-run"
            out.append(f"{m.get('file')}:{m.get('line')} {m.get('operator')}: {reason}")
    return out


# --------------------------------------------------------------------------
# Tally: the rates, derived from the mutants and never typed in.


def tally(records: list[dict[str, Any]]) -> dict[str, Any]:
    seeded = caught = equivalent = fixed = untriaged = 0
    defects = patched = 0
    runs = 0
    for rec in records:
        rt = rec.get("redteam")
        if not isinstance(rt, dict):
            continue
        runs += 1
        for camp in rt.get("campaigns", []):
            for m in camp.get("mutants", []):
                seeded += 1
                if m.get("caught"):
                    caught += 1
                elif m.get("triage") == "equivalent":
                    equivalent += 1
                else:
                    if m.get("caught_after_fix") is True:
                        fixed += 1
                    if m.get("triage") not in ("gap", "equivalent"):
                        untriaged += 1
        for d in rt.get("real_defects", []):
            defects += 1
            patched += bool(d.get("patched"))
    effective = seeded - equivalent
    return {
        "redteam_runs": runs,
        "seeded": seeded,
        "caught": caught,
        "escaped": effective - caught,
        "equivalent": equivalent,
        "untriaged": untriaged,
        "catch_rate": round(caught / effective, 3) if effective else None,
        "catch_rate_after_fix": round((caught + fixed) / effective, 3) if effective else None,
        "real_defects": defects,
        "real_defects_patched": patched,
        "defects_per_run": round(defects / runs, 2) if runs else None,
    }


def open_defects(records: list[tuple[str, dict[str, Any]]],
                 blocked: bool = False) -> list[dict[str, Any]]:
    """Real defects still `patched: false`, oldest record first. A later run
    that fixes one sets `patched: true` and `patched_in` (its PR) on the entry
    in the record that found it, so the list only ever shrinks by a fix.

    An entry whose fix waits on something a red-team run cannot do (an eval
    set that does not exist yet, say) carries `blocked: "<what it needs>"`.
    Those are left out unless `blocked` is true, when only they are listed,
    so step 0 stops re-reading them every run (eight runs, 2026-11-25..26)."""
    out = []
    for name, rec in sorted(records, key=lambda r: r[0]):
        rt = rec.get("redteam")
        if not isinstance(rt, dict):
            continue
        for i, d in enumerate(rt.get("real_defects", [])):
            if not isinstance(d, dict) or d.get("patched"):
                continue
            why = d.get("blocked")
            if bool(isinstance(why, str) and why.strip()) != blocked:
                continue
            row = {"record": name, "index": i, "file": d.get("file"), "issue": d.get("issue")}
            if blocked:
                row["blocked"] = why.strip()
            out.append(row)
    return out


def campaign_summary(camp: dict[str, Any], rec: dict[str, Any] | None = None) -> list[str]:
    """Labelled lines printed after a campaign: this campaign's counts, one line per
    escape, then the whole record's counts when a record was given.

    The bare tally JSON printed here covered only the campaign just run but carried no
    label, so three red-team runs (2026-11-30 to 12-01, friction_rank.py) read it as the
    record's total, and each read the escape list out of the record by hand."""
    t = tally([{"redteam": {"campaigns": [camp]}}])
    rate = "n/a" if t["catch_rate"] is None else f"{t['catch_rate']:.0%}"
    out = [f"this campaign ({camp.get('target')}): {t['seeded']} seeded, {t['caught']} caught, "
           f"{t['escaped']} escaped, catch rate {rate}"]
    for m in camp.get("mutants", []):
        if not m.get("caught"):
            out.append(f"  ESCAPED {m.get('file')}:{m.get('line')} {m.get('operator')}: "
                       f"{m.get('before')}  ->  {m.get('after')}")
    if rec is not None:
        camps = (rec.get("redteam") or {}).get("campaigns", [])
        r = tally([rec])
        rate = "n/a" if r["catch_rate"] is None else f"{r['catch_rate']:.0%}"
        out.append(f"whole record ({len(camps)} campaign(s)): {r['seeded']} seeded, {r['caught']} caught, "
                   f"{r['escaped']} escaped, {r['untriaged']} untriaged, catch rate {rate}")
    return out


def save_campaign(camp: dict[str, Any], repo: Path = REPO) -> Path:
    """Write a campaign nobody asked to record, in record shape so `rerun` and `attach` take it."""
    path = repo / ".redteam" / f"campaign-{camp['seed']}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"redteam": {"campaigns": [camp], "real_defects": []}}, indent=2) + "\n")
    return path


def attach(saved: Path, record_path: Path) -> int:
    camps = (json.loads(saved.read_text()).get("redteam") or {}).get("campaigns", [])
    for camp in camps:
        add_to_record(record_path, camp)
    return len(camps)


def add_to_record(record_path: Path, camp: dict[str, Any]) -> None:
    rec = json.loads(record_path.read_text())
    rt = rec.get("redteam") or {}
    rt.setdefault("campaigns", []).append(camp)
    rt.setdefault("real_defects", [])
    rec["redteam"] = rt
    record_path.write_text(json.dumps(rec, indent=2) + "\n")


# --------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("targets", help="files a suite guards, sampled")
    p.add_argument("--limit", type=int, default=20)
    p.add_argument("--seed", type=int)
    # --target is an alias: the prompt says to check a --target file with `targets --probe`
    # first, and runs passed `targets --target <file>` and got a usage error (2026-11-30).
    p.add_argument("--under", "--target", dest="under",
                   help="only files below this directory, e.g. platform or "
                   "ventures/<slug> for one product, one file, or a name prefix "
                   "(ventures/<slug>/salestax); --target <file> is the same")
    p.add_argument("--fresh", action="store_true",
                   help="skip files an earlier run record's campaign already mutated")
    p.add_argument("--probe", type=int, metavar="SECONDS",
                   help="time each listed target's suite (cached per suite), giving up after "
                   "SECONDS, so a campaign is not started on a suite too slow to run")
    p = sub.add_parser("campaign", help="seed mutants into one file and run its suite")
    p.add_argument("--target", help="file to mutate; default a random guarded file")
    p.add_argument("--under", help="draw the random file from below this directory, "
                   "e.g. platform (3,500 of 3,670 guarded files are ventures)")
    p.add_argument("--fresh", action="store_true",
                   help="draw only files no earlier run record's campaign mutated")
    p.add_argument("--changed", action="store_true",
                   help="mutate only lines this branch added, in the guarded file it changed "
                   "most (a venture's seeded bug before merge, PRODUCT_PLAYBOOK.md); with "
                   "--target, that file's added lines")
    p.add_argument("--base", default="origin/main",
                   help="with --changed: the ref the branch is compared to")
    p.add_argument("--mutants", type=int, default=8)
    p.add_argument("--seed", type=int, help="default: random, printed in the result")
    p.add_argument("--timeout", type=int, default=TIMEOUT_SECONDS)
    p.add_argument("--probe", type=int, default=PROBE_SECONDS, metavar="SECONDS",
                   help="a random draw skips targets whose suite takes longer than this "
                   "(0 keeps the first draw); ignored with --target")
    p.add_argument("--record", type=Path, help="add the campaign to this run record")
    p = sub.add_parser("rerun", help="re-run escaped mutants after the blue team's fix")
    p.add_argument("record", type=Path)
    p.add_argument("--timeout", type=int, default=TIMEOUT_SECONDS)
    p = sub.add_parser("attach", help="move a saved campaign into a run record")
    p.add_argument("saved", type=Path)
    p.add_argument("record", type=Path)
    sub.add_parser("recover", help="restore files a killed run left mutated")
    p = sub.add_parser("tally", help="catch rate across run records")
    p.add_argument("records", nargs="*", type=Path,
                   help="default: every record under prompts/runs/")
    p = sub.add_parser("open", help="real defects earlier runs found and left unpatched")
    p.add_argument("records", nargs="*", type=Path,
                   help="default: every record under prompts/runs/")
    args = parser.parse_args(argv)

    if args.cmd in ("campaign", "rerun", "recover"):
        for rel in recover():
            print(f"restored {rel}: a previous run was killed with a mutant in it", file=sys.stderr)
        if args.cmd == "recover":
            return 0
    if args.cmd == "attach":
        n = attach(args.saved, args.record)
        print(f"attached {n} campaign(s) from {args.saved} to {args.record}", file=sys.stderr)
        return 0
    if args.cmd == "targets":
        targets = list_targets(under=args.under)
        total = len(targets)
        if args.fresh:
            targets = drop_mutated(targets, mutated_before())
        rng = random.Random(args.seed)
        seen: dict[tuple[str, str], str] = {}
        for path in rng.sample(targets, min(args.limit, len(targets))):
            rel = path.relative_to(REPO).as_posix()
            if args.probe:
                cmd, cwd = suite_for(path)
                key = (" ".join(cmd), str(cwd))
                if key not in seen:
                    ok, secs = run_suite(cmd, cwd, args.probe)
                    seen[key] = (f">{args.probe}s (too slow)" if secs >= args.probe
                                 else f"{secs}s" + ("" if ok else " (red)"))
                rel = f"{rel}\t{seen[key]}"
            print(rel)
        print(f"({len(targets)} guarded files" + (f", {total - len(targets)} already mutated "
              "and skipped" if args.fresh else "") + ")", file=sys.stderr)
        shared = [p for p in targets if sibling_copies(p)]
        if shared:
            print(f"({len(shared)} of them sit in a package copied into other ventures; "
                  "campaign names the siblings a fix must reach)", file=sys.stderr)
        for app, n in sorted(uninstalled_apps(under=args.under).items()):
            ws = next((d for d in [app, *app.parents] if (d / "pnpm-workspace.yaml").is_file()), app)
            print(f"{n} more file(s) in {app.relative_to(REPO).as_posix()} have a vitest sibling "
                  f"test but no installed vitest: `cd {ws.relative_to(REPO).as_posix()} && "
                  f"pnpm install --frozen-lockfile` brings them in", file=sys.stderr)
        if not total and args.under and (REPO / args.under).is_file():
            print(f"{args.under}: no test suite guards this file (suite_for found none)",
                  file=sys.stderr)
        return 0
    if args.cmd == "campaign":
        seed = args.seed if args.seed is not None else random.randrange(1 << 30)
        if args.record and not args.record.is_file():
            # doc_friction 2026-11-05: a mistyped path failed after the whole campaign ran
            raise SystemExit(f"--record {args.record}: no such run record (create it with promptctl.py record first)")
        lines = None
        if args.target:
            target = (REPO / args.target).resolve()
            if args.changed:
                lines = added_lines(target, _merge_base(REPO, args.base))
                if not lines:
                    raise SystemExit(f"{args.target}: this branch added no lines to it")
        elif args.changed:
            found = changed_targets(base=args.base)
            if not found:
                raise SystemExit("--changed: this branch changed no file that a test suite "
                                 "guards and that has a mutable line (an operator or a "
                                 "number); nothing to seed")
            target, lines = found[0]
            for other, _ in found[1:4]:
                print(f"also changed: {other.relative_to(REPO)} (--changed --target it next)",
                      file=sys.stderr)
        else:
            pool = list_targets(under=args.under)
            if args.fresh:
                pool = drop_mutated(pool, mutated_before())
            if not pool:
                raise SystemExit(f"no guarded files under {args.under}"
                                 + (" that no earlier campaign mutated" if args.fresh else ""))
            target = draw_fast_target(pool, seed, args.probe)
        print(f"red team: {target.relative_to(REPO)} seed {seed}", file=sys.stderr)
        note = sibling_note(target)
        if note:
            print(note, file=sys.stderr)
        camp = campaign(target, args.mutants, seed, timeout=args.timeout, lines=lines)
        saved = None  # the whole run record, for the summary's whole-record line
        if args.record:
            try:
                add_to_record(args.record, camp)
                saved = json.loads(args.record.read_text())
            except (OSError, ValueError) as exc:
                print(f"could not save to {args.record}: {exc}; the campaign is printed below",
                      file=sys.stderr)
        else:
            # Before 2026-12-06 this path went into `saved` and campaign_summary crashed on
            # it (`.get` on a Path) after every campaign run without --record.
            dest = save_campaign(camp).relative_to(REPO)
            print(f"saved to {dest}; put it in your run record with "
                  f"`python3 prompts/redteam.py attach {dest} "
                  "prompts/runs/<your record>.json` (rerun also takes the saved file)", file=sys.stderr)
        print(json.dumps(camp, indent=2))
        for line in campaign_summary(camp, saved):
            print(line, file=sys.stderr)
        return 0
    if args.cmd == "rerun":
        rec = rerun(args.record, timeout=args.timeout)
        print(json.dumps(tally([rec]), indent=2))
        pending = rerun_pending(rec)
        for row in pending:
            print(f"TRIAGE BY HAND  {row}", file=sys.stderr)
        if pending:
            print(f"({len(pending)} escaped mutant(s) left caught_after_fix null: "
                  "re-apply each to the new code and set it from what the suite "
                  "does; prompts/redteam/prompt-0.md, step on rerun)", file=sys.stderr)
        return 0
    paths = args.records or sorted((REPO / "prompts" / "runs").glob("*.json"))
    if args.cmd == "open":
        recs = [(p.name, json.loads(p.read_text())) for p in paths]
        found = open_defects(recs)
        parked = open_defects(recs, blocked=True)
        for d in found:
            print(f"{d['record']} #{d['index']}  {d['file']}\n    {d['issue']}")
        for d in parked:
            print(f"blocked: {d['record']} #{d['index']}  {d['file']}: needs {d['blocked']}")
        print(f"({len(found)} open: fix them first, then set patched: true and "
              f"patched_in on the entry; {len(parked)} blocked, skip unless you can "
              "supply what it needs)", file=sys.stderr)
        return 0
    print(json.dumps(tally([json.loads(p.read_text()) for p in paths]), indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
