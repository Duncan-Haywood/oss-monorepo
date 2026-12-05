# Contractor Bid Readiness

Contractors can now turn a scattered RFP into an owner-by-owner checklist,
copy a shareable link to it, or download a private Markdown handoff before the
submission deadline. That used to mean searching email, a shared drive, and a
spreadsheet while a bid clock was running.

**Live tool:** https://marisstella.app/contractor-bid-readiness/

Open `index.html` in a browser. Add the solicitation's requirements, assign
owners, mark each item ready, attention, or blocked, then check readiness and
download the report. Press "Copy shareable link" to hand the whole checklist —
opportunity, due date, and every requirement row — to a subcontractor or
co-bidder as a link they can open and keep editing, instead of retyping it
from a PDF or the Markdown export. It is free, requires no account or API key,
and keeps bid details in the browser.

The checklist is saved in this browser's own storage as you type
(`draft.mjs`), so a refresh, a closed tab or a restart brings it back. A
checklist opened from someone else's share link is not saved until you edit
it, and the page offers "Open my saved checklist" so opening a link never
replaces your own. "Start a new checklist" removes the saved one. When copying
a share link would cut a note past 120 characters or drop rows past 100, the
page says so (`share.mjs`, `shareCuts`).

## The deadline: date, time and the office's time zone

A solicitation's deadline is a minute on a particular clock ("2:00 PM local
time at the County Purchasing Office"), and a bid received after it is late
(FAR 14.304 for US federal sealed bids). Enter the due date alone and the
checklist counts whole calendar days in your browser's time zone. Add the due
time and the time zone the deadline is read in, and the bid reads past-due
from that minute (`model.mjs`, `dueInstant` and `assessBid`): at 1:40 PM
Central a 2:00 PM Central bid reads "The deadline is today at 14:00
America/Chicago time, 20 min from now." and at 3:00 PM it reads past-due,
from whichever time zone the page is opened in. The report shows the urgency
label (normal, urgent at two days or fewer, past-due) next to the summary,
and the share link and Markdown report carry the time and zone.

## Privacy and usage

Everything runs in your browser. Your data is never uploaded, and there are no
accounts, tracking cookies, or analytics vendors. "Copy shareable link" encodes
the checklist into the URL fragment (the part after `#`), which browsers never
send to a server or record in a Referer header — nothing leaves your browser
when you share it, but only send the link to people you trust with those
details. If enabled, the app stores only anonymous feature counters in your
browser: `readiness_checked`, `report_downloaded`, `share_link_copied`, and
`shared_link_opened`. Uncheck the usage option to turn counting off. Counting
is also disabled when the browser sends Do Not Track or Global Privacy Control.

## Limits

**No warranty.** This tool is provided free and as-is, without warranty of any
kind, express or implied. It is not legal, financial, or contracting advice,
and it does not replace a qualified professional. **You are responsible for
reviewing and verifying its output before relying on it**, and for meeting any
obligation it helps you prepare for. To the maximum extent permitted by law,
the authors accept no liability for any loss or damage arising from its use.

The report is a private working record, not a determination that a bid is
complete, compliant, or likely to win. Review the original solicitation and
confirm requirements with the issuing authority.

## Known gaps (quality audit 2026-11-19)

From [`portfolio/quality/audits/2026-11-19-contractor-bid-readiness.json`](../../portfolio/quality/audits/2026-11-19-contractor-bid-readiness.json),
all fixed by 2026-11-29 (rows saved in the browser; a DST test pinned to
America/New_York so it bites in a UTC runner; share links say what they cut).
Still open: the page's own script has no browser test in CI (`page.test.mjs`
checks its wiring by text), and one browser holds one checklist at a time.
