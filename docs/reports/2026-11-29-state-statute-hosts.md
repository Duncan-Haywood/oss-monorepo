---
kind: analysis
subjects: [payapps]
---
# State statute hosts for the twelve missing bond-claim states, probed 2026-11-29

For the next run that tries to add bond claim rules to PayApps (`STATE_BOND_RULES` in
`ventures/payapps/apps/payapps/src/shared/public-jobs.ts`) for AR, CT, GA, HI, IN, MS, NH, NM, TN,
VT, WV or WI. Probed from a cloud session through the agent proxy on 2026-11-29. Before trying
again, look at the owner metrics' `coverage` rows (`GET /api/admin/metrics`, added the same day):
they show which of these states real jobs name.

| State | Host tried | Result |
|---|---|---|
| IN | iga.in.gov | 200, but every path (the code pages, `/static/js/main.*.js`) returns the same 691-byte app shell, so the app never loads, in curl or in Chromium. No statute text. |
| VT | legislature.vermont.gov | Works (e.g. `/statutes/fullchapter/09/102`, the construction contracts chapter). No "payment bond" or "labor or material" text found in 29 V.S.A. ch. 5, 49 or 1, 19 V.S.A. ch. 1 or 16 V.S.A. ch. 123. Don't write a rule until a section is actually found. |
| NM | nmonesource.com (the official compilation, Lexum Norma) | Chapter pages answer, e.g. Chapter 13 is item 4378. The text loads in an `?iframe=true` frame, and a run of about 60 requests to guess item ids set off a captcha (DataDome / Lexum "robocop"). Don't try to get past it: one request per page, the item id above, then stop. |
| GA | ga.elaws.us | Has §§ 13-10-60 to 13-10-65 but says "Last Updated: August 20, 2013". Too stale to date deadlines from. law.justia.com, codes.findlaw.com, lexisnexis.com 403; casetext.com 410. |
| NH | gencourt.state.nh.us, gc.nh.gov | Connection refused (redirects to gc.nh.gov, which does not answer). |
| CT, WV, WI, AR | cga.ct.gov, code.wvlegislature.gov / wvlegislature.gov, docs.legis.wisconsin.gov, arkleg.state.ar.us | No answer. |
| HI, TN | capitol.hawaii.gov, tn.gov | 403. |

What does answer: en.wikipedia.org (raw), sba.gov, gsa.gov, in.gov/idoa, ct.gov, law.lis.virginia.gov.
None of these hold the statute text the rules need, and an unofficial or secondary source is not
enough for a filing deadline (see the 2026-11-28 audit, `2026-11-28-state-bond-claims-audit.md`).
