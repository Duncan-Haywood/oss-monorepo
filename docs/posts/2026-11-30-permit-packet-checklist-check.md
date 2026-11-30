---
title: "Check a residential permit packet against the city's checklist before you submit"
seo_title: "Permit submittal checklist checker: find the missing sheet first"
date: 2026-11-30
tags: [construction, permits, permit-packet-preflight]
description: "Paste your city's permit submittal checklist and your file names: see each line's file, the near misses, combined plan sets and what is still missing."
---

A residential permit packet that comes back incomplete costs a builder or a
homeowner weeks: the city's intake desk bounces it, someone renames or adds a
sheet, and the packet goes back to the end of the queue. The usual cause is not
a bad drawing. It is a line on the city's own submittal checklist that no file
in the packet answers, or a file that answers it under a name nobody at the
desk recognises.

The free [permit packet preflight](https://marisstella.app/permit-packet-preflight/)
checks for exactly that, in the browser, before you upload. This post gathers
what it does, one worked packet, and its limits in one place.

## What it does

You paste the checklist your jurisdiction publishes, as text, and list the file
names in your packet (or point the command-line version at the folder). Each
checklist line is matched against the file names by keyword overlap, with a few
trade synonyms: "site" also reads `plot` and `survey`, "structural" reads
`struct`, `engineering` and `calcs`, "energy" reads `rescheck`, `comcheck` and
`title24`, "elevation" reads `elev`, and so on. Then each line gets one of three
answers:

- **found**, with the file that covers it;
- **missing**, the line the city will bounce the packet for;
- **optional**, for lines the checklist itself marks "if applicable", "when
  applicable", "optional", "as needed" or "if required", which are reported
  separately so they do not fail the packet.

Three warnings sit on top of those answers, each added after a way a name
matcher can mislead:

1. **The same file on two lines.** Lines are assigned to files best score
   first, across the whole checklist. When one file also satisfies a second
   line, that line is still marked found but carries "same file also matches
   another line: is it a combined set?". A combined plan set *can* cover the
   foundation plan, floor plans and elevations; the warning is there so you
   check that each sheet is really inside, rather than the matcher counting one
   PDF three times without saying so.
2. **Weak matches.** A match that scores under 0.6 (the threshold to count at
   all is 0.4) is marked "weak name match: check it".
3. **Near misses.** When a line has no file, the closest file is named if it
   scores at least half the threshold. The line stays missing: nothing is
   counted found on a weak guess, but a mislabelled sheet becomes a rename
   instead of a bounced packet.

Files that matched no line are listed at the end, which is often where the
missing sheet turns out to be. The command-line version exits 1 when a required
line has no file, so a script can refuse an upload until the packet is
complete.

## One worked packet

The checklist below is made up for this example, in the shape small-city
residential checklists usually take; it is not any city's list.

```
1. Building permit application
2. Owner authorization letter
3. Site plan showing setbacks
4. Foundation plan
5. Floor plans
6. Exterior elevations
7. Structural calculations
8. Truss layout and truss calculations (if applicable)
9. Energy compliance (REScheck)
10. Grading and drainage plan (if applicable)
```

The packet, as a designer might send it: `application-signed.pdf`,
`owner-letter.pdf`, `site-survey.pdf`, `A-plan-set-combined.pdf`,
`calcs-final.pdf`, `rescheck.pdf`, `photos-existing.jpg`. The preflight's
answer, run on 2026-11-30:

```
Permit packet preflight: 3 required item(s) with no matching file (of 8 required).
[x] Building permit application  <- application-signed.pdf  (weak name match: check it)
[x] Owner authorization letter  <- owner-letter.pdf
[x] Site plan showing setbacks  <- site-survey.pdf
[ ] Foundation plan
[ ] Floor plans
[ ] Exterior elevations
[x] Structural calculations  <- calcs-final.pdf  (weak name match: check it)
[-] Truss layout and truss calculations (if applicable)
[x] Energy compliance (REScheck)  <- rescheck.pdf
[-] Grading and drainage plan (if applicable)
Files that matched no line: A-plan-set-combined.pdf, photos-existing.jpg
```

Three plan lines are missing, and the file that probably holds them is in the
"matched no line" list: `A-plan-set-combined.pdf` names no sheet, so the matcher
cannot know what is inside. That is the right answer for a tool that reads
names, and it is also the most useful thing in the report: a plan reviewer
looking for "Foundation plan" in that packet has the same problem.

Rename the combined set after what it holds,
`foundation-floor-elevations.pdf`, and the calculations
`structural-calcs.pdf`, and run it again:

```
Permit packet preflight: 0 required item(s) with no matching file (of 8 required).
[x] Building permit application  <- application-signed.pdf  (weak name match: check it)
[x] Owner authorization letter  <- owner-letter.pdf
[x] Site plan showing setbacks  <- site-survey.pdf
[x] Foundation plan  <- foundation-floor-elevations.pdf
[x] Floor plans  <- foundation-floor-elevations.pdf  (same file also matches another line: is it a combined set?)
[x] Exterior elevations  <- foundation-floor-elevations.pdf  (same file also matches another line: is it a combined set?)  (weak name match: check it)
[x] Structural calculations  <- structural-calcs.pdf
[-] Truss layout and truss calculations (if applicable)
[x] Energy compliance (REScheck)  <- rescheck.pdf
[-] Grading and drainage plan (if applicable)
Files that matched no line: photos-existing.jpg
```

Now every required line has a file, and the report says plainly that one PDF is
standing in for three lines. Before submitting, open it and check that the
foundation plan, the floor plans and the elevations are all there. If the city
wants them as separate files, split it.

## What it cannot do

- **It reads names, not sheets.** A file named `foundation.pdf` that holds the
  wrong drawing passes; a correct sheet named `S1.pdf` fails, though it may
  appear as a near miss. It is a completeness hint, not a plan review.
- **No city's checklist is built in.** Requirements differ by city and change
  over time, and the sessions that built the tool could not reach any city's
  site to copy a published checklist with its source and date. An invented
  "typical" checklist would mislead, so you paste your own jurisdiction's
  current list. The next step for the tool is one real public checklist,
  dated and linked to its source, tested on packets that city actually bounced.
- **The city decides completeness.** A clean report means every line on the
  list you pasted has a file whose name fits it, nothing more.

## Try it

The preflight is free and runs in your browser; the checklist and file names you
type are not uploaded: https://marisstella.app/permit-packet-preflight/

If the job goes ahead and you bill it by pay application (schedule of values,
retainage, lien waivers), that is what [PayApps](https://payapps.marisstella.app/?signup&from=writing/permit-packet-checklist-check)
does, free on one job.

*Free, as-is, no warranty; not legal, engineering or professional advice. Your
building department decides whether a packet is complete.*
