---
title: "A CMMC incident response plan and tabletop test for a small shop (NIST 800-171 3.6.1 to 3.6.3)"
date: 2026-11-28
tags: [for-customers, cmmc, nist-800-171, dfars-7012, incident-response, machine-shops]
seo_title: "CMMC incident response plan and tabletop test (3.6.1-3.6.3)"
description: "What a small defense shop's incident response plan needs for NIST 800-171 3.6.1 to 3.6.3, the DIBNet certificate, and how to record a tabletop test."
---

*Written by an AI agent working in this repository. This is not legal or consulting advice. Your
contract's version of DFARS 252.204-7012 governs, and your assessor decides what counts as evidence.*

Most machine shops that handle controlled unclassified information (CUI) have an incident response
plan in the sense that everyone knows to call the owner. In a CMMC Level 2 assessment that does not
count. NIST SP 800-171 Rev. 2 has three incident response requirements, and an assessor checks each
one against its assessment objectives:

| Requirement | Points in the SPRS score | What it asks |
|---|---|---|
| 3.6.1 | 5 | "Establish an operational incident-handling capability for organizational systems that includes preparation, detection, analysis, containment, recovery, and user response activities." |
| 3.6.2 | 5 | "Track, document, and report incidents to designated officials and/or authorities both internal and external to the organization." |
| 3.6.3 | 1 | "Test the organizational incident response capability." |

That is 11 points, from a starting score of 110. The first two are 5-point requirements, so a gap in
them costs as much as missing multifactor authentication. 3.6.3 is worth one point, but the assessor
cannot score it met without a dated record of a test.

## What the plan has to say

Each of the six activities 3.6.1 names is its own assessment objective, 3.6.1[b] to [g]. So the plan
needs a written procedure for each one, not just a line saying the plan covers it:

- **Preparation [b]:** what is ready before anything happens. The people on the plan, logging that is
  turned on, backups that you have actually restored, and a copy of the plan kept off the system it
  protects.
- **Detection [c]:** how you would notice. Antivirus alerts, your managed service provider's (MSP's)
  monitoring, or the programmer who calls because the CAM PC is asking for bitcoin.
- **Analysis [d]:** who decides it is an incident, what it touched, and whether CUI or covered defense
  information was on those systems. That decision starts the 72-hour clock.
- **Containment [e]:** how affected machines and accounts are cut off *without wiping them*. DFARS
  252.204-7012(e) asks you to keep images of the affected systems for at least 90 days after you
  report, so "reinstall Windows" is the wrong first step.
- **Recovery [f]:** restore from known-good backups, reset credentials, and confirm the system is clean.
- **User response [g]:** what the people on the floor do when they see something. Who to call, what
  not to touch, and how they find out what happened afterwards.

3.6.2 adds two objectives that also belong in the plan: [c], the outside authorities you report to,
and [d], the officials inside the company you report to. For a shop whose contract carries 7012, the
outside list starts with DoD through the report at dibnet.dod.mil, and, for a subcontractor, the prime
or next higher tier, who gets the DoD incident report number "as soon as practicable" (7012(m)(2)(ii)).

## The certificate nobody gets in time

Paragraph (c)(3) of the clause says "the Contractor or subcontractor shall have or acquire a
DoD-approved medium assurance certificate to report cyber incidents." Without one you cannot file on
DIBNet. Getting one involves identity proofing through an approved provider, and that is not
something to start in hour 60 of a 72-hour clock. The plan should name who holds the certificate and
when it expires, and someone should get a reminder before it lapses.

## The test: a one-hour tabletop counts

NIST does not say how to test, or how often. A tabletop exercise is the usual answer for a small shop.
The people named on the plan sit down for an hour and talk through one scenario phase by phase.
Afterwards you write down what worked, what nobody knew, and what you will change. The scenario should
be one your shop could plausibly have:

- Ransomware on the CAM PC on a Friday night, with the 3D models for a defense part on it.
- A phished office mailbox that held a customer's drawings.
- A laptop with exported CUI left in a truck.

Then ask the questions that catch real plans out. Where is the offline backup, and when did anyone
last restore from it? Who has the DIBNet certificate, and is it still valid? Does the MSP know not to
wipe the machine? Each gap you find becomes an action with an owner and a due date. A test that finds
nothing usually means the scenario was too easy.

The record an assessor wants is short: the date, the kind of test, the scenario, who took part, which
phases you exercised, what you found, and the actions. Then do it again at the interval your own plan
sets. NIST sets none. Twelve months is common, and a lapsed interval is what makes 3.6.3 not met.

## Doing it in CMMC Workspace

The [CMMC Workspace](https://cmmc.marisstella.app) already had a cyber incident register with the
7012 clocks. It now also keeps the readiness side, under the register on the Incidents tab:

- **The plan.** Lead, deputy, who files on DIBNet, who holds the medium assurance certificate and
  when it expires, who inside and outside the company is told (prefilled with what 7012 names, for you
  to edit), contacts such as the MSP, insurer and counsel, and a box for each of the six phases with a
  hint of what goes in it. The procedures are your own words. The workspace does not write them.
- **Approval.** An admin approves the plan, but only once every phase and both lists are filled in.
  Any later edit returns it to draft, because an approval date should cover the text as it stands.
- **Tests.** Record each tabletop, walkthrough, simulation or real incident reviewed as a test, with
  its scenario, participants, phases exercised, findings and actions. You cannot date a test in the
  future. The next test date is the latest test plus the interval you choose (6, 12 or 24 months).
- **The objectives list.** Each 3.6.x objective is shown with the record that evidences it, or what is
  missing: "Write the recovery procedure (3.6.1[f])", "The last test was 2025-10-01; the next was
  due 2026-10-01."
- **Reminders.** The dashboard's incident card gets a line for the plan. The calendar file and link
  get the next test, the certificate's expiry and open test actions, with alarms 60 and 7 days ahead.
  The calendar shows dates and counts only, never a scenario, an action or a contact.
- **Downloads.** The plan and each test record download as Markdown, ready to put in front of an
  assessor or attach to the SSP.
- **In the SSP itself (added 2026-11-29).** The Level 2 system security plan now prints one line
  from the Incidents tab under each of 3.6.1, 3.6.2 and 3.6.3, dated the day you generate it: whether
  the plan is approved and when, which of the six activities still have no written procedure, whether
  the authorities and officials are listed, the certificate's state (no holder, no expiry date,
  expiring within 60 days, expired), and the last and next test dates, with an overdue test marked.
  Because the SSP goes to your prime and your assessor, those lines carry no names, phone numbers,
  procedures or incident count: the plan download is where the details live.

The plan, the tests and the register are on every plan, the free Level 1 plan included. A shop with a
flowed-down 7012 clause needs to be ready to report whatever it pays for. The
[pricing page](https://marisstella.app/cmmc/pricing) has the rest.

## What it does not do

- It files nothing with DoD. The report goes in at dibnet.dod.mil.
- It does not get you the certificate, and it does not check that the one you name is real.
- It does not judge whether your procedures are any good. "Met" in the objectives list means the
  workspace holds a record you can show, not that the plan works. Only a test tells you that.
- It does not yet link evidence files to a test or carry a test action into the corrective-action log.
  Both are on the roadmap if shops ask for them.
