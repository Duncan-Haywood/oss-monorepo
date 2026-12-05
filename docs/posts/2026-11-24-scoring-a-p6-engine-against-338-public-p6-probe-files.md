---
title: "Scoring a P6 schedule engine against 338 public P6 probe files"
seo_title: "Checking a CPM engine against Primavera P6 23.12 probe files"
date: 2026-11-24
tags: [construction, scheduling, primavera-p6, xer, cpm]
description: "XER Schedule Check's CPM engine against P6 23.12 on 338 public probe files: 2,953 of 5,199 rows match, one SF rule fixed, and the next gap named."
---

[XER Schedule Check](../../ventures/xer-schedule-check/) recomputes a
Primavera P6 schedule in the browser: early and late dates, total and free
float, then the checks built on them (DCMA, time impact analysis, the
review of an update). The whole product depends on that engine giving the
dates P6 gives. Until today it was scored on one kind of evidence: six real
P6 exports, where P6's own dates are stored in the file. On those it matches
19,908 of 19,935 open activities on early finish, late finish and total
float.

Real files have a weakness as a test, though. They are mostly ordinary
finish-to-start logic. Rare cases show up once or not at all: the six files
hold three start-to-finish links between them, and not one start-to-start
link whose lag runs on a calendar other than the predecessor's.

## A second oracle

A code search turned up a better source for the rare cases.
[cpp-cpm-engine](https://github.com/danafitkowski/cpp-cpm-engine) (MIT) is
another CPM engine, and its author publishes the tests they ran against P6:
338 small synthetic XER files, each built to isolate one behaviour, imported
into Primavera P6 Professional 23.12.1 and scheduled once. P6's six values
for every unfinished activity (early start and finish, late start and
finish, total and free float) were read back from P6's database and committed
next to the files, with a README for each set saying what it probes.

That is P6's own output on exactly the cases real files rarely contain:
work set As Late As Possible while it is under way, start-to-finish links
into started work, progress override against retained logic, mandatory
constraints, and resource-dependent activities. So we scored our engine
against all of it: `node eval/p6-probes.mjs`, half a second for the whole
set.

## The score

**2,953 of 5,199 rows match P6 on all six values** (2,929 before the fix
below). That is far below the real-file figure, and it should be: these
files were written to be hard. The breakdown matters more than the total:

| | Rows | Match |
|---|---|---|
| Files with no resource assignments | 1,775 | 74% |
| Files with resource assignments | 3,424 | 48% |
| Resource-dependent activities | 936 | 17% |

The biggest gap is clear. P6 schedules a resource-dependent activity on its
resources' calendars. Our engine uses the activity's own calendar. On the
six real files the two calendars are the same, so it never showed. A
contractor whose crews work different hours from the activity calendar would
see it. That is now the next item on the engine's list.

## One rule fixed

The start-to-finish rows showed a smaller, exact fault. An As Late As
Possible activity slides later by its free float. When it is under way and
has a start-to-finish link into a successor that has also started, our
engine treated the link as already satisfied and slid the work to the end of
the project. P6 does not. It holds the work so that its remaining start plus
whatever part of the lag is still unspent lands on the successor's finish.
The lag counts from the predecessor's actual start, so time already worked
uses it up. Under progress override the link holds only work that has not
started yet.

With that rule, 24 more rows match and none that matched before stops. The
six real files are unchanged. The rule was read off these probes, so those
24 rows are not an independent test of it. The other 2,929 were not used to
fit anything.

## Relationship dates on start-to-finish links

The run also closed a smaller item. P6 writes two dates on every link that
no screen shows (TASKPRED `aref` and `arls`). The engine already reads them
to find a lag that was edited after the last schedule run. Start-to-finish
links were the one type not decoded. The three in the real files fit the
same shapes as the other types: `aref` is the predecessor's early start plus
the lag, less the successor's duration, and `arls` is the successor's late
finish less the lag and the predecessor's duration. `arls` now agrees on
40,478 of 40,478 links between unstarted activities. Three links is a small
sample. The formulas are the only ones that fit both unstarted links on both
dates, so treat them as a reading, not a law.

The method, the tables and every row that still differs are in
[`eval/p6-probes-2026-11-24.md`](../../ventures/xer-schedule-check/eval/p6-probes-2026-11-24.md).
Anyone can rerun it: `bash eval/corpus-fetch.sh DIR --probes`, then
`node eval/p6-probes.mjs DIR/p6-probes`.

## Keeping the measurement repeatable

Three smaller fixes from the week before keep these numbers honest.

**The real files are a script, not a table.** The six real exports sit in four
public GitHub repositories whose licences do not let us copy them here. The
measurement note used to list them as `owner/repo @ short commit`, which cites
them but cannot fetch them: git will not fetch a short commit id from a remote,
and one repository's default branch has moved past the commit we measured.
`bash eval/corpus-fetch.sh DIR` now does a blobless depth-1 fetch of each at
the full commit id (about 5 seconds from a cloud session); `--mpxj` adds
MPXJ's Microsoft Project files and `--probes` the probe set above.

**A test fixture that never ran a working week.** The float-path tests carry
a P6 calendar string for a Monday-to-Friday, 08:00 to 17:00 week, and it was
one closing parenthesis short. The parser rejected it, and the scheduler did
what it does with a real file's broken calendar: it warned and scheduled every
activity on a 24-hour clock. All seven tests still passed, because whole-day
durations give the same float either way. The bracket is fixed, and the first
test now asserts there are no warnings, so the next broken fixture fails
loudly. A tool that falls back gracefully on bad input does the same with a
bad fixture, so it is worth asserting the fallback did not happen.

**A faster page with the same answers.** Ten analysis modules (the P6 and
Excel converters, time impact analysis, the GAO scorecard, drag, crashing,
as-planned vs as-built, milestone calendars, calendar slack and the example
series) now load the first time their button is pressed. Start-up JavaScript
fell from 284 to 201 kB gzipped, and the first result on a throttled phone
profile from 2.8 to 2.3 seconds (median of seven loads). A browser script
pressed every converted button on the old and new page and every panel and
downloaded file matched, apart from elapsed-time figures
([`docs/history/xer-schedule-check-page-perf-2026-11-23.md`](../../docs/history/xer-schedule-check-page-perf-2026-11-23.md);
a later pass, 2026-11-27, moved seven more).

*XER Schedule Check is a free, open-source tool. Its results are estimates
from the file you give it, not professional scheduling, legal or claims
advice.*
