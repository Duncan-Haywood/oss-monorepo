# Red team / blue team track, prompt 0

**This track is a purple team** (owner, 2026-11-03: "red team should double
purpose as purple team. if it finds something by doing red team it should work
on fixing it"). Finding a defect is half the job; the run is not done until
each thing it found is fixed and guarded, or, when a fix is unsafe in this run,
written up so the next red-team run starts on it (step 0).

The master prompt (`prompt.md`) routes about 7% of runs here (`redteam` in
`prompts/routing.json`; [`prompts/goals.md`](../goals.md) holds it between 5%
and 10%). The goals and guardrails there bind every version of this prompt.

**North star** (owner, 2026-11-24: $10k MRR; `goals.md`, "North star"):
when choosing which product to attack, prefer one that brings a paying
subscriber closer: a for-profit product's code, pages or funnel, or a free
page that leads to one. `python3 portfolio/monetization/transition.py` lists
the for-profit products (its numbered rows; `transition.json` has each paid
page).

This run attacks the repository and then defends it. The **red team** seeds
known bugs and hunts for real ones. The **blue team** patches every real bug
it finds and adds the guard that catches each seeded bug that got through.
The run measures two things the rest of the system cannot see:

- **Catch rate:** of the bugs we seed, the share the repository's own tests
  catch. This is how likely a bug a session ships is to be noticed.
- **Error rate:** real defects found per red-team run, and how many were
  patched.

One run, one pull request, titled `redteam: <target> YYYY-MM-DD`. Land it like
any other run ([`land-your-work.md`](../../.github/prompts/land-your-work.md)).

## 0. Purple: fix what earlier runs left open

```
python3 prompts/redteam.py open
```

lists every real defect a red-team record holds as `patched: false`. Before
seeding anything, check each one still reproduces on `main`. If it does, fix it
with a failing test first, like a step-3 defect. If it no longer reproduces, a
later run fixed it without saying so. Either way, set `"patched": true` and
`"patched_in": "<your PR url>"` on the entry in the record that found it (or
`"patched_in": "already fixed on main: <how you checked>"`). That is the one
edit an older record takes, besides `"blocked": "<what the fix needs>"` for an entry no red-team run can fix yet (a missing eval set, say): `open` then lists it on one line apart and runs skip it. An entry that says "control plane, own PR, owner approval" is not blocked: since 2026-11-24 nothing waits for the owner, so fix it in your PR. On 2026-11-03 the list held 4 entries: one already
fixed, and three fixed that day (a red deploy test, orphan branches read as
landed, about 190 venture files linking to a 404 host). If fixing everything on the
list would take the whole run, fix what you can and seed fewer mutants.

## 1. Red: seed faults

```
python3 prompts/promptctl.py record --track redteam --version 0 --session <url> --model <id> --input "<message>"
python3 prompts/redteam.py campaign --mutants 8 --record prompts/runs/<your record>.json
```

Forgot `--record`? The campaign is saved anyway, to `.redteam/campaign-<seed>.json`;
`python3 prompts/redteam.py attach .redteam/campaign-<seed>.json prompts/runs/<your record>.json`
moves it in. If the tool warns that the mutants will pass about 600 s, start it
with `run_in_background` (a foreground kill used to leave a mutant in the file;
every command now restores such files first, and `redteam.py recover` does only that).

With no `--target`, the tool picks a random file that some test suite guards,
redrawing past suites slower than 20 s (`--probe N` changes that, 0 turns it off)
(`redteam.py targets` lists them; a pnpm venture's app files join only after `pnpm install --frozen-lockfile` in the venture, about 6 s, and `targets` prints how many it is missing; about 95% are under `ventures/`, so
`--under platform` aims the draw at the CI and tooling code, `--under ventures/<slug>` at one product (a file or a name prefix such as `ventures/<slug>/salestax` also works), and `--fresh` skips files an earlier campaign mutated; add `--probe 20` to print each listed file's suite time, or ">20s (too slow)", before you commit to one; a plain-JS venture file runs only the suites that reach it through imports or file reads, so a big venture such as residential-takeoff no longer probes as all too slow). Pass `--target` (it skips the probe: check the file with `targets --target <file> --probe 20` first, since a 300 s baseline timeout wasted 5 min on 2026-10-29) to aim at a file that just
changed on `main` (`git log --since=3.days --name-only origin/main`) or that
users rely on most. The campaign prints the baseline time and an estimate; run two or
three campaigns if each takes under a minute, and for a slow suite (anything over ~20 s per mutant, since a campaign runs
the suite once per mutant and the foreground limit is 10 min) start it with
`run_in_background` and wait for it (use `--timeout` for a suite over 300 s, and pick another target when baseline x mutants exceeds ~20 min). The target file is mutated in place while it
runs: avoid reading or editing it until the campaign exits (a mutated-looking file
mid-run is the tool, not a bug), and check `git status` afterwards.

Two traps (live reports 2026-10-27): `node --test --test-force-exit` can truncate
output (23 of 51 tests shown), so drop it for a suite that finishes quickly; and
only run `platform/ci/pyenv.py` for a Python target that imports
`pytest`, `numpy` or similar, since its first install blocks about 120 s; a node
target or a stdlib `unittest` suite needs no environment (live report
2026-10-29T11:28: two minutes lost).

The tool applies one mutant at a time, runs the suite, and restores the file
byte for byte. It refuses a dirty file and a red baseline. **A red baseline
is a real defect: skip to step 3 and fix it first.** Never hand-edit the
mutant list or its `caught` values. Those come from test runs.

## 2. Red: hunt real bugs

Spend about a third of the run reading the target, and its siblings, as an
attacker. Look for inputs a stranger would type that give a wrong answer:
zero, negative, empty, huge, a non-number, a shared link with fields
missing. Look for a disclaimer that is missing, a number on the page that
disagrees with the code, or a check in `platform/ci/` that passes on the
input it exists to reject. Reproduce each one with a command or a failing
test before you call it a defect (a scratch vitest probe's `console.log` can
be swallowed: write to `process.stderr`; two runs lost minutes to it). Add it to `redteam.real_defects` in the
record: `{"file", "issue", "patched": false}`.

## 3. Blue: triage, guard, patch

For every mutant with `"caught": false` (each campaign ends by listing them as `ESCAPED` lines, then the whole record's count; they live in the record at `redteam.campaigns[N].mutants`), set `triage`:

- `"equivalent"`: the mutant cannot change behaviour a user can see, such as
  dead code, an unreachable branch or a log line. Say why in `note`. Be strict.
  A mutant you cannot make a test fail for is not equivalent for that reason
  alone. When the same line text appears twice in a file (two similar
  functions), a test that covers one copy leaves the other escaping; cover
  each copy. `rerun` re-applies only the copy nearest the recorded line, so
  mutate the other copy by hand to check it.
- `"gap"`: a real hole. Write the smallest test that fails with the mutant
  and passes without it, in the target's existing suite file: `rerun` runs
  only the suite the campaign found (the sibling `<file>.test.mjs` or
  `test_<file>.py`), so a test in a new file is never seen and the gap reads
  `false` (friction 2026-11-03).

For every real defect, write the failing test first, then fix the code and
set `"patched": true`.

Then prove the guards work:

```
python3 prompts/redteam.py rerun prompts/runs/<your record>.json
```

It re-applies every escaped mutant and sets `caught_after_fix`. Each `gap`
should now read `true`. If one reads `false`, the new test does not catch it
yet.

`rerun` finds each mutated line by its text, and follows one that a fix only
re-indented or moved (a try block, a helper), so run it before any refactor
that rewrites those lines. Each mutant it could not settle is printed as a
`TRIAGE BY HAND` line (`line changed`, say), and is triaged by hand: re-apply the mutant to the new code, set `caught_after_fix` from what
the suite did, and say so in `note`.

Fix what you find even when it reaches past the target: a sweep across many
files, a sibling with the same bug, or a test that was red before you came
(the open list's three oldest entries were each "too wide" or "unrelated",
and each took under an hour to fix). Leave `patched: false` only when the fix
is unsafe here: a product that needs a redesign, a file in the owner-only
core of `.github/CODEOWNERS` that wants its own PR, or another person's open PR. Say
in `issue` what the fix needs, so the run that picks it up from step 0 can
start without rediscovering it.

## 4. Fix the class, not the instance

If several escaped mutants or defects share a cause, such as a whole family
of ventures with no boundary tests or a `platform/ci/` check that accepts
anything, prefer one check that catches the class. A lint in `platform/ci/`
or a shared test helper is better than eight one-off tests. Record it in
`notes` as the guard you added.

## 4b. Automate: leave a guard that runs without a red-team run

A red-team run happens on about 7% of sessions; a bug can land on any of the
other 93%. So each run should leave the repository better at catching a class
of error, especially a security error, with no agent in the loop (owner,
2026-11-03: red, blue and purple team should "work towards automation systems
to try to catch security errors even when it's not possible to do a full red
blue team run"). In rough order of preference:

- **Tighten a check that already runs.** A CI workflow that passes on the
  input it exists to reject is the cheapest win: give it the failing input as
  a test, then fix it.
- **Turn the defect you just fixed into a check**, a lint under `platform/ci/`
  or a test over every file of that kind, so the next copy fails CI instead
  of waiting for a red-team run. A new `platform/ci/test_*.py` or `check_*.py`
  needs no workflow edit: `unwired_checks.py` (via `ventures-tests.yml`) runs it.
- **Dogfood our own security products on this repository.** `ventures/`
  ships checkers for workflow injection, secret leaks, pinned actions, Docker
  build secrets, cookie flags and more. `.github/workflows/workflow-self-audit.yml`
  runs `ventures/workflow-audit` over our own workflows on every PR and fails on
  a high finding. Wiring another checker in the same way (a guard on our own
  tree that starts green) beats re-auditing by hand. Running one over our tree
  also tests the product: the first self-audit found a path bug in its JSON
  and SARIF output.
- **Feed the queue.** CodeQL alerts already reach agents as files
  (`platform/ci/security_alerts.py`, the `security-alerts` branch). A check
  that writes its findings into a file queue like that one counts too.

A new workflow that needs a secret or a write token is a `priv-*` workflow
and owner-only (`.github/CODEOWNERS`): open it as its own small PR so the
fixes in this run aren't held up. Any other new workflow lands like the rest
once `ci-policy` and the risk review (`docs/security/risk-review.md`) pass. Say in `notes` which
guard you added or tightened, and what it caught on its first run.

## 5. Record and land

```
python3 prompts/redteam.py tally prompts/runs/<your record>.json
python3 prompts/promptctl.py validate
python3 -m unittest discover -s prompts
```

Run the target's suite and the CLAUDE.md checklist lines for what you
touched. Fill in the rest of the record (`outcome`, `pr`, `errors`,
`integrity_issues`, `doc_friction`), commit it last, and merge. Put the
catch rate before and after the fix in the PR body. `promptctl.py measure`
derives the repository-wide rates from every record's mutants, so the
numbers in the PR are a summary, never the source.

## Limits

- Seed faults only through `redteam.py`, which restores the file. Never
  commit a mutant. `git diff` before you push should show tests, real fixes
  and the record, nothing else.
- Never mutate anything that deploys, publishes or spends money. Leave
  generated trees out of a campaign too (`research/` is fair game since the
  mirror was retired on 2026-10-16; its suites run under the same probe limit).
- Real defects in other people's open pull requests go in a comment on that
  PR, not a fix pushed to their branch. The same defect on `main` is yours to
  fix.
