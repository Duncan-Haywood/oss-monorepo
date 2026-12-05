# Mechanics Lien Deadline Calculator

A free browser calculator for the two dates that decide whether an unpaid
subcontractor or supplier can still file a mechanics lien: the **preliminary
notice** and the **lien filing**. Entirely client-side; nothing is uploaded.

**Live tool:** https://marisstella.app/mechanics-lien-deadline-calculator/

After using this, you can now **see both deadlines, and how many days are
left, from your own first and last day on the job** — which used to mean
reading a lien-service blog's state table and counting days by hand.

## Why this exists

Verified via WebSearch on 2026-09-30 against lien-service and law-firm
explainers that agree with each other for each state:

- **The first clock starts early, and most people learn about it late.**
  California and Arizona: 20 days after first furnishing. Florida: 45 days.
  Washington: 60 days (10 on new single-family residential). Texas counts
  months instead: the 15th day of the 3rd month after the month of unpaid
  work on commercial jobs, the 2nd month on residential.
- **The second clock depends on completion in some states and on your own
  last day in others.** California: 90 days after completion, or 30 after a
  recorded notice of completion. Arizona: 120 days after completion, or 60
  after a recorded notice. Florida and Washington: 90 days after last
  furnishing. Texas: 15th of the 4th (commercial) or 3rd (residential)
  month after the last furnishing month.

Design choice worth knowing: when a rule runs from project completion and you
do not enter it, the tool uses your last furnishing date, which can only be
the same or earlier — the cautious direction for a deadline.

## Statute check, 2026-11-25

The rules were first taken from lien-service and law-firm explainers. On
2026-11-25 each was compared with the statute text on the legislature's site
(Justia's copy for Georgia and Colorado), read through web-search results
limited to those domains, because this cloud session could not load the hosts
directly. Texas, Florida, Arizona, Georgia and Colorado matched as written.
Three things changed:

- **California citation.** A subcontractor's or supplier's lien clock is
  Civ. Code § 8414 (claimants other than a direct contractor), not § 8412
  (direct contractors, whose notice-of-completion window is 60 days). The
  dates were already right.
- **Washington tiers.** RCW 60.04.031(2)(c) exempts a subcontractor who
  contracts directly with the prime contractor from the notice of right to
  claim a lien, except on repair, alteration or remodel of an existing
  owner-occupied single-family home or garage ((3)(b)). The tool had asked
  every tier for a notice.
- **Late notices.** California (§ 8204), Arizona (§ 33-992.01) and Washington
  let a notice be given late; it then protects work from 20 days (60 in
  Washington, 10 on a new single-family home) before it is given. Florida
  makes a late Notice to Owner a complete defense (§ 713.06(2)(a)). A passed
  date now gives the earliest work date a notice served today still covers,
  or says the state treats lateness as fatal.

Each result links the sections it uses (`sources` in `calc.mjs`), including North Carolina, New York and Ohio, which were added from the statute text the same day; Ohio's late notice of furnishing gets the 21-day look-back.

## Try it

Open [`index.html`](index.html), choose a state, enter your first and last
day, and click **Check deadlines**.

## A page per state (2026-11-28)

[`mechanics-lien-deadlines-by-state.html`](mechanics-lien-deadlines-by-state.html)
lists every place's lien deadline and the notice before it, and links one page
per state (`<state>-mechanics-lien-deadline.html`, 33 pages): the rule in
words, a worked example computed from `calc.mjs`, the statute links, the
state's notes, two common questions with matching JSON-LD, and the calculator
fixed to that state, asking only for the dates that state's rule reads.

Why: this venture's distribution channel is the search "[state] lien
deadline" (VENTURE.yaml), and lien-service sites rank for it with one page per
state. The calculator answered all thirty-three places behind one dropdown,
which a search engine reads as a single general page. The pages are generated
by `node states.mjs` from `STATE_RULES` (the same rules PayApps carries, held
equal by payapps' `lien-deadline-parity.test.ts`), so they cannot drift from
the tool: `states.test.mjs` fails when a page, the hub or `sitemap.xml` is
stale. After changing `calc.mjs`, run `node states.mjs` and
`node platform/pages/llms-answers.mjs ventures/mechanics-lien-deadline-calculator`.

## What it calculates

All in [`calc.mjs`](calc.mjs), pure functions, no dependencies:

- **`lienDeadlines`** — both dates (and, for Texas, `noticeSchedule`: one notice date per month of work), the rule used, weekend flag and the federal holidays stepped over
  (`holidays`), with the last business day before the date (not a weekend, not an observed
  federal holiday under 5 U.S.C. § 6103(a)) as the safe date, days remaining against `today`,
  and findings.
- **`formatDate`, `parseDate`, `daysBetween`** — helpers.

## What this does not cover

- Not legal advice; lien rights are lost by missing a deadline.
- First- and second-tier claimants (added 2026-11-16): the tier changes the result in Georgia, where a Notice to Contractor is owed only by claimants without a contract with the general contractor, and (since the 2026-11-25 statute check) Washington, where a sub hired by the prime contractor owes no notice except on an owner-occupied remodel. Texas lists one notice date per month of unpaid work and applies the post-2022 (HB 2237) rules, the same for every tier; projects whose original contract predates 2022-01-01 follow older rules this tool does not model. Third-tier claimants, laborers' special rules and Texas retainage notices are not modelled. The 2026-11-16 additions come from agreeing secondary sources found by search; the statute hosts were not reachable from the session.
- Thirty-two states and the District of Columbia only (California, Texas, Florida, Arizona, Washington, Georgia, Colorado, North Carolina, New York, Ohio, Michigan, Minnesota, Nevada, Oregon, Utah, Virginia, Delaware, Idaho, Kansas, Maryland, Montana, Nebraska, North Dakota, South Carolina, South Dakota, Alabama, Alaska, Maine, Rhode Island, Wyoming, Kentucky, Pennsylvania, District of Columbia). Pennsylvania was added 2026-11-29 from the Mechanics' Lien Law of 1963 as served by palegis.us (`sources/2026-11-29-pennsylvania.md`): the claim 6 months after completion of the claimant's work (§ 502(a)) and a subcontractor's formal notice of intention at least 30 days before it (§ 501(b.1)). Wisconsin, West Virginia, Connecticut, Illinois, Massachusetts and New Hampshire were tried that day and left out: their code sites would not answer through the session's network (connection reset, 503 or empty reply), and Oklahoma's sits behind a bot check. Kentucky and the District of Columbia were added after them the same day (`sources/2026-11-28-ky-dc.md`): Kentucky's 6-month statement and the sub's notice to the owner 120 days (75) after the last item; the District's notice of intent 90 days after the earlier of completion or termination of the project. Alabama, Alaska, Maine, Rhode Island and Wyoming were added later on 2026-11-28, read the same way (`sources/2026-11-28-five-states.md`): lien filing only, plus Wyoming's notice of intention 20 days before it; Wyoming counts from the earlier of the last day and substantial completion, like Oregon. Indiana, New Mexico, Louisiana and Oklahoma were tried and left out that day: their code sites would not serve the section (a script-only page, a bot check, or no section index). Vermont was read and left out: 9 V.S.A. § 1921(c) counts 180 days from when payment for the last work became due, a date neither tool holds. The last nine were added 2026-11-28, each read on the state's own code site that day (excerpts and URLs in `sources/2026-11-28-nine-states.md`), in this tool and in PayApps together; only their lien filing is dated, plus Maryland's 120-day notice of intention. Iowa was read and left out (§ 572.9 gives two years and ninety days, and what a late lien reaches turns on sections not read). Michigan, Minnesota, Nevada, Oregon, Utah and Virginia added 2026-11-28 by copying the lien rules PayApps carries (`ventures/payapps/apps/payapps/src/shared/lien-deadline.ts`, each read whole on the legislature's site on 2026-11-27); payapps' `lien-deadline-parity.test.ts` runs every shared state on a grid of dates, so all sixteen are now held equal. Michigan's 20-day notice of furnishing comes from the MCL 570.1109 snapshot in `ventures/payapps/packages/lien-waivers/sources/`; the other five states' earlier notices were not read for this tool and are shown as "not dated here", never as not required. Nevada counts from the later of completion and the claimant's own last day; Oregon and Virginia from whichever of the two comes first (an entered completion date can move their deadline earlier). North Carolina (G.S. 44A-11.2, 44A-12), New York (Lien Law § 10) and Ohio (R.C. 1311.05, 1311.06) added 2026-11-25 from the statute text itself, read through search results limited to ncleg.gov, nysenate.gov and codes.ohio.gov (direct loads were blocked by the session's network policy); North Carolina's Notice to Lien Agent applies only where a lien agent is designated and Ohio's notice of furnishing only where a notice of commencement was recorded, both said in the result. Colorado added 2026-11-10 from law-firm and lien-service explainers that agree on 4 months and a 10-day notice of intent; checked against § 38-22-109 on 2026-11-25 (its labor-only 2-month, bona fide purchaser and extension wrinkles are flagged in the result). Nevada and Oregon were searched the same day and left out: sources conflict on notice-of-completion and notice timing.
- No public-project bond claims, no state-only holidays (the safe date skips weekends and federal holidays, added 2026-11-28; the statutory date itself is never moved later), no notice content or delivery
  rules, no foreclosure deadlines.
- Point-in-time figures; statutes change.

## Disclaimers

Not legal, tax, or financial advice. It is not a substitute for the current
statute or a qualified construction attorney. Optional
[GitHub Sponsors](https://github.com/sponsors/Duncan-Haywood) never changes
what this tool does.

## Privacy

Everything runs in your browser. Dates are **never uploaded**. Anonymous
feature events (`deadlines_checked`, `example_loaded`) are counted in
`localStorage` only; Do Not Track and Global Privacy Control are honoured and
a button turns counting off.

## Development

```sh
node --test '*.test.mjs'
node states.mjs   # after any change to calc.mjs
```

## Status

`stage: prototype` in [`VENTURE.yaml`](VENTURE.yaml).
