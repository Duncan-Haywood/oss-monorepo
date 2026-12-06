#!/usr/bin/env python3
"""Check and fix a drizzle-kit migration number another run took first.

Parallel ventures runs on one private-monorepo app each generate the next
migration, `0070_x.sql`, and the second to merge collides: same number, plus a
conflict in `migrations/meta/_journal.json` and an add/add on `0070_snapshot.json`.
Renaming the file does not fix it, since drizzle's snapshot chain and journal
then disagree. About twenty run records from 2026-11-25..26 hit this and worked
out the same recipe by hand: take main's `migrations/` as it stands, drop your own
migration, and run `drizzle-kit generate` again on the merged schema.

    python3 platform/ci/migration_regen.py                         # every app your branch adds a migration to
    python3 platform/ci/migration_regen.py ventures/payapps/apps/payapps   # one app (exit 1 on a clash)
    git merge origin/main                                          # conflicts in migrations/meta are expected
    python3 platform/ci/migration_regen.py --fix                   # regenerate as the next number

Since the bets moved into this repository's `ventures/` (2026-11-28 on), the
collisions happen here too: seller-books clashed on 0022, then on 0027, 0028 and
0029 in a single run, and payapps on 0110 (run records 2026-11-30..12-01; the
run behind PR #21175 found no tool, as this one then only looked in
private-monorepo). So --repo defaults to the git repository you are in
(an app found only in /home/user/private-monorepo still resolves there), and with
no app it checks every `migrations/` folder whose NNNN_*.sql files your branch
adds. An app path may be repo-relative, absolute, or relative to the current
folder. The check fetches `origin/main` with fetch_ref.py, which never cuts the
shallow history (skip with --no-fetch), and compares the migrations your branch
adds with the ones main has: a clash is a number main already uses, or one at or
below main's newest.

A folder with no `meta/_journal.json` holds hand-written migrations (the D1 site
apps); --fix there renames your files to the numbers after main's newest, with
no merge needed, and you grep for the old name in tests.

--fix works during a merge with conflicts or after one, and refuses before it
(the schema would lack main's tables, so drizzle would emit DROPs for them). It saves your migration
SQL to a backup folder, sets `migrations/` to exactly main's, runs
`pnpm exec drizzle-kit generate --name <your migration's name>` in the app
(--generate-cmd overrides it), stages `migrations/`, and diffs the new SQL against
the old: drizzle only writes what the schema implies, so a hand-written backfill or
edited default shows up there and must be added back by hand. Resolve conflicts
outside `migrations/` (schema files) before --fix, since generate reads them.

Exit codes: 0 ok (or fixed), 1 a clash (check) or the SQL changed (fix: read
the diff), 2 usage, git or generate error.
"""
from __future__ import annotations

import argparse
import difflib
import io
import re
import shlex
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_ref  # noqa: E402

NUM = re.compile(r"^(\d{4})_(.+)\.sql$")
MIG_FILE = re.compile(r"^(?:(.*)/)?migrations/\d{4}_[^/]+\.sql$")
PRIVATE = Path("/home/user/private-monorepo")


def git(repo: Path, *args: str, check: bool = True) -> str:
    r = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True)
    if check and r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)}: {r.stderr.strip()}")
    return r.stdout


def base_files(repo: Path, base: str, mig: str) -> list[str]:
    """File names directly under `mig` in the base tree."""
    out = git(repo, "ls-tree", "--name-only", f"{base}:{mig}", check=False)
    return [n for n in out.splitlines() if n.endswith(".sql")]


def work_files(repo: Path, mig: str) -> list[str]:
    d = repo / mig
    return sorted(p.name for p in d.glob("*.sql")) if d.is_dir() else []


def numbered(names: list[str]) -> dict[str, str]:
    """{file: number} for drizzle-style NNNN_name.sql files."""
    return {n: m.group(1) for n in names if (m := NUM.match(n))}


def repo_relative(repo: Path, app: str) -> str:
    """`app` as a path relative to `repo`, from a repo-relative, cwd-relative or absolute path.

    git reads `<base>:<path>` relative to the repo root, so an absolute path found no
    migrations on main and every one of ours, 0000 included, looked like a clash
    (three run records, 2026-11-26..27)."""
    p = Path(app)
    if not p.is_absolute():
        if (repo / p).is_dir():
            return p.as_posix().rstrip("/")
        p = Path.cwd() / p
    try:
        rel = p.resolve().relative_to(repo)
    except ValueError:
        raise RuntimeError(f"{app} is not inside --repo {repo}; pass --repo or apps/<app>")
    return rel.as_posix()


def default_repo(app: str | None) -> Path:
    """The git repository around the current folder; private-monorepo when only it has `app`."""
    r = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True)
    here = Path(r.stdout.strip()) if r.returncode == 0 and r.stdout.strip() else None
    if app and not Path(app).is_absolute() and PRIVATE.is_dir():
        if (here is None or not ((here / app).is_dir() or (Path.cwd() / app).is_dir())) \
                and (PRIVATE / app).is_dir():
            return PRIVATE
    if here is None:
        raise RuntimeError("not inside a git repository; pass --repo")
    return here.resolve()


def apps_with_new_migrations(repo: Path, base: str) -> list[str]:
    """Folders holding a `migrations/NNNN_*.sql` that the working tree has and `base` lacks."""
    files = git(repo, "ls-files", "-co", "--exclude-standard").splitlines()
    dirs: dict[str, set[str]] = {}
    for f in files:
        m = MIG_FILE.match(f)
        if m and "node_modules/" not in f:
            dirs.setdefault(m.group(1) or ".", set()).add(f.rsplit("/", 1)[-1])
    out = []
    for app, names in sorted(dirs.items()):
        mig = "migrations" if app == "." else f"{app}/migrations"
        if names - set(base_files(repo, base, mig)):
            out.append(app)
    return out


def analyse(repo: Path, app: str, base: str) -> dict:
    mig = f"{app.rstrip('/')}/migrations"
    if not (repo / mig).is_dir():
        raise RuntimeError(f"{repo / mig} is not a directory (is {app} a drizzle app?)")
    theirs = numbered(base_files(repo, base, mig))
    mine_all = numbered(work_files(repo, mig))
    ours = {n: num for n, num in mine_all.items() if n not in theirs}
    top = max(theirs.values(), default="0000")
    used = set(theirs.values())
    clashes = sorted(n for n, num in ours.items() if num in used or num <= top)
    drizzle = (repo / mig / "meta" / "_journal.json").is_file()
    return {"mig": mig, "theirs": theirs, "ours": ours, "top": top, "clashes": clashes,
            "drizzle": drizzle}


def check(info: dict, base: str) -> int:
    ours, top = info["ours"], info["top"]
    if not ours:
        print(f"ok: your branch adds no migration under {info['mig']} ({base} is at {top}).")
        return 0
    if not info["clashes"]:
        print(f"ok: {', '.join(sorted(ours))} follow {base}'s newest ({top}).")
        return 0
    for n in info["clashes"]:
        same = [t for t, num in info["theirs"].items() if num == info["ours"][n]]
        print(f"CLASH: your {n}; {base} has {', '.join(same) or 'a newer ' + top}"
              f" (newest {top}).")
    if info.get("drizzle", True):
        print("Merge main (conflicts in migrations/meta are expected), resolve the rest, then\n"
              "run this again with --fix.")
    else:
        print("Hand-written migrations (no meta/_journal.json): --fix renames yours to the\n"
              "numbers after main's newest; no merge needed first.")
    return 1


def renumber(repo: Path, info: dict) -> int:
    """Hand-written migrations: move each clashing file to the next free number after main's."""
    mig, n = info["mig"], int(info["top"])
    taken = set(info["theirs"].values()) | {num for f, num in info["ours"].items()
                                            if f not in info["clashes"]}
    tracked = set(git(repo, "ls-files", "--", mig).splitlines())
    for old in info["clashes"]:
        n += 1
        while f"{n:04d}" in taken:
            n += 1
        new = f"{n:04d}_{NUM.match(old).group(2)}.sql"
        if f"{mig}/{old}" in tracked:
            git(repo, "mv", f"{mig}/{old}", f"{mig}/{new}")
        else:
            (repo / mig / old).rename(repo / mig / new)
        print(f"renamed {mig}/{old} -> {new}")
    print("grep for the old names (tests, docs) and update them.")
    return 0


def fix(repo: Path, app: str, base: str, info: dict, generate_cmd: str | None) -> int:
    mig = info["mig"]
    ours = sorted(info["ours"])
    if not ours:
        print(f"nothing to do: your branch adds no migration under {mig}.")
        return 0
    if not info.get("drizzle", True):
        if not info["clashes"]:
            print(f"nothing to do: {', '.join(ours)} follow {base}'s newest ({info['top']}).")
            return 0
        return renumber(repo, info)
    # Generating before main is merged reads a schema without main's new tables, and
    # drizzle diffs it against main's snapshot: the "fix" would DROP them. Ask for the
    # merge (done, or in progress with base as MERGE_HEAD) first.
    in_merge = git(repo, "rev-parse", "-q", "--verify", "MERGE_HEAD", check=False).strip()
    merged = subprocess.run(["git", "-C", str(repo), "merge-base", "--is-ancestor", base, "HEAD"],
                            capture_output=True).returncode == 0
    if not merged and in_merge != git(repo, "rev-parse", base).strip():
        print(f"Merge {base} first (`git merge {base}`): generating from a schema without "
              f"main's changes would drop main's new tables. Then run --fix again.")
        return 2
    unmerged = [p for p in git(repo, "diff", "--name-only", "--diff-filter=U").split()
                if not p.startswith(mig + "/")]
    if unmerged:
        print("Resolve these conflicts first (generate reads the schema):\n  " + "\n  ".join(unmerged))
        return 2
    backup = Path(tempfile.mkdtemp(prefix="migration-regen-"))
    old_sql = ""
    for n in ours:
        text = (repo / mig / n).read_text()
        (backup / n).write_text(text)
        old_sql += text
    name = NUM.match(ours[-1]).group(2)
    # migrations/ becomes exactly main's: its journal and snapshots, none of ours.
    git(repo, "rm", "-r", "-q", "--cached", "--ignore-unmatch", "--", mig)
    for p in (repo / mig).rglob("*"):
        if p.is_file():
            p.unlink()
    git(repo, "checkout", base, "--", mig)
    # An argument list, no shell: {name} becomes one argument, whatever the file was called.
    cmd = [name if w == "{name}" else w
           for w in shlex.split(generate_cmd or "pnpm exec drizzle-kit generate --name {name}")]
    print(f"saved {', '.join(ours)} to {backup}; running `{shlex.join(cmd)}` in {app}")
    r = subprocess.run(cmd, cwd=repo / app)
    if r.returncode != 0:
        print(f"generate failed (exit {r.returncode}); your SQL is in {backup}. "
              f"`git checkout {base} -- {mig}` leaves migrations/ as main's.")
        return 2
    git(repo, "add", "-A", "--", mig)
    new = sorted(set(work_files(repo, mig)) - set(info["theirs"]))
    if not new:
        print("generate wrote no migration: main already has your schema change? "
              f"Your old SQL is in {backup}.")
        return 1
    new_sql = "".join((repo / mig / n).read_text() for n in new)
    print(f"regenerated as {', '.join(new)} after {base}'s {info['top']}; staged {mig}.")
    if new_sql.split() == old_sql.split():
        print("SQL unchanged apart from the number.")
        return 0
    sys.stdout.writelines(difflib.unified_diff(
        old_sql.splitlines(True), new_sql.splitlines(True),
        fromfile="your old migration", tofile="regenerated"))
    print("\nThe SQL differs: add back any hand-written statements (a backfill, an edited\n"
          "default) from the old file, or check the difference is main's own change.")
    return 1


def fetch_base(repo: Path, base: str) -> None:
    """Refresh origin/<branch> without moving the shallow boundary (a --depth fetch cut
    the clone's history to N commits, CLAUDE.md, 2026-11-29)."""
    buf = io.StringIO()
    try:
        code = fetch_ref.fetch_ref(base[len("origin/"):], cwd=repo, out=buf, timeout=120)
    except subprocess.TimeoutExpired:
        code = 1
    if code == 1:
        print(f"fetch failed ({buf.getvalue().strip()[-200:]}); comparing with the {base} you have",
              file=sys.stderr)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("app", nargs="?",
                    help="app folder (e.g. ventures/payapps/apps/payapps); default: every app "
                         "your branch adds a migration to")
    ap.add_argument("--repo", help="default: the git repository you are in")
    ap.add_argument("--base", default="origin/main")
    ap.add_argument("--no-fetch", action="store_true", help="do not fetch the base first")
    ap.add_argument("--fix", action="store_true", help="regenerate your migration as the next number")
    ap.add_argument("--generate-cmd", help="command run in the app folder; {name} becomes your migration's name")
    a = ap.parse_args(argv)
    try:
        repo = Path(a.repo).resolve() if a.repo else default_repo(a.app)
        if not a.no_fetch and a.base.startswith("origin/"):
            fetch_base(repo, a.base)
        if a.app:
            apps = [repo_relative(repo, a.app)]
        else:
            apps = apps_with_new_migrations(repo, a.base)
            if not apps:
                print(f"ok: your branch adds no numbered migration that {a.base} lacks.")
                return 0
        worst = 0
        for app in apps:
            if len(apps) > 1:
                print(f"== {app}")
            info = analyse(repo, app, a.base)
            code = fix(repo, app, a.base, info, a.generate_cmd) if a.fix else check(info, a.base)
            worst = max(worst, code)
        return worst
    except RuntimeError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
