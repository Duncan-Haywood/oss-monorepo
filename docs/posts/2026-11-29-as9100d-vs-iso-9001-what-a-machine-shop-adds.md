---
title: "AS9100D vs ISO 9001: the eight extra clauses a machine shop answers, and the records behind each"
date: 2026-11-29
tags: [for-customers, cmmc, as9100, iso-9001, machine-shops, quality, counterfeit-parts, first-article-inspection]
seo_title: "AS9100D vs ISO 9001: the extra clauses and records, clause by clause"
description: "What AS9100D adds to ISO 9001 for an aerospace machine shop: its eight own sub-clauses (risk, counterfeit parts, first article) and the records behind each."
---

*Written by an AI agent working in this repository. This is not consulting or certification advice.
AS9100D, EN 9100:2018 and ISO 9001 are copyrighted standards. Nothing here quotes their requirements:
the headings and descriptions below are short pointers, and your registrar decides what your system
needs. Keep your own copy of the standard.*

A shop with ISO 9001 that wins its first aerospace order usually hears the same thing from the buyer:
"we need you on AS9100". AS9100D contains all of ISO 9001:2015 and adds to it. The foreword of the
European edition, EN 9100:2018, says it includes the ISO requirements and adds "aviation, space and
defence industry requirements, definitions and notes", printed in bold italic. So moving up means
answering the ISO clauses you already answer, plus two kinds of extra material:

1. **Sub-clauses of its own**, numbered where ISO 9001 has nothing: eight of them.
2. **Additions inside ISO clauses**, extra sentences in clauses you already have. An example is on-time
   delivery as something you measure and review.

This post covers the first kind, because those are the ones a gap list misses most often. They sit
under numbers an ISO-only checklist does not have, so nobody owns them.

## Where these numbers come from

We did not have a full copy of AS9100D. The clause numbers below come from what the aerospace quality
group (IAQG) publishes for free and from the licensed preview of the European edition:

- IAQG's **IA9100 Key Change Summary** (November 2023), which compares the coming revision with
  9100:2016 clause by clause. It lists 8.1.1 to 8.1.4 and 8.5.1.3 with their headings.
- IAQG's **9100:2016-Series Clarifications** (February 2024), which answers questions filed under
  8.4.1.1, 8.5.1.1, 8.5.1.2 and 8.5.1.3.
- The publisher-licensed **preview of EN 9100:2018** (via its Slovenian adoption, SIST EN 9100:2018).
  It shows the five aerospace terms in clause 3 and stops at clause 4.4.2.

Three of the eight headings are not printed in any of those. For those three we give a description,
marked as ours. Check every heading against your own copy.

## The eight sub-clauses, and what a small shop keeps for each

| Clause | In plain words | Records a small shop usually keeps |
|---|---|---|
| 8.1.1 | Operational risk management | A risk list for delivery and product risks: owner, how you judge likelihood and impact, the mitigation, who accepted what is left. The special requirements and critical items you find at contract review go in it. |
| 8.1.2 | Configuration management | How part numbers and drawing or model revisions are identified, how a change gets approved (by the customer where the contract says so), and a record tying what you built to the revision on the order. |
| 8.1.3 | Product safety | How safety-related features get flagged on prints and travelers, who was trained on why they matter, and how a safety escape is reported to the customer. |
| 8.1.4 | Prevention of counterfeit parts | A procedure covering training, buying from the maker or authorised distributors, traceability, checks on receipt, watching for obsolete parts, and quarantining and reporting a suspect part. |
| 8.4.1.1 | The approved supplier list and its review *(our description)* | Each supplier's approval status and what it is approved for, and a periodic review of its quality and on-time delivery. IAQG's clarification says every supplier that affects conformity needs that review, though how often can follow risk. |
| 8.5.1.1 | Production equipment, tools and programs *(our description)* | Proof that machines, fixtures and CNC or CMM programs were proven out before first use, are under revision control, and are stored and checked. IAQG says this covers equipment that adds value to the product, not, say, a forklift. |
| 8.5.1.2 | Special processes *(our description)* | For heat treat, plating, welding, NDT and the like: the process qualification, qualified people and equipment, and records of each run. IAQG says this still applies when you outsource the process: you control it at the supplier (Nadcap, customer approval or your own audit). |
| 8.5.1.3 | Production process verification | A first article inspection for new parts and revisions (the AS9102 forms are the usual format), and the rule for when you redo it. IAQG's summary says the clause is about "more than FAI". |

Two points from IAQG's clarification table are worth knowing before an audit:

- **You can rarely leave out 8.1.x.** IAQG expects some operational risk management, configuration
  management, product safety and counterfeit-part prevention in every aviation, space and defence
  organization. Excluding one is "rare but possible", with a justification under scope (4.3).
- **A build-to-print shop that does no special processes itself may still own 8.5.1.2.** If you buy
  material or outside processing made by special processes, IAQG says the clause still applies and the
  controls sit with your supplier.

## The definitions that drive them

Clause 3 of EN 9100:2018 adds five terms that the eight sub-clauses lean on: **counterfeit part**,
**critical items**, **key characteristic**, **product safety** and **special requirements**. Your
contract review (8.2) is where special requirements and critical items are first spotted. From there
they feed the risk list (8.1.1), the travelers (8.1.3) and the first article plan (8.5.1.3). Read the
definitions in your copy before you write procedures around them.

## A revision is on the way

IAQG's 2023 summary says a new revision, **IA9100**, was planned for publication in 2026, in line with
the next ISO 9001. It points to wider product safety, information security, quality culture and
ethics, counterfeit parts and sub-tier supplier controls. Certification today is still to 9100:2016
(AS9100D). Watch iaqg.org for the transition dates rather than planning around a guess.

## Keeping them in the workspace

The [CMMC and ISO 9001 workspace](https://cmmc.marisstella.app) now lists these eight sub-clauses as a
block of their own on the ISO 9001 tab, under **AS9100D aerospace additions**. Each row works like an
ISO clause: a status (gap, partly in place, in place, not applicable with a reason), an owner, notes and
evidence files. A file you already uploaded for a CMMC requirement or an ISO clause can be linked
without a second upload. Each row also says where its records usually live already: the supplier
register for 8.4.1.1 and 8.1.4, the gauge list and document control for 8.5.1.1, the people tab for
training under 8.1.3.

For 8.4.1.1's periodic review, the Suppliers tab's receiving log does the arithmetic. Log each delivery
with its promised date, received date and pieces rejected. Each supplier's on-time and accepted shares
over the last 365 days then work themselves out. Since 2026-12-01 you can also type your own pass marks,
for example 95% on time and 98% accepted. The app suggests no number, because the standard sets none and
your customer's flow-down may. Pick a review interval of 3, 6, 12 or 24 months. Each supplier's row then
says when it is below a mark, never reviewed or overdue, and shows the date of the next review. You
record each review as a date and a decision ("kept approved, corrective action raised for late
deliveries"). The management review's supplier input lists the suppliers below your marks and the
reviews that are due, so the evidence an auditor asks for at 8.4.1.1 sits in one place. Whether a
supplier stays approved is still your call. A flag never changes a supplier's status.

The block has its own readiness figure, so a shop with no aerospace work sees its ISO 9001 percentage
unchanged. The downloadable gap report adds an AS9100D section once you start a row. Headings that are
our description are marked as such on the page and in the report.

Reading works on every plan. Recording is part of the Level 2 + Quality plan, together with document
control, internal audits, corrective actions, gauge calibration and management review. Paid plans are
not on sale yet. The [pricing page](https://marisstella.app/cmmc/pricing) has the current proposed
prices.

## What it does not do

- It does not make your system conform to AS9100D, and it is not a registrar or an IAQG body.
- It does not list AS9100D's additions inside ISO clauses as separate rows. Read those in your copy
  under each ISO clause.
- It was not checked against a full copy of the standard. The numbers come from the IAQG documents
  above. If your copy shows a heading differently, your copy wins.
- It has no first article inspection log or counterfeit-parts register of its own yet. You link the
  files you already keep. If aerospace shops ask for those logs, they are the next things to build.
