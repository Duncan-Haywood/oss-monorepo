---
title: "Quality audit round 135: 0 of 2 sampled at the bar; a Postgres analyzer that merged two queries into one"
seo_title: "Quality audit 135: 0 of 2 sampled; two queries merged into one"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. A pg_stat_statements analyzer hid a 2-second scan in a chatty lookup, and a story player read every line twice. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-03-h-547e` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-pg-stat-statements-analyzer.json`
- `2026-12-03-listen-and-learn-audio.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. No flagship was drawn, since every flagship had an audit in the last 7 days. No platform directory was drawn either, since each had one in the last 90. Research is paused, so none was drawn from it. One session audited both subjects. Each file lists every check, every seeded bug and the command behind it. Every score was set before any fix.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/pg-stat-statements-analyzer | venture | 2 | 3 | 3 | 3 | 3 | 3 | 3 | no |
| ventures/listen-and-learn-audio | venture | 3 | 3 | 2 | 2 | 3 | 2 | 3 | no |

Each subject misses on a single gate. Both are near misses: one more point on that gate would clear the bar. Neither defect was an arithmetic mistake. Each was a case the tests never built: input longer than the tool's own query keeps, and a listener pressing Stop and then Play.

## pg_stat_statements Analyzer

The reviewer is a senior Postgres DBA who triages `pg_stat_statements` for application teams. The first thing they check is whether the ranking points at the right query.

**On its own example, every number is right.**

- An independent Python reference read the tool's sample export. It was written with the `csv` module and its own IN-list merge, and imports no project code.
- It matched all 9 query shapes, the 18,164,000 ms total and the 82.69% overall cache hit ratio. Each shape's share, mean, rows per call and temp bytes matched too.
- So did the payoff table: making the top 3 twice as fast saves 33.4% of database time.
- A headless browser walk showed the full report with no console errors and no external requests.
- 30 tests pass. Of three seeded bugs, two were caught. A `<` to `<=` change on the cache rule's boundary survived.

**Worst defect (high):** the page's query keeps the first 600 characters of each query (`left(query, 600)`), and the tool merged entries on that cut text.

- ORM-generated queries often begin with a select list longer than 600 characters, so the part that tells two of them apart can fall after the cut.
- A reproduction used a 30-column select list. A 3,000,000-call, 0.5 ms lookup by id merged with a 500-call, 2,000 ms scan by status.
- The result was one 0.83 ms "chatty" shape. The scan's "slow" flag was gone.
- That sends a DBA to the wrong query, which is the failure the venture's own kill criterion names.

**Fixed in this PR.** The query now also returns `length(query)`. A statement whose text was cut keeps its `queryid` in the merge key. Uncut IN-list variants still merge. Older exports that have no length column treat text of exactly 600 characters as cut. The new test fails on the old code.

**Still open (low):**

- The merged standard deviation is a call-weighted mean of the parts' standard deviations, not the pooled value: 4.75 against 5.09 ms on the example.
- `FROM a, b` lists only `a` in the per-table breakdown.
- `--fail-on` with a misspelt rule code exits 0, silently.
- The page's psql `\copy` hint cannot be used with the multi-line query as shown.

## Listen & Learn Audio

The reviewer is a language teacher who writes CEFR-graded readers. They check the translations first, then the level, then whether a learner gets enough listening out of it.

**The content holds up.**

- All 41 lines across Spanish, French, German and Italian translate accurately and idiomatically.
- One spelling breaks the RAE's 2010 rules: "se rió" should be "se rio".
- The A2 Spanish story uses the pluperfect, which the Instituto Cervantes curriculum places at B1.
- Do Not Track and Global Privacy Control both turn counting off, as the page says, and nothing is uploaded.
- All three seeded bugs (mode order, shadowing pause, the Do Not Track check) were caught.

**Worst defect (medium):** the play loop lived in an untested inline script and used one shared `playing` flag.

- If a listener pressed Stop and then Play during a line or a pause, the stopped loop kept going beside the new one.
- With speech mocked in a headless browser, the restart produced 22 utterances for an 11-line playlist. Every line was read twice, and two `story_started` events were counted against one `story_finished`.
- **Fixed in this PR.** The loop moved into a tested `createPlayer` in `stories.mjs`. Each play takes a run number and Stop retires it. Tests cover a stop during a line and a stop during the pause. The same browser walk now records 13 utterances: 2 before the stop, then 11 once each.

**Still open (medium):** five stories of 57 to 83 words each are a few minutes of listening. A commuter runs through the built-in player in one trip. The voice-mode skill is the part that scales, and it runs on the listener's own assistant.

## What changed since the last round

[Round 127](2026-11-30-quality-audit-round-127.md) found two tools whose tests passed but did not pin the numbers a user acts on. This round is a little different. Both tools got their core arithmetic right and their tests caught 5 of 6 seeded bugs. Both missed for the same reason: the input that broke them was one the tests never built.
