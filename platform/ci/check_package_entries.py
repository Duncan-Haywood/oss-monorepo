#!/usr/bin/env python3
"""Every ventures/*/packages/*/src/index.ts loads, and re-exports each module it names.

A red-team run on 2026-11-29 seeded six syntax errors into payapps' qbo-sync
index.ts and the package suite passed all six: its tests import each module
directly, so the entry the apps import (`@payapps/qbo-sync`) was never loaded.
The billing packages of five paid ventures (payapps, jobshop-quote,
seller-books, cmmc, einvoice-pro) had the same hole, on the checkout path.
`export *` has a second trap: two modules exporting the same name drop it from
the entry with no error, until an app's named import fails at link time.

For each entry this imports it with Node's type stripping (22.18+) and checks
that every runtime export of each `export * from "./x.ts"` module is the same
value on the entry, and that each `export { A } from` name is present. An entry
whose imports need packages not installed (a bare `zod`, say) is a named skip,
not a pass. Runs from unwired_checks.py, about 2 s.

    python3 platform/ci/check_package_entries.py
"""
import json
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]

NODE = r"""
const [entryUrl, specs] = [process.argv[1], JSON.parse(process.argv[2])];
const out = { problems: [], missingDeps: null };
try {
  const entry = await import(entryUrl);
  for (const s of specs) {
    const mod = await import(new URL(s.from, entryUrl).href);
    const names = s.names ?? Object.keys(mod);
    for (const n of names) {
      if (!(n in entry)) out.problems.push(`${s.from}: ${n} is not on the entry`);
      else if (s.names === null && entry[n] !== mod[n])
        out.problems.push(`${s.from}: ${n} on the entry is another module's (duplicate export *)`);
    }
  }
} catch (e) {
  if (e?.code === "ERR_MODULE_NOT_FOUND" && /^Cannot find package /.test(String(e.message)))
    out.missingDeps = String(e.message).split("\n")[0];
  else out.problems.push(`does not load: ${String(e?.message ?? e).split("\n")[0]}`);
}
console.log(JSON.stringify(out));
"""

STAR = re.compile(r'^export\s+\*\s+from\s+["\'](\.[^"\']+)["\'];?\s*$', re.M)
NAMED = re.compile(r'^export\s+\{([^}]*)\}\s+from\s+["\'](\.[^"\']+)["\'];?\s*$', re.M)


def specs_of(text: str) -> list[dict]:
    specs = [{"from": m.group(1), "names": None} for m in STAR.finditer(text)]
    for m in NAMED.finditer(text):
        names = []
        for part in m.group(1).split(","):
            part = part.strip()
            if not part or part.startswith("type "):
                continue
            names.append(part.split(" as ")[-1].strip())
        if names:
            specs.append({"from": m.group(2), "names": names})
    return specs


def check(entry: Path) -> tuple[list[str], str | None]:
    text = entry.read_text(encoding="utf-8")
    r = subprocess.run(
        ["node", "--disable-warning=ExperimentalWarning", "--input-type=module", "-e", NODE,
         entry.as_uri(), json.dumps(specs_of(text))],
        capture_output=True, text=True, timeout=60, cwd=entry.parent)
    try:
        out = json.loads(r.stdout.strip().splitlines()[-1])
    except (IndexError, json.JSONDecodeError):
        return [f"node failed: {(r.stderr or r.stdout).strip().splitlines()[:1]}"], None
    return out["problems"], out["missingDeps"]


def main(argv: list[str]) -> int:
    entries = sorted(REPO.glob("ventures/*/packages/*/src/index.ts"))
    failed = 0
    for entry in entries:
        rel = entry.relative_to(REPO).as_posix()
        problems, missing = check(entry)
        if missing:
            print(f"skip {rel}: needs an install ({missing})")
        for p in problems:
            print(f"FAIL {rel}: {p}")
        failed += bool(problems)
    print(f"{len(entries)} package entries, {failed} failing")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
