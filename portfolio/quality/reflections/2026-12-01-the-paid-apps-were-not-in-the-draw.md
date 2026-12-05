# The paid apps were not in the draw, and the blanket "fixed" rule is now off

Reflection 4, 2026-12-01. The data is the 749 audit files in
[`../audits/`](../audits/) (670 subjects, 4,679 defects in the latest audit
of each), read with `python3 platform/ci/quality_audit.py metrics --md` and
the short scripts quoted below, which use `quality_metrics.py`'s own
functions. The last reflection was
[2026-11-24](2026-11-24-the-blanket-rule-is-mostly-wrong.md).
`quality_audit.py mode` forced this one because none had been written for
seven days.

**Limits.** The re-audits that finding 2 rests on were not a random draw:
`reaudit_due` puts fixed highs and assumed-only audits first. "Partly closed"
is the re-auditor's own call, copied, not re-judged. The paid-versus-free
comparison in finding 1 compares a set of products that got repeated audits
and fix rounds against a uniform draw of everything else, so it measures what
attention does as much as what the products are. The history in this clone is
shallow (318 commits), so the "Spec sources" uptake count reflection 3 asked
for could not be taken this week (below).

## The headline

The sampled share meeting the senior-professional bar, structured audits
only: **17 of 336 (5%, Wilson 95% 3% to 8%)**, against 13 of 290 (4%) a
week ago, and 4 of the 46 sampled since 2026-11-25 (3% to 20%). Flat.

The new number is the other one: **of the 17 for-profit products with an
audit, 12 meet the bar on their latest audit (71%, 47% to 87%); of the 342
other ventures, 40 do (12%, 9% to 16%).** None of the 17 fails the
correctness gate; 178 of the 342 do.

## Three findings

### 1. Two of the six top bets were never audited; their free editions were, six times each (stage: the audit loop)

`portfolio/flagships.yaml` names each flagship with `venture:` and says where
it is built with `app:`. `quality_audit.flagships()` read only the name, so
the rotation drew `ventures/<name>`. After the 2026-11-27 moves, two names
point at the frozen free edition while the paid app lives elsewhere:

| bet | `venture:` (what was audited) | `app:` (what is sold) | audits of the name | audits of the app |
|---|---|---|---|---|
| 3, e-invoice fix-and-explain | `ventures/einvoice-preflight` (free, frozen 2026-11-24) | `ventures/einvoice-pro/apps/einvoice-preflight` | 6 | 0 |
| 6, residential takeoff | `ventures/wall-framing-takeoff` (free, frozen 2026-11-24) | `ventures/residential-takeoff/apps/wall-framing-takeoff` | 6 | 0 |

`ls portfolio/quality/audits | grep -c einvoice-preflight` and
`grep -c wall-framing-takeoff` give the 6s. At least 48 commits have landed
under the two paid trees since 2026-11-27 (`git log origin/main
--since=2026-11-27 --oneline -- ventures/einvoice-pro
ventures/residential-takeoff`, a lower bound in a shallow clone), none of it
audited. The free editions now get "lead-magnet maintenance" only, so the
audits were grading the part that no longer changes. Twelve of the 29
for-profit products in `transition.json` have never been audited at all;
these two are the ones the flagship rotation should have reached first.

Finding 1's headline explains why this matters: the for-profit products that
did get repeated audit-and-fix rounds sit at 71% against 12%. That gap is
mostly attention, not selection of good products: in the first flagship
audits of 2026-11-07 to 09, 4 of 24 met the bar. The loop works where it is
pointed, and it was pointed at two frozen copies.

**Shipped:** `quality_audit.flagship_subjects()` returns the venture
directory of each flagship's `app:` when it lies under `ventures/`, else
`ventures/<name>`. `population()` and `validate` use it. The rotation now
holds `ventures/einvoice-pro` and `ventures/residential-takeoff`, both never
audited, so they are next; the two free editions join the uniform venture
stratum. Seeding the old behaviour (`name.group(1)` for `m.group(1)`) fails
`test_flagship_subject_follows_the_paid_app` (`quality_mutate.py`,
`caught: true`).

### 2. The blanket rule held at 41% on four times the data; it is now off (stage: the audit loop)

Reflection 3 measured the "assumed fixed" reading (an audit lists a fix PR
and marks no defect, so every defect counted fixed) on 27 defects and set a
rule: if the assumed count was still above 1,000 a week later, flip it. It is
1,184. The re-audits since then add 73 assumed defects:

| how the earlier audit counted the defect | re-checked | closed on arrival | partly | still open | closed, 95% |
|---|---|---|---|---|---|
| marked fixed, its own `fixed_by` | 110 | 94 | 15 | 1 | 85% (78% to 91%) |
| assumed fixed, the blanket `fix_prs` reading | 100 | 41 | 20 | 39 | **41% (32% to 51%)** |
| counted open | 74 | 8 | 6 | 60 | 11% (6% to 20%) |

The new 73 alone: 30 closed, 14 partly, 29 open (41%, 31% to 53%), the same
rate as reflection 3's 11 of 27. Among the 18 assumed highs re-checked, 10
were closed. The "counted open" row is new too: 8 of 74 open defects had been
fixed in passing with no record, which `quality_audit.py touched` (added
2026-11-27) is meant to catch at PR time.

**Shipped:** `defect_fixed` now needs a defect's own `fixed_by`. A new
`defect_basis` returns `marked`, `assumed` or `open`, the same three bases
re-audits record. `queue` lists assumed rows, labelled, after the plainly open
rows of the same severity, with a line telling the fix session to check the
listed PR first and `mark-fixed` the row if it closed it. `reaudit_due` and
`fix_confirmation` still count assumed defects as a recorded fix awaiting
confirmation, so reflection 3's assumed-first re-audit order is unchanged
(`test_assumed_rows_follow_plain_open_ones_of_their_severity`; seeding
either the old `defect_fixed` or the old sort key fails it).

What it does to the queue, outside paused research: high rows go from 3 to
91 (88 assumed), medium-or-worse from about 517 to 881 (364 assumed). None of
the 91 highs is in a for-profit product (`queue --paid --severity high` is
empty). The mode draw is unchanged: `fix` was already doubled by the 3 open
highs, and doubling is a flag, not a count. The cost reflection 3 feared, fix
sessions re-discovering closed defects, is about 41% of assumed rows; the
label puts that check first, and each check now ends in a recorded mark
instead of a silent skip.

### 3. Re-audits tripled, the backlog still grew, and the kill rate moved (stage: the process loop)

| fix (reflection 3) | metric | 2026-11-24 | 2026-12-01 |
|---|---|---|---|
| reaudit weight 0.20 | re-audit files written in the week | 9 (one day) | 27 (2026-11-24: 6, 2026-11-28: 21) |
| reaudit weight 0.20 | subjects awaiting re-audit | 511 | 564 |
| reaudit weight 0.20 | subjects re-audited after a recorded fix | 16 | 37 |
| assumed-first order | defects assumed fixed | 1,260 | 1,184 (flipped, finding 2) |
| `prior_defects` rows | assumed-basis defects closed on re-check | 11 of 27 | 41 of 100 |
| `prior_defects` rows | marked defects closed on re-check | 25 of 29 | 94 of 110 |
| definition-of-done lines | new venture READMEs with "Spec sources" | 16 of 44 | not measured: shallow clone, see Limits |
| research DoD (owner) | research verification at 3+ | 2 of 82 | moot: standalone research paused 2026-11-25 |

The days since 2026-11-24 ran reflect, fix, sample, fix, reaudit, fix,
sample (the fix days replayed with `quality_audit.py mode --date ...`, the
others read from the audit files they wrote). The one reaudit day wrote 21
files, more than twice the first one, and 19 of the 21 were for-profit
products: `reaudit --paid` gave sessions a short list to spread over. The backlog still grew by 53, since
sample and fix days keep adding fix PRs. At 21 a reaudit day and one such day
a week, 564 takes about 27 weeks. Weight alone will not drain it; the paid
filter is the better lever: the for-profit products are where a confirmed
fix is worth most.

Seeded mutants killed in venture audits, excluding re-audits: **171 of 279
(61%, 55% to 67%) in audits dated from 2026-11-24, against 840 of 1,571
(53%, 51% to 56%) before.** The intervals do not overlap. It is not clean
evidence for the definition-of-done lines: the later audits include the
paid flagships' fix rounds, and census draws from what is left. It is the
first week the number moved.

## What to check in reflection 5

| fix | metric | now |
|---|---|---|
| flagship `app:` subjects | audits of `ventures/einvoice-pro` and `ventures/residential-takeoff` | 0 and 0 |
| flagship `app:` subjects | for-profit products never audited (of 29) | 12 |
| `defect_fixed` flip | assumed-fixed defects (now counted open) | 1,184 |
| `defect_fixed` flip | non-research high rows in the queue | 91 (88 assumed) |
| `defect_fixed` flip | assumed rows a fix session marked fixed with the listed PR | 0 |
| reaudit weight 0.20 | subjects awaiting re-audit | 564 |
| reaudit weight 0.20 | re-audit files per week | 27 |
| (none) | venture mutants killed, non-re-audit, audits from 2026-11-24 | 171 of 279 (61%) |
| (none) | for-profit products meeting the bar on their latest audit | 12 of 17 |

## A proposal for the owner-held prompt

`prompts/quality/prompt-0.md` says to prefer a target that brings a paying
subscriber closer, but `sample` draws two uniform ventures from 1,452, of
which 29 are for-profit: a 4% chance each. The sample is the programme's only
unbiased estimate, so it should stay uniform. A separate `paid` stratum of one
draw per round (least recently audited for-profit product, like the flagship
rotation) would cover the 12 never-audited ones in about two weeks of sample
days and be reported apart, as flagships are. That is a change to the round's
shape, so it is proposed here, not made.
