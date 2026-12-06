---
kind: milestone
subjects: [open-tennis-robots, interior-door-bid-calculator, wildlife-exclusion-bid-calculator, accel-nsgatune, codesign-agri-pulloff, ci]
date: 2026-11-10
tagged: auto
---
# Quality audit round 34 and the look back: handoff (2026-11-10)

Seed 2026-11-10-c. Landed 2026-12-05 after PR #14428 stalled in the CI outage. Another session's round 34 (a different draw) owns `docs/posts/2026-11-10-quality-audit-round-34.md`, so this round's post was not landed. Its data is here and in the files below. None of 4 sampled subjects met the bar (the flagship didn't either); running 25 of 150.

New this round, for the next one:
- `portfolio/quality/rechecks/2026-11-10-high-defects.json`: every high defect from rounds 1-33 re-checked on main at 42bd6dbf. 44 of 55 entries open (42 of 49 distinct). Two of those are fixed since: platform/llm Gemini thinking tokens (on main) and platform/agents toJson (PR #14674). Open on 2026-11-10 (check main before taking one): medicaid-lookback note regex, med-spa and handyman "1,200" parsing, medical-bill-error-checker modifiers, mcp-supply-chain-watch schema-description injection, platform/edge cap SQL untested, quick-pick-survey pooled-interval constants untested.
- Rounds 1-33 reported about 90 times, in 73 files, a stale host or relative URL in a source llms.txt/sitemap/canonical that the build rewrites. `portfolio/quality/README.md` ("Check what ships") now covers this.

Process notes:
- Worktree agents start on an old commit with no `portfolio/quality/`; they reset to origin/main themselves. Tell them to in the brief.
- Main was red four ways when this PR ran (flagship `next:` cap, stale feeder CAD package, hand-edited generated guide, wall-framing ts-check). Any PR touching those paths inherits the failure; expect it.
