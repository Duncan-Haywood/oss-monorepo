# validate_workflows.py parses each workflow once, with libyaml (perf, 2026-12-02)

Perf track. `Portfolio validate` was the second-largest workflow an agent may change in a fresh
runner-pool reading, and two of its steps run `platform/ci/validate_workflows.py`: the check itself
("Validate workflow files are parseable") and its unit suite ("Workflow-validator unit tests"). Agent
sessions run the same script locally through `run_workflow_locally.py --for-changes`.

## Reading

`python3 platform/ci/ci_profile.py --runs 600 --top 25` (2026-12-02, 600 runs from 15:17 to 19:03 UTC,
817 jobs, 1,409.6 job-minutes):

| workflow | jobs | job-min | median s | checkout % |
| --- | ---: | ---: | ---: | ---: |
| ventures tests | 30 | 118.2 | 202 | 40 |
| Portfolio validate | 21 | 99.0 | 279 | 27 |

Portfolio validate is about 110 short steps in sequence. Its heaviest (`--steps 400`, median seconds):
local workflow-runner unit tests 14, workflow-validator unit tests 9, privacy checker 7, adopt-stranded
6, break-even 7, storage guard 6.

The profiles, from `python3 -m cProfile -s tottime -m unittest <module>` in `platform/ci`:

- `test_validate_workflows`: almost all of it is PyYAML's pure-Python scanner (`reader.forward`
  4.5 M calls, `check_token` 24 s cumulative under the profiler).
- `validate_workflows.main()` reads each of the 153 workflow files in four checks (`check`,
  `check_unique_names`, `check_venture_tests_run`, `check_no_duplicate_venture_test_workflows`), and
  each one parsed the file again.
- The pure-Python loader was used even where libyaml is present. CI's PyYAML wheel has libyaml
  (`portfolio/router/validate.py` already uses `CSafeLoader` for this reason); this container's
  system PyYAML does not, so both cases are measured below.

## Change

`platform/ci/validate_workflows.py`:

- `_StrictLoader` (it rejects repeated keys) now builds on `yaml.CSafeLoader` when the installed PyYAML
  has it, and on `yaml.SafeLoader` when it doesn't. It is the same fallback `portfolio/router/validate.py` uses.
- `_load_strict(text)` is `lru_cache`d on the file's text, so each file is parsed once per process.
  The three sibling checks call `_load(text)`, which returns that strict result and falls back to a
  plain parse when the strict one raises. The fallback covers a repeated key, and also a `<<` merge
  key, which the strict loader has never been able to construct. The checks only read the parsed
  data, so sharing it is safe.

## Before and after

Wall time, three runs each, interleaved with `git stash` on the same checkout:

| interpreter | step | before (s) | after (s) |
| --- | --- | --- | --- |
| system Python 3, PyYAML without libyaml | `python3 -m unittest test_validate_workflows` | 10.4, 9.3, 10.7 | 5.3, 5.2, 4.6 |
| same | `python3 validate_workflows.py` | 4.1, 3.8, 4.2 | 1.1, 1.2, 1.1 |
| venv, PyYAML 6.0.2 with libyaml (as CI) | unit suite | 10.9, 9.8, 8.7 | 4.4, 3.9, 3.7 |
| same | `validate_workflows.py` | 4.0, 3.3, 3.6 | 0.38, 0.32, 0.35 |

With libyaml, which is CI's case, the check runs about 10x faster and the unit suite about 2.4x.
Together that is about 9 s saved on each Portfolio validate run (~21 runs in the 4 h window).
A background job was running during the timings, so all the numbers are a little high, by the same
amount before and after.

## Verification

- Same answers. Over all 1,914 tracked `*.yml`/`*.yaml` files, under both interpreters:
  `yaml.load(text, SafeLoader)` and the new `_load(text)` gave equal data, or both raised. The
  old strict loader (pure-Python base) and the new one (libyaml base, in the venv) gave the same
  outcome on every file: 1,901 parsed to equal data, 4 ConstructorError, 5 ScannerError,
  2 DuplicateKeyError, 2 ComposerError.
- `python3 validate_workflows.py` prints `All 153 workflow files are valid.` before and after.
- `test_validate_workflows` passes under both interpreters. No test was changed.

## Not changed (ranked, for the next run)

1. `quality_metrics.touched()` classified every open defect on each `run_workflow_locally.py
   --for-changes` call (0.25 s a call, ~19 calls in the runner's unit suite). This run found it too
   and backed off, because PR #21352 (`quality-touched-subjects`) has the same fix open.
2. `test_run_workflow_locally` (14 s median in CI): after item 1, its time is ~7.5 s waiting on
   367 subprocesses (git fixtures, child runners), plus ~1.9 s for `quality_audit.load_audits`
   reading 770 audit JSON files once per `--for-changes` call. A per-process cache of the audits
   would save most of the 1.9 s.
3. `test_adopt_stranded` (6 to 9 s): about 1,200 `git` subprocesses (8 s waiting in `poll`). Its
   fixtures could share one template repository, like `ci-perf-2026-11-04-git-fixture-template.md`.
4. `platform/ci/publish_surface.py` has its own copy of `_StrictLoader` on the pure-Python
   `SafeLoader`, and the same libyaml base would apply. It wasn't profiled this run.
5. `run_workflow_locally.load_workflow` already memoises its parses
   (`ci-perf-2026-11-03-workflow-runner-yaml-memo.md`), but on `yaml.SafeLoader`, so libyaml
   would help there too (2.8 s cumulative across its suite under the profiler).

## Landed (2026-12-06)

PR #21742 put the libyaml loader on main first (`load_yaml`, with a pure-Python retry on a
parse error), so this PR's loader change was dropped in the merge. What it adds on top is the
parse-once cache: `functools.lru_cache` on `load_yaml`, keyed on the text and `strict`.
Profiled on main's copy: 616 `load_yaml` calls, 0.45 s of a 1.1 s `main()` under cProfile;
the cache makes that 154 parses.
