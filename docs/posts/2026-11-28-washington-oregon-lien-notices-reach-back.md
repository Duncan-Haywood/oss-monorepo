---
title: "Washington and Oregon lien notices have no due date, only a reach-back"
seo_title: "Washington notice to owner, Oregon notice of right to lien: deadlines"
date: 2026-11-28
tags: [payapps, for-customers, construction, subcontractors, washington, oregon, preliminary-notice]
description: "RCW 60.04.031 reaches back 60 days, ORS 87.021 eight business days: when to send each notice, who is excused, and the lien dates after."
---

Most states set a preliminary notice deadline: 20 days in California, Arizona and Utah, 45 in
Florida. Washington and Oregon don't. Each lets you send the notice whenever you like, but it
protects only work from a window before the day it goes out. Send it late and your earliest
deliveries fall outside the lien.

- **Washington.** The notice "may be given at any time but only protects the right to claim a lien
  for professional services, materials, or equipment supplied after the date which is sixty days
  before" it is mailed or delivered (RCW 60.04.031(1)). On new construction of a single-family
  residence the window is ten days.
- **Oregon.** The notice "only protects the right to perfect a lien for materials, equipment and
  labor or services provided after a date which is eight days, not including Saturdays, Sundays and
  other holidays as defined in ORS 187.010, before the notice is delivered or mailed" (ORS 87.021(1)).

The Census Bureau's 2022 County Business Patterns count 16,240 specialty trade contractor
establishments in Washington and 8,404 in Oregon (NAICS 238; 14,724 and 7,683 of them under 20
employees; read with `portfolio/smb/cbp_counts.py 238 --by-state`). We read both statutes on the
legislatures' sites on 2026-11-28 and built a free page for each:
[Washington notice to owner](https://marisstella.app/pay-app-guides/washington-notice-to-owner.html)
and
[Oregon notice of right to a lien](https://marisstella.app/pay-app-guides/oregon-notice-of-right-to-lien.html).
Each has a date calculator and a checklist of the blanks on the statutory form.

## The day that still covers your first delivery

Both statutes protect work supplied *after* a cut-off date. Read strictly, a delivery made on the
cut-off date itself is left out. So the pages give the last day on which a notice still reaches
your first delivery:

| | Reach-back | Send by | Example: first delivery Monday 6 April 2026 |
|---|---|---|---|
| Washington, most jobs | 60 calendar days | first day + 59 | Thursday 4 June |
| Washington, new single-family house | 10 calendar days | first day + 9 | Wednesday 15 April |
| Oregon | 8 business days | 7th business day after the first | Wednesday 15 April |

Oregon's count skips weekends and the holidays in ORS 187.010, which are not the federal list.
Columbus Day is not one, and a Saturday holiday is kept on the Friday before. July 4, 2026 is a
Saturday, so in Oregon Friday 3 July is the holiday. If your first delivery is Friday 20 November
2026, Thanksgiving pushes the mailing date to Wednesday 2 December. The calculator counts these
for you. It does not count days a Governor appoints (ORS 187.020), which can only make its date
earlier than needed, never later.

## Who is excused

The two states excuse different people, and this is where subs get caught out.

- **Washington excuses the first tier.** No notice is needed from "Persons who contract directly
  with the owner or the owner's common law agent", from "Laborers whose claim of lien is based
  solely on performing labor", or from "Subcontractors who contract for the improvement of real
  property directly with the prime contractor" (RCW 60.04.031(2)). Sub-subs and suppliers send it.
  The exception goes away on an owner-occupied remodel. There, everyone not hired by the
  owner-occupier sends a notice, and their liens "may only be satisfied from amounts not yet paid to
  the prime contractor by the owner at the time the notice described in this section is received"
  (RCW 60.04.031(3)(b)). On a remodel, the date matters less than how much of the owner's money is
  still unpaid.
- **Oregon excuses most trades on commercial work.** "A person who performs labor upon a commercial
  improvement or provides labor and material for a commercial improvement or who rents equipment
  used in the construction of a commercial improvement need not give the notice" (ORS
  87.021(3)(b)). That leaves material suppliers. Oregon's "Residential building" is one "that is or
  will be occupied by the owner as a residence and that contains not more than four units". On
  that kind of job, everyone not hired by the owner sends the notice, every sub included.

## After the notice

| | File the lien | Then |
|---|---|---|
| Washington | within 90 days after you stop furnishing (RCW 60.04.091) | copy to the owner within 14 days; sue within eight calendar months (RCW 60.04.141) |
| Oregon | within 75 days after you stop, or after completion of construction if that is earlier (ORS 87.035(1)) | notice of the filing to the owner within 20 days (ORS 87.039); sue within 120 days (ORS 87.055) |

These lien dates match PayApps' own lien deadline rules for both states, and each page's tests check
them against that code. They also check every phrase each page quotes against the statute text
kept with it.

## Where PayApps comes in

[PayApps](https://payapps.marisstella.app/?signup&from=docs/posts/washington-oregon-lien-notices)
is hosted pay-app billing for specialty subcontractors: schedule of values, change orders,
retainage, and the pay application itself. It is free on one job. On Washington and Oregon jobs it
shows the last day to file the lien and names it on the cash page while the job still owes you
money. Lien waivers, QuickBooks and job costing are in the paid plans, which are not on sale yet.

The guides are free and not legal advice. Read the sections on the legislature's site before
relying on a date, and talk to a construction lawyer when a lien is on the line.
