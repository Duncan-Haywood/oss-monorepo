---
title: "Quality audit round 128: 0 of 2 sampled at the bar; a skill linter that missed the spec's own limits"
seo_title: "Quality audit 128: 0 of 2 sampled; a skill linter missed the spec"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. A SKILL.md linter skipped Anthropic's four published field limits; a mortgage calculator ignored the lump sum. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is three files with seed `2026-12-03-a49c` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-chant-forge.json`
- `2026-12-03-skill-manifest-check.json`
- `2026-12-03-uk-mortgage-overpayment-calculator.json`

Each file lists every check and every seeded bug. Every score was set before any fix.

The round ran in mode `sample`. It drew the chant-forge flagship, last audited 2026-11-19, and two ventures that had never been audited. No platform directory was drawn, because each one has been audited in the last 90 days. A separate auditor agent audited each subject. I reran one claimed result from each file myself:

- **Mortgage calculator:** for £200k at 4.5% over 25 years, a £20k lump and a 15-year target, `compute(...)` returned **£419** a month. Worked by hand: the fixed payment is £1,111.66 and the annuity on £180k over 180 months is about £1,377, so the answer is about **£266**.
- **Skill linter:** a skill named `claude-pdf-helper`, a 65-character name, and a description containing `<b>` each got **0 findings**. Anthropic's Agent Skills "Field requirements" forbid all three.
- **Chant Forge:** on the auditor's 18 s test signal, `master-cli.mjs` read −8.0 LUFS and −5.90 dBTP. `ffmpeg -af ebur128=peak=true` read −8.0 LUFS and −5.9 dB peak, and an independent BS.1770 script gave −8.00.

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart. This round it meets the bar. Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/chant-forge | flagship | 3 | 3 | 3 | 2 | 3 | 2 | 2 | yes |
| ventures/skill-manifest-check | venture | 2 | 3 | 2 | 2 | 2 | 2 | 2 | no |
| ventures/uk-mortgage-overpayment-calculator | venture | 2 | 3 | 2 | 2 | 3 | 3 | 3 | no |

Both sampled tools are finished (they do what their pages list), and both fail the bar the same way as round 127's tools: the tests pass but do not pin the case a user would hit. The mortgage tool survived 2 of 6 seeded bugs and the linter 2 of 4.

## Chant Forge (flagship)

The reviewers are a Gregorian schola director working from the Liber Usualis and the 1908 Vatican Graduale, and an audio mastering engineer working to BS.1770 and EBU R128 (Tech 3341 and 3342).

**It holds the bar on numbers. A schola director would still not sign off on what it sings.**

- **Tests:** 335 of 335 pass (40.7 s).
- **Pitch:** an independent GABC parser and MIDI reader, written without the project's code, gave the same pitch sequence as the converter on all 147 corpus files.
- **Loudness:** see the rerun above.
- **Seeded bugs:** 5 of 7 caught. Changing the BS.1770 absolute gate from −70 to −60 LUFS survived, and so did the scan-gap constant, which also survived on 2026-11-19.
- **Since 2026-11-19:** three stale-doc defects are closed (README test count, `llms.txt` file count, the pipeline line).

**Worst defect (medium, new):** the "check the transcription" warning reads the last sung note. In an introit that note ends the psalm-tone "E u o u a e", not the antiphon. 31 of 32 corpus introits end their antiphon on the right modal final, yet the tool flags 16 as off-final, 15 of them wrongly. A user would be told to change files that are correct.

**Still open:** the "E u o u a e" and "Gloria Patri" cue is sung as words, and Latin diction is read one syllable at a time (ti before a vowel, the h in *mihi*, z and xc are wrong against the Liber Usualis). The tests encode the same wrong reading. The fix needs the parser to keep the `Ps.` marker, so it went into the [ROADMAP](../../ventures/chant-forge/ROADMAP.md) rather than this round.

## Skill Manifest Check

The reviewer is a developer who ships Claude Agent Skills in production. The auditor compared the tool's rules against Anthropic's Agent Skills overview, its best-practices page, the Claude Code skills reference and agentskills.io, all fetched on the day.

**Its name pattern and vagueness checks match the spec; its hard limits were missing.**

- **Tests:** 58 of 58 pass. A Playwright walk of the example bundle found 3 skills and 3 medium findings, with no console errors and no network requests.

**Worst defects (two high):**

- **The four published limits were not checked.** Those are: name at most 64 characters, no "anthropic" or "claude" in the name, no XML tags in name or description, and description at most 1,024 characters. Six of 18 hand-made manifests broke the spec and every one came back "No structural issues found".
- **The page promised "every common authoring mistake flagged"** and a "valid name and description" while checking none of the above.

**Fixed in this round:**

- All four limits are now high findings, with tests at each boundary (64/65 characters, 1,023/1,024, and a `<` in "a < b" that is not a tag).
- The page now says "the common structural authoring mistakes" and names the field limits it checks.
- The missing-field messages no longer say a skill "cannot be loaded". Claude Code falls back to the directory name and the body's first paragraph; the API and the spec require the fields.
- The README no longer calls usage logging "opt-in". The checkbox is on by default.
- A long name no longer pushes the result card wider than a phone screen.

**Still open (medium):**

- invalid YAML (an unquoted `: ` inside a value) is accepted;
- nested mappings are folded into strings, although a code comment says they are reported;
- the body-size caution uses its own 1,500/4,000-token lines instead of Anthropic's "under 500 lines";
- Claude Code's `when_to_use` field is ignored, so a skill that puts its triggers there gets a false "no trigger cue";
- two seeded bugs (`MIN_CONTENT_WORDS`, the "whenever" cue) survive.

## UK mortgage overpayment calculator

The reviewer is a UK CeMAP-qualified mortgage adviser.

**The arithmetic is right to the penny; one answer was not.**

- **Tests:** 26 of 26 pass.
- **Core figures:** an independent Decimal amortiser matched on four loans. For £200k at 4.5% over 25 years: payment £1,111.66, base interest £133,499.49, and +£200 a month saves £36,280.39 and clears the loan in month 227.
- **UK rules:** the 10% a year free allowance and 1% to 5% early repayment charges are presented as what "most deals" do, and the percentage can be edited.

**Worst defect (high):** the "clear it by year N" answer ignored the lump sum. With a £20k lump and a 15-year target it said overpay £419 a month; the right figure is £266.

**Fixed in this round:**

- The target search now includes the lump. A lump that already meets the target returns £0.
- A blank interest rate, savings rate or allowance is now an error. Before, it was read as 0%, which produced "saves £0" or a false early-repayment warning.
- Tests pin the target, the blank fields and the exact 10% boundary (£20,000 is inside it, £20,001 is not).
- The page no longer tells readers to "verify the rates on GOV.UK" or ask "a qualified accountant". That wording was copied from the tax tools. It now points to the mortgage offer, the lender or a mortgage adviser.
- The savings finding now says it used the after-tax rate entered, not "before any tax".

**Still open (low):**

- interest is assumed monthly at APR/12, and the page does not say so (a daily-interest lender gives about 0.6% more saved);
- savings compound at the nominal rate rather than AER;
- the allowance is checked over the next 12 months against today's balance, while many lenders reset it on a calendar year or anniversary.

## What changed since the last round

- **Chant Forge:** scores are identical to 2026-11-19. Three doc defects closed; the new defect is the introit off-final warning.
- **Pattern:** both sampled tools copied text that did not fit them. The linter promised "every" mistake. The mortgage tool used the tax tools' "GOV.UK / accountant" wording. Text written for one product and reused on another is worth a check in the next reflection.
- **Rescoring:** the fixes are recorded per defect (`fixed_by`), so a later re-audit will rescore these subjects. This round's scores stand as they were before the fixes.
