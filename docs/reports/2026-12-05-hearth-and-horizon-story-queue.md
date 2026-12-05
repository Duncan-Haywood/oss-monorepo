---
kind: note
date: 2026-12-05
---
# Hearth & Horizon: landing the story queue after the merge freeze

2026-12-05, creative track. For whoever lands the open Hearth & Horizon PRs
once merges work again.

## The situation

No PR has merged since 2026-12-02 03:26 UTC. Every `pull_request_target` run
(Risk review, Security gate) still ends `startup_failure` (checked 15:05 UTC
today), so the required gates never report. The diagnosis and owner ask are in
PR #21421 and PR #21608; the owner has been notified. This note does not
re-diagnose that.

Behind the freeze, 23 Hearth & Horizon PRs are finished and green apart from
the missing gates: 21 new stories (fiction and Little Lamps) and 2 revision
passes (PR #21399, PR #21576). All branch from main at `6aa46378f`.

## What happens at the thaw without a tool

Merged in PR-number order onto one branch, 21 of the 23 conflict with the ones
before them. Each story PR rewrites the same generated files (`feed.xml`,
`feeds/<shelf>.xml`, `index.html`, `README.md`'s story list) and appends to
`DONE.md`, `subjects.txt` and sometimes BIBLE.md's craft checklist. Every
merge re-breaks the rest, so landing them by hand is about twenty rounds of
merge, fix, regenerate and test.

## The tool

`ventures/hearth-and-horizon/merge_main.mjs` (this PR). On a story branch:

```
git merge origin/main                  # stops on conflicts; brings merge_main.mjs in
cd ventures/hearth-and-horizon && node merge_main.mjs
git commit                             # add the usual trailers, then push
```

It takes either side of a generated file and regenerates it, keeps both sides
where each conflict is two additions at the same place (empty base), and leaves
anything else (two edits to the same lines, a file outside the venture, a
delete) for a person with exit 1. Then it runs `generate.mjs`, `bible_done.mjs`
and `node --test` and stages the result.

**Rehearsal.** In a scratch worktree, with this tool committed on a simulated
main, each of the 23 branches in turn ran `git merge` and the tool, and then
fast-forwarded the simulated main. All 23 merged. `node --test` passed after
every step (27 tests at the end), with no conflict markers left. The final tree
holds 632 stories (611 + 21). Every `DONE.md` and `subjects.txt` line from every
branch survived. Both revision passes' new craft-checklist paragraphs are in
BIBLE.md.

## Order at the thaw

1. Land this PR first, so `git merge origin/main` brings the tool into each
   story branch.
2. Then the story PRs, oldest first: #21272, #21302, #21343, #21358, #21369,
   #21370, #21387, #21399, #21411, #21430, #21435, #21466, #21470, #21478,
   #21483, #21488, #21526, #21543, #21557, #21558, #21572, #21576, #21623 (and
   any opened since). Claim each first (`roadmap_claim.py hearth-and-horizon
   --slug reland-<pr>`; stop on exit 4), because the thaw will send many
   sessions to the same queue.
3. Each needs a new CI run after the merge, so merge them one at a time.

## Why no new story this run

The creative draw named For Other Minds. All four of its unused subject
candidates (Brooks's, Campbell's, Parkinson's and Wright's laws) are already
drafted in open PRs (#21369, #21488, #21435, #21370), so a fifth queued story
would only lengthen the queue. Making the queue land was the more useful work.
