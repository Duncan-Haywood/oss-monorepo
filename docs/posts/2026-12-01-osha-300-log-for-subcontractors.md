---
title: "The OSHA 300 log for subcontractors: who keeps it, what the 300A totals, and when to file"
seo_title: "OSHA 300 log and 300A for subcontractors: rules and dates"
date: 2026-12-01
tags: [payapps, for-customers, construction, subcontractors, osha, safety]
description: "29 CFR 1904 for a trade contractor: more than ten employees means a log, 20 or more means filing the 300A by March 2, and every case needs a 301 incident report. What counts, what to post, what to keep."
---

A GC's prequalification form asks for your OSHA 300A. The 300A is the year-end summary of a log you
were meant to keep all year, the OSHA 300. Here is what part 1904 of title 29 asks of a trade
contractor, quoted from the regulation as the eCFR published it (we read it on 2026-12-01), and the
log we built into PayApps to keep it.

**Who keeps the log.** "If your company had 10 or fewer employees at all times during the last
calendar year, you do not need to keep OSHA injury and illness records" (§ 1904.1(a)(1)). Go past ten
at any point in the year and next year's log is required. Construction is not on the list of
partially exempt industries, so the trade doesn't excuse you. Every employer, whatever its size,
reports a death within eight hours and an in-patient hospitalization, amputation or loss of an eye
within 24 (§ 1904.39).

**One log for every job.** A job site that lasts under a year doesn't need its own log: "You may keep
one OSHA 300 Log that covers all of your short-term establishments" (§ 1904.30(b)(1)). For most subs,
that means one company log.

**What goes on it, and how fast.** Each recordable case goes on "within seven (7) calendar days of
receiving information that a recordable injury or illness has occurred" (§ 1904.29(b)(3)). Each case
gets one outcome, the most serious one: a job transfer or restriction is checked only "when an
injury or illness involves restricted work or job transfer but does not involve death or days away
from work" (§ 1904.7(b)(4)). Days are calendar days, weekends included, counted from the day after
the injury, and "entering 180 in the total days away column will be considered adequate" for a longer
absence (§ 1904.7(b)(3)(vii)). A December injury whose days run into January stays on the year it
happened.

**Privacy cases.** Six kinds of case leave the name off the log, and the rule calls that list
complete: intimate body parts, sexual assault, mental illness, HIV, hepatitis or tuberculosis,
contaminated needlesticks and sharps, and other illnesses where the employee asks
(§ 1904.29(b)(7)-(8)). On the log you "enter 'privacy case' in the space normally used for the
employee's name", and keep the names on a separate confidential list.

**The 300A and the dates.** At year end you total the columns ("if you had no recordable cases, enter
zeros for each column total"), add the establishment's name and address, the annual average number
of employees and the total hours worked, and "a company executive must certify" it (§ 1904.32). You
post it from February 1 to April 30 and keep the log, the list and the summary for five years after
the year ends (§ 1904.33).

**Who files it with OSHA.** An establishment that had 20 to 249 employees at any time in the year,
in an industry on appendix A to subpart E, files the 300A electronically. Appendix A lists "23
Construction", the whole sector. At 250 or more, every industry files. The deadline is March 2, so
the 2026 summary is due on 2027-03-02 (§ 1904.41(a)(1), (c)). The full 300 log and the 301 reports are
also filed at 100 or more employees in an appendix B industry, and in construction that is only
"2381 Foundation, Structure, and Building Exterior Contractors" (§ 1904.41(a)(2)).

How many contractors that covers: Census County Business Patterns 2022 count 800,651 construction
establishments, and 71,922 of them had 20 or more employees (read with
`portfolio/smb/cbp_counts.py 23`). CBP counts the March pay period, not the year's peak, which is
what the rule uses, so treat 71,922 as a floor.

## The log in PayApps

[PayApps](https://payapps.marisstella.app) now keeps the OSHA 300 log on every plan, for editors
only, since the rows are health information about your employees:

- every job's cases on one company log, numbered per year, each tied to its job if you like;
- an outcome that disagrees with its days is refused (days away on an "other" case), counts stop at
  180, and an injury can't be made a privacy case "on request";
- privacy cases print as "Privacy case" on the log and in its CSV download, with the name kept for
  your confidential list;
- the year's 300A totals, what the summary still needs before it's certified, the post-by and file-by
  dates, and whether you keep and file, from your headcount and NAICS code.

It does not decide whether an injury is recordable. That's your call under §§ 1904.4 to 1904.7, and
the page says so. It files nothing with OSHA either: you copy the totals into the 300A or OSHA's
Injury Tracking Application. Every rule the app applies is quoted from part 1904 and tested word for
word against the eCFR text we saved (`ventures/payapps/apps/payapps/docs/sources/29-cfr-1904-excerpts.txt`).

## The 301 incident report

The log is one line per case. Behind each line sits a longer record: "You must complete an OSHA 301
Incident Report form, or an equivalent form, for each recordable injury or illness entered on the
OSHA 300 Log" (§ 1904.29(b)(2)), within the same seven calendar days. An equivalent form "has the
same information, is as readable and understandable, and is completed using the same instructions as
the OSHA form it replaces" ((b)(4)), and a computer may keep it "if the computer can produce
equivalent forms when they are needed" ((b)(5)). OSHA's own form (Rev. 04/2004, in the recordkeeping
package OSHA last updated in August 2025) has eighteen numbered fields in three blocks: the employee
(name, address, date of birth, date hired, male or female), the physician or other health care
professional (who, where if away from the worksite, emergency room, overnight in-patient), and the
case (case number, date, the time work began and the time of the event, then four questions: what
the employee was doing, what happened, what the injury was, what harmed them, and the date of death
if they died).

Two notes on the form are easy to miss. Fields 14 to 17 carry an asterisk: "Please do not include any
personally identifiable information (PII) pertaining to worker(s) involved in the incident (e.g., no
names, phone numbers, or Social Security numbers)." And copies go to two kinds of people on two
clocks (§ 1904.35(b)(2)(v)). The employee, a former employee or their personal representative gets
the whole report "by the end of the next business day". An authorized employee representative gets
it "within 7 calendar days", but only "information from the OSHA 301 Incident Report section titled
'Tell us about the case'"; everything else comes off. You don't have to update a 301 later
(§ 1904.33(b)(3)), but you keep it five years with the log.

PayApps now keeps a 301 for every case on the log. Open "301 report" on a case's row and you get
every numbered field under OSHA's own number and wording. The name, case number and date come from
the log, so they never disagree with it. The facility is asked only when treatment was away from the
worksite, and the date of death only when the case is a death. A time is refused if you also tick
"time cannot be determined", and so is a hire date after the injury. If fields 14 to 17 hold the
employee's name, a phone number or a Social Security number, you get a warning (it doesn't stop the
save). The download comes in two copies: the whole report, and the case section alone for a union
representative, with the name and every other field left out. Both the form's text and the
regulation's are saved next to the code (`docs/sources/osha-form-301.txt`) and tested word for word.

Next on the list: a 300A PDF laid out like OSHA's form and an upload file for the Injury Tracking
Application (both in progress in other changes), and a 301 started from the case form itself.

*Not legal advice. State-plan states may add their own rules. Check part 1904 and your state's rules
for your company.*
