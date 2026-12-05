# Sales Agent

A source-available (FSL-1.1-MIT) AI sales agent built in stages, with a person in the loop at
every step that contacts someone. This is the long-term home for the owner's
direction of 2026-10-21, "I want to make ai sales agents, this is a long term
process"; the stages are in [`ROADMAP.md`](ROADMAP.md).

**Milestone 1, live now: the inbox agent.** Paste the replies your outreach
got back. For each one it decides what the reply means, does the bookkeeping
a sales rep does by hand, and queues the replies worth sending for you to
approve:

| Reply | What the agent does on its own | What waits for you |
|---|---|---|
| Unsubscribe / stop | Stops every touch; adds the address to a suppression file with the date and their sentence as the record | Nothing. No reply is drafted |
| Bounce | Stops email to the address | Find the right address in your own records (it never guesses one) |
| Out of office | Pauses until the business day after their return date (one week if none; reads "in 2 wks", "fortnight", "mid-December", "1.12.2026", "next Tues", and German, French, Spanish, Portuguese, Italian and Dutch month names such as "12. November" or "20 de noviembre" (added 2026-11-02, agent-written cases only), `dates-more.test.mjs`) | A task if the auto-reply names another contact. If a person wrote it (not an auto-responder), a task to read their reply too (the away policy, 2026-11-11) |
| Left / wrong person | Stops the cadence for that contact | A task to add the person they named, if you choose |
| Not interested | Stops the cadence; not suggested again for 180 days; a lost deal row | Nothing |
| Not now | Pauses until the date they gave (90 days if none) | A short acknowledgement draft |
| Objection (price, competitor, authority, need) | Pauses the cadence | A draft answer |
| Question | Pauses the cadence | A draft with a placeholder for your answer; it cannot be approved until you fill it in |
| Interested | Stops the automated cadence; marks the prospect qualified; a deal row for [Deal Keeper](../deal-keeper/) | A reply with your booking link or a request for times |
| Unclear | Pauses the cadence | The reply, with the word model's best guess. Nothing else is done on a guess |

**Live tool:** https://marisstella.app/sales-agent/

**Milestone 3, live now: the daily run.** Paste or pass the task CSV that
[Sales Cadence Builder](../sales-cadence-builder/) wrote and it answers "what do
I do today?": the touches that are due (overdue ones flagged, ones older than
five days set aside), minus anyone who unsubscribed, bounced (email only),
replied, is paused until a later date or sits on the suppression list
(addresses, `@domains`, phone numbers), and minus touches you mark as already
done. It holds touches the cadence builder flagged with issues, defers email
past a daily cap (40) and lists every touch it left out with the reason, so
the run is also an audit trail. With replies as well, today's replies are read
first, so someone who wrote "stop" this morning is not called this afternoon.
It sends nothing.

**Milestone 4a: self-host it.** [`self-host/`](self-host/README.md) runs the inbox agent on your own mailbox (IMAP, read-only), with an approval queue and an audit log, in Node, Docker or compose, or one-click on Render or Fly.io in your own account (`render.yaml`, `fly.toml`; see its README). It still sends nothing; approved drafts open in your mail app. Tested against fake servers and, since 2026-11-14, against a real Dovecot 2.3 IMAP server and a real Postfix 3.8 submission server (32 of 32 checks, [`self-host/real-servers/`](self-host/real-servers/README.md)); not yet a hosted provider such as Gmail or Microsoft 365.

**Open your exported mail (2026-11-11, `mailfile.mjs`, `mime.mjs`, `mailfile.test.mjs`).** Pasting replies one by one was the only way in short of running the self-host server. The page now opens `.eml` files and `.mbox` files (Gmail via Google Takeout, Thunderbird, Apple Mail's export) in the browser, streamed from disk so a large mailbox works, and nothing is uploaded; the CLI takes `--mail inbox.mbox,a.eml [--own me@x.com]`. It keeps replies (an `In-Reply-To` or `References` header, or a reply prefix such as `Re:`, `AW:`, `SV:`, `R:`), delivery failures and auto-replies; it leaves out your own mail (addresses you give, and Gmail's `Sent` label), the same Message-ID twice and messages with no text, and says how many of each. The MIME reader moved out of `self-host/imap.mjs` into `mime.mjs` with no Node built-ins, so the page and the server share one reader: on 32,211 Enron messages the old and new reader gave the same output for every message, read as latin1 and as UTF-8. Each message is read exactly as the server reads it (`eval/mailfile-enron.mjs`): written into one 90 MB mbox and read back, 32,210 of 32,211 came out the same (the other keeps a trailing `---` line off; same category). In headless Chromium the page read that file and sorted the 9,588 replies in 17 s. Tried on real Takeout and Thunderbird exports the same day (next paragraph).

**Real exported mailboxes (2026-11-11, `eval/mailfile-public.mjs`, eval/README "Public mbox files").** The file reader was then run on eleven mbox files other people published on GitHub: four real exports (two Gmail Takeout, one with Windows line endings; two Thunderbird with `From - ` envelopes and `X-Mozilla-Status` headers, one CRLF) and seven exporter fixtures. All split into the right number of messages and kept inline (bottom-posted) replies whole. Two corners were wrong, and Python's own `mailbox`/`email` modules get both wrong too: (1) a writer that does not escape a body line starting with `From ` after a blank line cut that message in two (107 messages for 105); a `From ` line now starts a message only when the next line is a header or the line reads as an envelope with a date, so unescaped body lines stay in the message. Written unescaped, the 32,211 Enron messages hold 157 such lines in 139 messages: the reader now splits them into exactly 32,211, with the same output as the escaped file. (2) A Takeout message whose declared MIME boundary never appears in its body read as no text; the reader now uses the boundary the body does use, only when the declared one is absent. A red-team pass later the same day found the header test in (1) too loose: any `Word:` line counted, so a reply paragraph starting `From our side ...` followed by `Note: ...` still split and lost its second half. A candidate line now needs an exporter's first header after it (`X-...`, `Return-Path`, `Received`, `From:` and similar), or must read as a dated envelope with a header-shaped or blank line after it; the eleven public files read exactly as before.

**Your sent mail is the done list (2026-11-11, `daily.mjs` `sent`, `daily-sent.test.mjs`, `eval/sent-enron.mjs`).** The daily run only knew a touch was made if you typed `email,step` into the done box, so after a day of sending by hand it queued the same email again. Now the same mail file does it: your own messages in it (Gmail's `Sent` label in a Takeout export, or the `--own` addresses, so add Thunderbird's `Sent` mbox) are no longer just dropped but kept as `{ date, to, subject }`, and the daily run reads them two ways. An email step whose subject you already sent to that person (`Re:`/`Fwd:` and case ignored, any date) is done and listed as "already sent" in `left-out.csv`. Any other message you sent them from two days before a due step until today holds that step, "you emailed them on ... check it was not this touch", because a person should decide whether that was a double touch. Calls and LinkedIn are never read off mail. Page: open the mailbox in step 1 and build the queue in step 4; CLI: `--mail all.mbox --tasks cadence-tasks.csv` (or `--sent sent.csv` with `date,to,subject`). On the 7,836 Enron messages filed in sent folders (`0*` half), the recipients read the same as Python's `email.utils.getaddresses` on 7,801 and the day on all 7,836; the first run found 56 more apart, nearly all addresses with an apostrophe (`o'neal.winfree@`), which lost everything before it, now fixed. The other 35 are addresses the corpus itself mangled (`'fricke@enron.com`, `moore'.'charlie@enron.com`), read wrong by both. Matching on subject has not been tried on a real rep's sent mail against a real cadence.

**The self-host server reads your Sent folder too (2026-11-11, `self-host/agent.mjs` `readSent` and `daily`, `self-host/sent-folder.test.mjs`, 7 tests).** The done list above needed an exported mail file, so a rep running the server still had to export mail every morning. Now each poll, after the inbox, opens the Sent folder read-only (`EXAMINE`; found by its RFC 6154 `\Sent` attribute, so Gmail's `[Gmail]/Sent Mail`, Outlook's `Sent Items` and localised names work, else by the usual names; `SENT_BOX` names it or turns it off) and fetches only five header fields per message with `BODY.PEEK`, never a body. Recipients are read by the same `sentRecord` the mail-file reader uses, so the 7,801-of-7,836 Enron check carries over. A new UID range is fetched each poll; a changed `UIDVALIDITY` starts the read again. A **Today's queue** section on the approval page (and `GET`/`POST /api/daily`, `?format=queue.csv` or `left-out.csv`) runs `runDaily` on the cadence task list you paste once (it is kept), the agent's own prospects and suppression list, the Sent-folder rows, and the drafts the agent sent itself. Tested on the in-memory IMAP server only, with a real Sales Cadence Builder plan. One bug found on the way: Node's `en-GB` short month for September is `Sept`, so the inbox's first `SEARCH SINCE 13-Sept-2026` would be refused by an IMAP server every September (RFC 3501 wants `Sep`); `imapDate` fixes it, and a test pins it.

**A Done button for calls and LinkedIn (2026-11-12, `self-host/agent.mjs` `markDone`, `self-host/done-button.test.mjs`, 3 tests).** The Sent folder ticks off email steps, but a call, a LinkedIn touch or a letter never shows in mail, so until now the rep had to type `email,step` lines into a done box every morning or see the same call again. The Today's queue on the approval page now lists each due touch with a **Done** button, and a "Marked done today" line with **Undo**. A mark (`POST /api/daily/done` with `{email, step, undo?}`) is kept in `state.json` and fed to `runDaily` as its `done` input on every later run, so the step stays off the queue (and off `queue.csv`) after a restart and on later days; only a step in the kept task list can be marked, and each mark and undo goes in the audit log as `touch_done` / `touch_undone`. Tested on a real Sales Cadence Builder plan, and clicked once in headless Chromium (mark the day-3 call: 3 due to 2, "1 marked done"; Undo: back to 3; no page errors). Nothing is sent.

**Call outcomes on the Today's queue (2026-11-12, `self-host/agent.mjs` `markDone` and `callMarks`, `daily.mjs` `retry`, `prep.mjs` `calls`; `self-host/call-outcome.test.mjs`, 6 tests).** A call is not simply done: most cold calls ring out. A call on the queue now has three buttons instead of Done. **Spoke** and **Voicemail** end the step. **No answer** keeps it open and brings it back the next business day (a Friday miss returns on Monday), due that day rather than overdue against the plan date, labelled "try 2: no answer once"; after three tries with no answer the cadence moves on. A second No answer on the same day counts once, Undo takes back only the latest mark (so undoing a voicemail leaves the earlier no-answer standing), and LinkedIn touches and letters keep the plain Done. `runDaily` takes the re-dated calls as a `retry` input (rows or `email|step|YYYY-MM-DD|tries` lines), so the stale rule now counts from the retry day. Call prep (`/api/prep`, the page's Call desk) lists every try under "Calls so far" and opens the agenda from the last one: after a voicemail, "if they are calling back, say so"; after misses, "try a different time from their call window, and leave a short voicemail this time". Tested on a real Sales Cadence Builder plan (calls on Wednesdays 2026-10-28 and 2026-11-04), and clicked once in headless Chromium (No answer on Dana's call: 6 due to 5, "dana@brightline.example (3, no answer)" with Undo, no page errors). The three-try limit and next-business-day spacing are common outreach practice, not measured on real connect rates; no holidays are skipped. Nothing is sent.

**Call outcomes on the command line (2026-11-12, `cli.mjs --calls`, `daily.mjs` `callMarks`, `cli-calls.test.mjs`, 2 tests).** The buttons above need the server. A rep who runs the CLI each morning keeps the same record as a file, one row per call: `email,step,outcome,date` (outcome `spoke`, `voicemail`, `no_answer` or `done`; blank is done). `node cli.mjs --tasks plan.csv --calls calls.csv` reads it the way the server reads its marks: spoke or voicemail ends the step, a miss brings the call back the next business day labelled "try 2", and three misses move on. `node cli.mjs --prep dana@... --calls calls.csv` lists that person's calls in the brief. The rule that turns marks into done and retry rows moved out of the server into `daily.mjs` (`callMarks`), so the server and the CLI cannot drift apart. The server's own tests, all 42, pass unchanged. `runDaily`'s `done` input now also takes an array. Tested on a real Sales Cadence Builder plan. Nothing is sent.

**Call outcomes on the page itself (2026-11-12, `index.html` section 4, `daily.mjs` `callLog` and `addCall`; `page-calls.test.mjs`, 3 tests).** The rules above ran on the self-host server and the CLI, but the free page's Today's queue still had only a "touches you already did" box, so a rep using just the page could not record a call that rang out. Section 4 now has a calls box (the same `email,step,outcome,date` file the CLI's `--calls` reads) and a days-off box (`us`, `us-business` or dates; a typo is named instead of ignored). Each call due today gets **Spoke**, **Voicemail** and **No answer** buttons that add a line to the calls box and rebuild the queue through the same `callMarks` and `runDaily` the server uses, so a miss brings the call back the next business day and moves that person's later steps. Deleting a line undoes it. A second No answer on the same day adds nothing, as on the server. The task list, done list, calls and days off are kept in the browser's localStorage (never uploaded), so Wednesday's marks are there on Thursday, and section 6's call prep lists that person's calls. The CLI now reads `--calls` through the same `callLog`, so a calls file saved from the page works there unchanged. Clicked through in headless Chromium on the real Sales Cadence Builder plan: No answer on Wednesday and Thursday, then Friday shows only the third try and Tuesday shows the step-4 email "moved from 2026-10-30"; the marks survive a reload; there are no page errors and no sideways scroll at 390 px. Nothing is sent.

**A late call moves the rest of the cadence, and retries skip holidays (2026-11-12, `daily.mjs` `laterShifts`, `holidays.mjs`, `engine.mjs` `businessDaysBetween`; `daily-shift.test.mjs` 5 tests, `holidays.test.mjs` 3).** Before this, a call that rang out twice came back for its third try on the very day the plan had the next email, so the person got a call and an email the same Friday. Now, when a call step is retried, or ends late after misses (a voicemail on try 3, or three misses), that person's later steps move back by the business days the call slipped; the largest slip so far wins, and each moved task keeps its plan date as `planned` (a new column in `todays-queue.csv`) and says why in the brief: "(moved from 2026-10-30: step 3's call ran 2 business days late)". It is on by default for the server, the CLI and `runDaily` (`shiftLater: false` turns it off); other people's plans are untouched. Days off: `--holidays` on the CLI and `HOLIDAYS` on the server take `us` (the eleven US federal holidays, with Saturday ones observed on Friday and Sunday ones on Monday), `us-business` (the six most businesses close for), dates, or a mix, and both the retry day and the moved dates skip them, so a call that rings out the day before Thanksgiving comes back on Friday. The holiday rules were written from the statute's list as commonly published and pinned on the 2026 and 2027 dates they give; opm.gov answered 403 from this host, so they are not yet checked against OPM's own calendar. Tested on a real Sales Cadence Builder plan (default cadence from Monday 2026-10-26: step 3 call Wednesday, step 4 email Friday) and through the CLI. Whether pushing back is what reps prefer, rather than keeping the plan dates, is not measured. Nothing is sent.

**UK bank holidays, checked against GOV.UK, and a Days off field on the self-host page (2026-11-12, `holidays.mjs` `gbBankHolidays` and `easter`, `self-host/agent.mjs`; `holidays.test.mjs` 5 tests, `self-host/days-off.test.mjs` 3).** The days-off list knew only US holidays, so a rep in Leeds had a call that rang out on the Thursday before Easter come back on Good Friday. `gb-eng` (England and Wales; `gb` and `uk` mean the same), `gb-sct` and `gb-nir` now work everywhere `us` does: the CLI's `--holidays`, the server's `HOLIDAYS`, the free page's days-off box. They are rules, not a pasted table, so there is no last year: Easter by the Gregorian computus, the first, last and (Scotland) first-August Mondays, and the fixed days (New Year, 2 January in Scotland, St Patrick's and the Boyne in Northern Ireland, St Andrew's, Christmas, Boxing Day) moved to the next free weekday when they fall on a weekend or on a day another holiday took. Unlike the US rules, these are checked against the government's own list: GOV.UK's `bank-holidays.json` (fetched 2026-11-12, kept as `fixtures/gov-uk-bank-holidays-2026-11-12.json`) has 280 dates for 2019-2028 across the three divisions, and the test asserts every year of every division matches date for date. The first run of that test found a real bug in this run's first Easter arithmetic (a dropped factor of 2, off by days in 27 of 30 division-years), and Scotland's one-off 2026 World Cup holiday, which no rule gives. One-offs set by proclamation (VE Day 2020, the 2022 jubilee and state funeral, the 2023 coronation, Scotland's World Cup day) are listed in `GB_ONE_OFF`; a new one needs adding there, and the test will say so once GOV.UK's file is refreshed. The self-host page's Today's queue now has a **Days off** field: it starts from `HOLIDAYS`, what you type is kept in `state.json` and wins over it (so a rep can change it without a restart), a mistyped value is refused with the reason and nothing kept, and each change goes in the audit log. Tested on a real Sales Cadence Builder plan for a UK prospect (call on Wednesday 1 April 2026, missed Wednesday and Thursday): the third try lands on Friday 3 April with no days off, Tuesday 7 April with `gb-eng`, Monday 6 April with `gb-sct`. Canada is not done: canada.ca timed out through this host's proxy, and the brief is a preset checked against the government's list, not one written from memory. Nothing is sent.

**Canada, a days-off preview, and HOLIDAYS in the deploy files (2026-11-12, later; `holidays.mjs` `caFederalHolidays` and `upcomingHolidays`, `self-host/agent.mjs`; `holidays.test.mjs` 2 more tests, `self-host/days-off.test.mjs` extended).** `ca` (or `ca-federal`) is Canada's twelve federal holidays: the Canada Labour Code's ten general holidays plus Easter Monday and the Civic Holiday, with weekend ones moved to the next free weekday as in the UK (Canada Day on Saturday 1 July 2028 is kept on Monday 3 July, where the US rule would pick Friday), plus the 2022 Day of Mourning. **Checked against a second source, not the government:** it gives exactly the 85 observed dates canada-holidays.ca lists for 2022-2028 (`fixtures/canada-federal-holidays.json`); canada.ca timed out from this host, so a check against the Government of Canada's own list is still open. Provincial holidays (Ontario's Family Day, Quebec's Saint-Jean-Baptiste) are not in it. The self-host page now shows the next five days off by name under the Days off field, on load and after each build (`upcomingOff` in `/api/daily`), so a preset's meaning is visible: "ca, 2026-10-30" reads "2026-10-30 day off; 2026-11-11 Remembrance Day; 2026-12-25 Christmas Day; 2026-12-28 Boxing Day (observed); 2027-01-01 New Year's Day" (clicked once in headless Chromium, no page errors). `HOLIDAYS` is now in `render.yaml` (asked for at deploy), `fly.toml` and `docker-compose.yml`, so a one-click deploy can set it. Nothing is sent.

**Provinces, and the prospect's own days off (2026-11-12, later still; `holidays.mjs` `caProvincialHolidays`, `daily.mjs`; `holidays.test.mjs` 1 more test, `daily-theirs.test.mjs` 4).** Two gaps in the days-off work. First, `ca` is the federal list, which banks and airlines follow, but most offices keep their province's: a call to Montreal on 24 June rings in an empty office. All thirteen provinces and territories are now presets (`ca-ab`, `ca-bc`, `ca-mb`, `ca-nb`, `ca-nl`, `ca-ns`, `ca-nt`, `ca-nu`, `ca-on`, `ca-pe`, `ca-qc`, `ca-sk`, `ca-yt`), written as rules: the third Monday of February under its four names (Family, Louis Riel, Heritage, Islander Day), Victoria Day or Quebec's National Patriots' Day, the first-Monday-of-August civic days, Yukon's Discovery Day, Saint-Jean-Baptiste, Nunavut Day, Truth and Reconciliation where it is a provincial holiday, Remembrance Day in the nine places that keep it, Boxing Day in Ontario and Newfoundland, and Newfoundland's own set moved to the nearest Monday (St Patrick's, St George's, Discovery, Orangemen's) plus St. John's Regatta Day. **Checked against a second source, not the provinces:** every date canada-holidays.ca lists for 2022-2028, 855 across 13 x 7 province-years (`fixtures/canada-provincial-holidays.json`, each entry naming the government page the site cites), matched on the first run; canada.ca refused this host again. Two entries a rule cannot vouch for: Regatta Day is the first Wednesday of August only if the committee and the weather agree (30 July in 2025 is listed by hand), and St Patrick's on a Friday goes back to the Monday before (NL's 2023 choice; 2028 is the next test of it). Second, the days off were only the rep's. A prospect row (or task row) may now carry `holidays` (`ca-qc`, `gb-sct`, `us, 2026-12-24`), or a `region` in two-part form (`CA-QC`, `GB-SCT`) or a `country` (`CA`, `GB`, `US`): a call due on one of their days off moves to their next working day that is also the rep's, keeps its plan date as `planned`, and the brief, the queue CSV (`their_day_off`) and the page's call row say why ("not 2026-06-24: their day off, Saint-Jean-Baptiste Day"). Only calls move; an email waits in the inbox. A bare `country` of `US` means `us-business`, since Columbus and Veterans Day are working days at most firms; a bare `region` of `CA` is ignored because in a US list it is California; a country with no calendar here (`FR`) changes nothing rather than erroring. Retried calls move too (a retry on Canada Day for an Ontario prospect lands on 2 July). Tested on hand-written plans, not a real rep's list. Nothing is sent.

**Their days off in call prep and the follow-up (2026-11-12, last; `prep.mjs` `daysOff`, `followup.mjs`, `holidays.mjs` `theirDaysOff`; `prep-daysoff.test.mjs`, 6 tests).** The daily run already moved a call off the prospect's holiday, but the brief a rep reads before dialling, and the follow-up written after, did not know about it, so "next call Thursday" could go out in a recap for Thanksgiving. Call prep now reads the same columns the daily run reads (`holidays`, then a two-part `region` like `CA-QC`, then `country`, on the prospects row first and then the CRM export's country, where "United Kingdom" becomes `GB`) through one shared reader, moved from `daily.mjs` into `holidays.mjs` so the two cannot drift. The brief gets a "Their days off" section with the next three, naming where the calendar came from; prepared on one of them, it says "Today is Thanksgiving Day for them: unless they booked this call themselves, expect no answer"; and any of their days off in the next 14 days becomes an agenda line, "Their office is closed on 2026-06-24 (Saint-Jean-Baptiste Day): do not propose that day for the next step." The follow-up adds an issue when the dated next step in your notes falls on one ("falls on 2026-11-26, Thanksgiving Day for them (us-business): check the date with them before you send"); it does not change the date. No column, or a country we have no calendar for (`DE`), adds nothing; a do-not-chase brief still has no agenda. The page's section 6, the CLI's `--prep` and the self-host Call desk all call `runPrep`, so all three show it. Tested on hand-written prospects, not a real rep's list; the calendars carry the checks described above (US rules still unchecked against OPM). Nothing is sent.

**US states, and the federal rules checked at last (2026-11-12, after the call-prep change; `holidays.mjs` `usStateHolidays`; `us-states-holidays.test.mjs`, 4 tests).** The US presets were the only ones never checked against anything: opm.gov refuses this host, so `us` rested on the statute's list as commonly published. Now 50 states and DC are presets too (`us-tx`, `us-ny`, `us-ca`, `us-dc`, ...): each state's legal holidays, the days its own offices close, written as rules (which federal days a state drops, Columbus Day in 26 states and the February Monday in five, the day after Thanksgiving under its eight names, Good Friday in nine, Election Day every year in IN and NY and even years in nine more, Christmas Eve and New Year's Eve, Georgia and Indiana keeping Washington's Birthday next to Christmas, Massachusetts moving only a Sunday holiday, and each state's own days from Seward's Day to Nevada Day). California's Diwali is a lunar date, so it is a table (2026-2035, from python-holidays). **Checked against a second source:** python-holidays 0.108 (MIT; now `fixtures/us-state-holidays-python-holidays-0.109.json`, see below), every weekday holiday 2022-2028. The federal rules match all of its federal dates; the states agree on all 4,166 dates both give, matched on the first run, and we give no date it lacks. The 50 dates it gives and we leave out are deliberate and worked out by rule in the test: Susan B. Anthony Day in CA, FL, NY and WI (a commemoration, not a closure), and Texas's skeleton-crew days (Confederate Heroes, Texas Independence, San Jacinto, LBJ) and optional ones (Cesar Chavez, Good Friday), when Texas offices stay open. Those two readings come from the statutes as commonly published, not read here (comptroller.texas.gov refused this host too). A state calendar is not a private firm's: Texas offices close Christmas Eve and work Columbus Day, which a Houston software firm may not. So a prospect's `region` column of `US-TX` still means `us-business`, as `country` `US` does; put `us-tx` in their `holidays` column for a state agency, a county or a school district. Every surface that lists the presets says so: the page, the self-host Days off field, the CLI help, `render.yaml` and the self-host README. **Corrected 2026-11-19** (quality audit round 81, `portfolio/quality/audits/2026-11-19-sales-agent.json`): 0.108 shared a gap with us, Virginia's Election Day (every year from 2020) and the Friday after Thanksgiving (Va. Code 2.2-3300); both are now in `us-va`, and the fixture is regenerated from python-holidays 0.109, which differs from 0.108 only in those 14 Virginia dates (4,180 shared dates).

**Country names in the daily run (2026-11-12, red team; `holidays.mjs` `theirDaysOff`; `holidays.test.mjs` 1 test).** The daily run read a prospect's `country` only as a code, so a row saying `United States`, `USA`, `Canada` or `United Kingdom`, which is how HubSpot's Country/Region, Apollo and LinkedIn exports write it, got no calendar at all and a call due on Thanksgiving or Canada Day stayed put. Call prep did not have the bug because it reads the CRM country through `research.mjs`'s name map, so the brief and the queue disagreed. Names now map to the same presets as the codes (`United States` and its spellings to `us-business`, `Canada` to `ca`, `United Kingdom`, `England` and `Wales` to `gb`), and the UK nations go to their own division: `Scotland` gets `gb-sct` (2 January, St Andrew's Day), `Northern Ireland` `gb-nir`. A country with no calendar here still changes nothing. The same run added tests for the tie rules in the late-call shift and four details of the call-prep brief (`daily-shift.test.mjs`, `prep.test.mjs`); seeded faults caught went from 14 of 20 behaviour-changing mutants to 20 of 20.

**Two bugs found on the way (2026-11-11).** (1) Reading the 9,588 Enron replies in one run crashed `runInbox`: the word model retrained that morning had a class `wrong_person` from one stray label in `fresh-2026-11-03c.jsonl`, and a guess of it has no entry in `CATEGORIES`. Any pasted reply the model guessed that way failed the whole page run. `learn.mjs` now maps that label to `left_company` and drops labels the engine does not know, and the engine ignores a guess outside its list (tests in `mailfile.test.mjs`; leave-one-set-out score unchanged at 28 of 57). (2) The self-host server read each message as `parseReplies(toReplyBlock(m))[0]`, so a delivery failure naming several failed addresses stopped only the first; on the corpus's five-address bounce it now stops all five (`replyBlocks` in `mime.mjs`, test in `self-host/agent.test.mjs`, which failed before the fix: 2 items, not 6).

**Pre-send checker (2026-11-03, `presend.mjs`, `presend.test.mjs`, 10 tests, page `cold-email-checker.html`).** Before the first touch goes out: paste subject, body and the recipient's country; it lists a missing opt-out line or postal address (an error for the US, where CAN-SPAM needs both), a fake `Re:` on a first touch, invoice-style subjects, spam phrases, unfilled `[placeholders]`, all-caps subjects, link shorteners, too many links or questions, and the broad consent rule for the country (DE and AT hold, CA consent, GB corporate-subscriber, other EU states look up). It reuses `checkDraft`. A checklist from well-known rules, not legal advice; the rules were written from memory of the statutes' headline requirements, not read against the texts (primary sources are blocked from this host), and not scored on real emails. This is the free lead magnet in front of the inbox agent.

**Pre-send regimes widened (2026-11-05).** `presend.mjs` now knows Australia (Spam Act), New Zealand (UEMA), Switzerland (UWG) as consent holds and France (CPCE L34-5 / CNIL) as a role-related B2B notice; each text says "from memory, statute unread". Test in `presend.test.mjs` (11). Open: read the four primary texts and a lawyer's view before relying on them.

**Sequence check (2026-11-03, `sequence.mjs`, `sequence.test.mjs`, 11 tests incl. `parseSequence`; page `cold-email-sequence-checker.html`, paste steps separated by `--- day N` lines).** `checkSequence(steps)` runs `presend` on every step of a cadence (so each follow-up needs its own opt-out and postal address) and adds cross-step rules: days must increase, a gap under 2 days or over 21 warns, a bare "just bumping" email under 40 words warns, a follow-up with under 30% new words warns as a repeat, the same subject twice warns, and more than 4 touches warns. The thresholds are rules of thumb from common outreach advice, not measured on replies.

**Warm-up planner (2026-11-03, `sendramp.mjs`, `sendramp.test.mjs`, 6 tests, page `cold-email-warmup-planner.html`).** Mailboxes plus a target volume in, a day-by-day ramp (default 10 a day per mailbox, +5 every 3 days, capped at 40), the mailbox count the target needs, and a CSV out. The defaults are conservative rules of thumb, not provider limits and not measured against real deliverability; the page says so. A second free lead magnet in front of the inbox agent.

**List cleaner (2026-11-06, `listcheck.mjs`, `listcheck.test.mjs`, 10 tests, page `cold-email-list-checker.html`).** A pasted list or CSV with an email column in; each row send, review or drop: invalid syntax, mistyped domains (gmial.com, with the fix suggested), disposable domains, role accounts, free-mail domains, duplicates (case and +tag folded) and the user's own suppression list. Offline: it cannot tell whether a mailbox exists. Tests use invented addresses. The header detector first matched "not-an-email" as a header; found by the test and fixed.

**Authentication checker (2026-11-03, `authcheck.mjs`, `authcheck.test.mjs`, 13 tests, page `cold-email-auth-checker.html`).** Pasted SPF, DKIM and DMARC TXT records in, plain-English errors and warnings out (SPF over 10 lookups, `+all`, `?all`, `ptr`; DMARC missing or bad `p`, `pct`, `rua`; DKIM revoked, bad base64, 1024-bit, `t=y`), plus which of the three are still missing. Parsing only: no DNS lookups, key size estimated from base64 length, rules from the author's reading of RFC 7208, 7489 and 6376 and recalled Google/Yahoo bulk-sender rules, not checked against a live receiver. Third free lead magnet in front of the inbox agent.

**Quoted history is not a second reply (2026-11-03, `engine.test.mjs`).** A top-posted Outlook reply carries our own email under a `From: / Sent:` block (or `-----Original Message-----`, an underscore rule, a forwarded divider); the paste splitter read that as a second message, and our footer's "reply stop" came out as an unsubscribe. Fixed in `splitAtFromHeaders`; found with hand-written layouts, no real mailbox.

**Suppression list reader (2026-11-02, `suppression.mjs`, `suppression.test.mjs`, 5 tests).** The inbox agent, daily run, call prep and research agent each parsed the list their own way; the daily run ignored `Name <addr>` and quoted entries, so a person written that way was still queued (the unsafe direction). One shared reader now takes `bob@x.com`, quotes, `Name <addr>`, `mailto:`, `+tag` (same person both ways), `@domain`, phones, and the agent's own `suppression-add.csv` (only the email and phone columns count, so an address quoted in the evidence suppresses nobody). Found by reading the code, not from real user lists.

**Milestone 7a: call prep.** `node cli.mjs --prep dana@example.com --prospects prospects.csv --replies thread.txt [--notes notes.txt] [--crm export.csv] [--suppression s.txt]` ([`prep.mjs`](prep.mjs), 2026-10-24) writes `call-prep.md` for one person: what the prospects table and CRM export say, what they wrote (each message read by the inbox agent's own rules), which of nine discovery fields (need, impact, budget, decision maker, timeline, process, criteria, alternatives, next step) their words or your notes already answer, quoted so you can see a false match, and the question to ask for each field still unknown. Anyone who asked to stop, bounced or is on your suppression list gets a warning first and no agenda. Reads only the files you pass, invents nothing, sends nothing. `prep.test.mjs` runs on a hand-built thread; the field matching is keyword rules and has not been scored against labelled notes.

**Milestone 7b: post-call follow-up.** `node cli.mjs --followup dana@example.com --notes call-notes.txt --prospects prospects.csv --offer offer.json` ([`followup.mjs`](followup.mjs), 2026-10-24) turns your call notes (one point per line) into a follow-up email draft: a recap that quotes only your notes, what you said you would do, what they said they would do, and the dated next step (or a request for times if the notes have none). It runs the inbox agent's draft checks (numbers must come from your notes or offer, no guarantees, no placeholders, an opt-out line) and writes no draft for anyone who asked to stop, bounced or is on your suppression list. `followup.test.mjs` uses hand-written notes; sorting lines into ours/theirs is pattern matching on "I will" / "Name will" and has not been scored on real notes. Sends nothing.

**Milestone 6: the research agent.** `node cli.mjs --crm export.csv --icp icp.json --offer offer.json` ([`research.mjs`](research.mjs)) reads a CRM export (HubSpot, Pipedrive and plain CSV headers are mapped), ranks one lead per company against your ideal customer profile with every point explained, and drafts a first touch for each. It drops opted-out, suppressed, customer, role-address (`info@`), duplicate and recently contacted rows, holds Canada, Germany and Austria for consent, and guesses no address and by default reads no website: each fact in a brief is a named field of your export. With `--web` (2026-10-24, [`webfacts.mjs`](webfacts.mjs)) it also reads each account's home page title and meta description, only if the site's robots.txt allows it (longest-match Allow/Disallow, `*` and `$`; a 401/403 on robots.txt counts as closed), one request per site a second apart, same-host redirects only, no links followed; every refusal is written in the brief. `webfacts.test.mjs` runs offline against injected fetches; no live site has been read yet. Drafts go through the same `checkDraft` as reply drafts. `research.test.mjs` runs on a hand-built HubSpot-style export, not a real one yet. Section 5 of the page (added 2026-10-24) runs the same engine in the browser: paste an export, describe the profile, get the ranked briefs and two CSVs; the page test checks the wiring and that the bundled example ranks as expected. The self-host server takes the same drafts into its approval queue (`POST /api/research` with `{crm, icp?, top?}`, 2026-10-24): each becomes an outbound item (no `Re:`, no In-Reply-To), suppressed and held rows never enter, a repeat upload adds nothing, placeholders must be filled before approval, and nothing sends without an approval and a click on Send (`self-host/agent.test.mjs`, fake SMTP only). Since 2026-10-24 the reader also copes with a byte-order mark, `;` separators, a single name column, several emails in a cell, a hard-bounce column and a marketing status of unsubscribed (tests on hand-made files). HubSpot header wording (2026-10-25, 1 test): "Unsubscribed from all email" was not recognised, so an unsubscribed contact got a draft, and a separate Lead Status of Unqualified was hidden behind Lifecycle Stage; both fixed. Headers from memory, rows made up. Mautic's contact export (2026-10-27, GPL fixtures read at run time, nothing copied, rows are Mautic's made-up ones): its `title` column is the salutation (`Mrs.`) and the job is `position`, so every contact came out titled "Mrs." and could never match an ICP title; salutations are now skipped (1 test, `research.test.mjs`). The other two Mautic files read clean. Header aliases added 2026-10-27 from vendor field lists, not from a real export (HubSpot "Associated Company"; Salesforce "Mailing Country", "Billing Country", "Has Opted Out of Email"; 1 test). Self-host header read (2026-10-28, 1 assertion in `self-host/agent.test.mjs`): `Auto-Submitted: auto-notified` (RFC 5436) now counts as machine-sent like `auto-replied` and `auto-generated`; before it fell through to the word rules. A search of mail, MimeKit, mail-mime-parser and postal-mime found no further real out-of-office mail. Still open: a real HubSpot or Pipedrive export (none found in public repositories or search on 2026-10-27).

**The word model's guess, retrained and scored fairly (2026-11-11, `eval/guess-cv.mjs`, test in `engine.test.mjs`).** When the rules cannot read a reply, the page shows a naive Bayes guess (the prospect stays paused; the guess never acts). That model had been trained on the first 120 replies only, while 23 more labelled sets (672 replies) sat unused. It is now trained on all 792 (`node learn.mjs --write`). To score it without flattering it, each set is guessed by a model trained on every other set (leave-one-set-out), on the replies today's rules hand to a person: 28 of 57 right in the 23 later sets, against 19 for the first model; guesses that would draft where the truth contacts less fell from 7 to 2, and the one unsubscribe the old model would have drafted to is gone. A margin gate (show the guess only when its log-odds lead is at least 8) gives 15 of 17 right with no overreach, but hides most guesses; not shipped, since a guess already waits for a person. All agent-written replies, so real inboxes will differ; the hand-offs are the hardest replies, since the rules were tuned on most of these sets.

**Page section 6 (2026-10-24):** the page now runs call prep and the post-call follow-up (`prep.mjs`, `followup.mjs`) in the browser: type an email, paste call notes, get the brief or the draft; it reuses the replies, prospects, CRM export, suppression list and offer already on the page. `page.test.mjs` checks the wiring and runs both engines on a hand-made thread; both buttons were also clicked once in headless Chromium (no page errors; with an empty offer the draft is flagged fix-first, as intended).

## The one rule

> The agent may always do less on its own. It may never do more without you.

Stopping, pausing and suppressing are automatic, because getting them wrong
costs a lead, while getting the opposite wrong costs a complaint or a fine.
Anything that would contact a person is a draft with `approval:
"needs_approval"` (or `"guess_check_first"`). The code has no send path; a test
fails if one appears. An AI model on your own key works under the same rule:
`mergeTriage` lets it turn "unclear" into "not now", or "question" into
"interested" (both only draft), but never turn an unsubscribe, a no or an
away message into a drafted reply. Since 2026-11-12 it also may not make a
permanent stop by itself: an opt-out or a bounce that only the model sees
becomes a task for you to confirm, not a suppression, and it may not pause a
reply the rules read as interested ("A free local model on every reply set",
below). Nor may it quietly close a reply you would otherwise read: a model's
"not interested" or "wrong person" on a reply the rules read as unclear, a
question or an objection is shown to you with the model's reading, and a
question stays a question (`eval/README.md`, "The 37 false stops, by what a
person would see").

## Why use this instead of what you have today

| Today | Problem for a small team | Sales Agent |
|---|---|---|
| "AI SDR" products (11x, Artisan, AiSDR and similar) | Send in your name at volume, priced per seat or per contact; you learn about a misread reply after it went out | Drafts only; every outbound line is approved by you; MIT, free, self-hostable |
| Outreach, Salesloft, Apollo sequences | Reply detection stops a sequence, but sorting replies, pausing to a date and keeping consent records is still manual or a top-tier feature | Sorts, dates and records automatically, from a paste or a CLI |
| Doing it by hand in the inbox | Unsubscribes get missed in a busy week; "try me in Q1" is forgotten | Every unsubscribe the rules catch is in a file; every pause has a date |

## How well it sorts call notes

`node eval/followup.mjs` scores `followup.mjs` on 40 hand-written, labelled
one-line call notes (`eval/followup-notes-2026-10-24.jsonl`, written by an agent
who had read the regexes, so it flatters them). Before any change it got 34 of 40
(85%): it missed "He'll", "They'll", "She said she will", "They are going to"
(their promises read as recap) and "Send the sample file by Friday" and "Need to
send them the pricing" (ours; the second went to theirs). The rules were then
widened and now read all 40, so the set is a regression floor, not an accuracy
figure. Real reps' notes, with their shorthand, are still unmeasured.

## How well it reads replies

**A free local model on every reply set, 2026-11-12.** Qwen2.5-7B-Instruct
(Q4_K_M GGUF, 4.7 GB) on a CPU-only llama.cpp server, 4 cores, about 9 to 12 s a
reply, read all 792 labelled replies with the product's own triage prompt
(`LLM_PROVIDER=llamacpp node eval/model.mjs eval/fresh-*.jsonl`). The model
was never tuned on any of them; the rules were tuned on most.

| On the same replies | Rules | Model alone | Merged, old rule | Merged, now |
|---|---|---|---|---|
| Two honest sets (81 replies, never tuned on) | 49 | **70** | 69 | 68 |
| Five trap probes (100: stop words in live replies) | 84 | 66 | 69 | **84** |
| All 792 | 726 | 684 | 687 | **728** |
| False opt-outs, all 792 (a live lead suppressed) | 2 | 10 | 12 | **2** |
| Live replies read as a stop, all 792 | 19 | 66 | 71 | 37 |

On the 672 fresh replies the model reads 578 (86%), where the rules read 464
(69%) on the same sets *before* each was tuned on: a free model on a laptop
reads unfamiliar replies far better than keyword rules do. But it also falls
for stop words the rules have been taught to ignore: it read "Do you handle
unsubscribe links?" as an opt-out, "Can you resend the attachment? It didn't
open" as a bounce, "Call me later today, around 3pm" as not now, and four
away notices as "not now" (which drafts a reply to an auto-responder). The old
merge let every one of those through, because each lowers contact. Three
changes, chosen on these same sets (so the "now" column is tuned): a model's
opt-out or bounce is a task for a person, never a suppression by itself; a
model may not move a reply the rules read as interested; and a model may not
move a no-draft category to a drafting one at the same rank. The cost is
visible in the first row: the four opt-outs only the model caught (in the
honest sets) now pause the lead and reach you as a task saying the model reads
a request to stop, instead of going straight to the suppression list. Details,
per-set table and commands: `eval/README.md`, "A free local model on every
reply set".

**What the remaining false stops cost, 2026-11-12.** Sorted by what each
category does rather than its rank: "not interested" and "wrong person" end the
cadence with no draft and no task, so a live reply landing there is never read.
Under the merge above, 16 of the 792 were lost that way, 14 of them by the model
("ok", "Our team is pretty attached to the spreadsheet", "We already have
Salesforce"); its closes from a reply a person would read were right 11 of 25
times. Those closes now reach you as the model's reading, and a model may no
longer turn "What does it cost for a team of 12?" into an objection (it did 14
times, right 3). All 792: 735 right, 3 lost silently (the rules' own), 24 read
as less contact than asked. The cost is on the honest sets, 68 to 62 right:
six true "no"s now wait for one look instead of closing themselves.

**Real people's mail, 2026-11-10 (the first large real check).** On 19,153 real
business replies from the Enron corpus, read through the same path as the self-host
server (`node eval/enron.mjs`), the rules fired a stop (unsubscribe, left the company,
not interested, out of office, bounce) on 4.2% of them, and about 7 in 10 of those
stops were wrong: confidentiality footers read as opt-outs, "if you have any questions,
please contact me" read as a referral, "I left you a voicemail" read as leaving the
company. Narrow vetoes were written on one half and the other half was scored once:
wrong stops fell from 291 to 124 per 9,619 replies (30 to 13 per 1,000), right stops
from 113 to 108, precision 27% to 44%. An auto-reply sent from `postmaster@` is no
longer read as a bounce. Internal mail, not replies to outreach, and labelled by one
agent: details and labels in [`eval/README.md`](eval/README.md), "Real mail: the Enron
corpus".

**Second round, 2026-11-11, on a third unread half.** Lotus Notes quote headers
are now cut (quoted history caused a third of the wrong stops left), and "I left",
"please contact" and "I'm out" need the shape of a real departure, referral or away
notice. Scored once on 9,584 replies never read while tuning, labelled blind by a
separate agent: wrong stops 171 to 88 (17.8 to 9.2 per 1,000), right stops 76 to 79,
precision 29% to 46%. Details: [`eval/README.md`](eval/README.md), "Second round".

**Third round, 2026-11-11, on a fourth unread half.** A `Re:` subject (the thread's,
usually ours) is no longer read as the reply's words, and someone else's absence
("Mike is out of the office this week, but I'll follow up"), forwarding ("I'll pass
this along") and scheduling ("Saturday doesn't work for me") no longer stop a lead.
Scored once on 9,656 replies never read while tuning, labelled blind by a separate
agent: wrong stops 105 to 81 (10.9 to 8.4 per 1,000), right stops 47 to 46, opt-out
recall unchanged. Details: [`eval/README.md`](eval/README.md), "Third round".

**Fourth round, 2026-11-11, on a fifth unread half.** Whose absence it is (the nearest
subject before "out of the office": "Edison's CEO is traveling and won't be back"),
"out Friday, but in all next week", and a bare "No." that goes on to answer a question
("No. I don't think I know him") no longer stop a lead. Scored once on 9,589 replies never
read while tuning, labelled blind by a separate agent: wrong stops 69 to 48 (7.2 to 5.0
per 1,000), right stops 65 to 64, opt-out recall unchanged. Details:
[`eval/README.md`](eval/README.md), "Fourth round".

**Fifth round, 2026-11-11, on a sixth unread half.** A bare "No." stands only when the rest
of the reply declines in words that mean it ("NO. I need to know how many beds" and "no - I
never heard back" now reach a person); a short absence inside a working reply ("I have asked
Bob, Kim and Mechelle to attend ... I will be out of the office that day") goes to a person
instead of pausing the lead; "don't need the X" beside a request of the reader is scoping,
not a decline; third-person handovers ("She said that she passed it on to Fred") are not a
departed contact. Scored once on 9,538 replies never read while tuning, labelled blind by a
separate agent: wrong stops 69 to 52 (7.2 to 5.5 per 1,000), right stops 34 to 33, opt-out
recall unchanged. Details: [`eval/README.md`](eval/README.md), "Fifth round".

**Sixth round, 2026-11-11, on a seventh unread half, and a second reader.** Two sessions
wrote a round 5 in parallel, each scored blind on the same half by its own reader. The
readers agreed on 81% of stops, and the choice of reader moved the score by 1.0 to 1.4
wrong stops per 1,000, about one round's gain, though both ranked the rule sets the same.
Round 6 combines the two: an absence mentioned deep in a long reply, "don't need" about
something we don't sell, handovers someone else did. Scored once on 9,592 unread replies:
wrong stops 54 to 41 (5.6 to 4.3 per 1,000), right stops 45 to 45. Details:
[`eval/README.md`](eval/README.md), "Sixth round".

**Seventh round, 2026-11-11, on an eighth unread half: no measurable gain.** Vetoes from
the stops still wrong on the seven read halves cut wrong stops on the half they came from
by more than half (41 to 17), then changed one stop in 90 on 9,428 unread replies (4.0 to
3.9 wrong per 1,000, inside the reader effect). About half of each half's stops repeat text
from earlier halves, and most of what is left is the writer's own absence inside a working
reply, a policy choice rather than a phrasing fault. So rule rounds on Enron have stopped
paying; the reader's brief is now a file (`eval/enron-labels/READER.md`) for a person or
another model family to label from. Details: [`eval/README.md`](eval/README.md), "Seventh round".

**The away policy, 2026-11-11.** Every away stop on the eighth half was typed by a
person, so the product now tells the two apart. An auto-responder's notice (header,
"Automatic reply:" subject, template wording) still pauses the lead silently. A person who
writes back and says they are away is paused until the date they give *and* put in your
tasks to read. On the eighth half's 9,428 real replies, wrong silent stops fell from 37
to 17 (3.9 to 1.8 per 1,000), and the 33 away replies people wrote now reach a person.
All 365 real auto-replies in the corpus stay silent. That is a policy chosen with the
labels in view, not a blind score; what it costs (2 extra tasks per 1,000 replies) is in
[`eval/README.md`](eval/README.md), "The away policy".

**A reader from another model family, 2026-11-12: a small local model is not one.** Every
Enron label so far came from agents of one model family. `eval/model-reader.mjs` hands
`READER.md` to any local or hosted OpenAI-compatible model and labels the same stops. Llama
3.1 8B (CPU, no key) agreed with the agent reader on 54-76% of 298 stops, against 81%
between two agent readers, and its disagreements lean toward the rules: on 160 stops the
agent called `none`, it agreed with the rules on 74. Qwen2.5 7B, on one half, did better (66-74%) but leaned the same way. So neither can check them. Where the two
families do agree a stop is wrong (12 of 56 on the eighth half), the faults are plain ("not
interested in climbing a mountain"); one, "these dates don't work for him", is now vetoed.
Details: [`eval/README.md`](eval/README.md), "A third reader from another model family".

**Real opt-outs, 2026-11-10.** The other direction: of 113 distinct real
"take me off this list" messages found in the rest of the Enron corpus (451,475
messages, candidates chosen by a net written apart from the rules and read with
the engine's answer hidden), the rules filed 103 as unsubscribe (91%) before
any change. The ten misses ("please get me off", "delete me from the list",
"do not send me these charts") went to a person as unclear or a question, but
none stopped the sequence. Five narrow patterns now catch all but a typo, with
no new wrong stop on either earlier Enron half. Internal distribution-list mail,
one agent's labels: [`eval/README.md`](eval/README.md), "Real opt-outs".

**Real delivery failures (2026-10-24).** The one real-message check so far: the
117 bounce and auto-reply messages in flufl.bounce's test data (Apache-2.0,
copied to [`eval/bounce-corpus/`](eval/bounce-corpus/NOTICE); Sendmail, Postfix,
Exim, Qmail, Yahoo, Exchange, Mail.ru and others, 2000 to 2016), run through the
same path as the IMAP poller (`node eval/bounces.mjs`). Before the change 102 of
117 were read right and three hard bounces (Sendmail "Returned mail", Dovecot
"Automatically rejected", Mail.ru in Russian) came out as out-of-office, which
pauses a dead address instead of stopping it. The rules were then changed
looking at those misses, so 116 of 117 is a tuned figure, not a fresh one; the
one left is a list-moderation hold worded "could not be delivered". Labels for
the 10 non-bounces were set by an agent reading each message. Cold-outreach
replies from people are still measured only on agent-written text.

**Five more real bounces, one bug (2026-10-24).** The mail gem's DSN fixtures (MIT,
[`eval/bounce-corpus-mail/`](eval/bounce-corpus-mail/NOTICE)) were scored before any change:
5 of 5 read right as to category. But two of them name five failed recipients each and the
reader kept only the first `Final-Recipient`, so four dead addresses would have stayed in the
cadence. `parseMessage` now collects every permanently failed recipient (`dsn.failed`) and
`toReplyBlock` emits one block per address; a test pins it on the real file.

Measured on hand-written, labelled replies; the method and every file are in
[`eval/`](eval/README.md). The rules were tuned on two sets until they read all
120 replies correctly, so those sets are a regression floor, not an accuracy
figure. A third set of 40 was written afterwards and scored once
(`node eval/run.mjs eval/fresh-2026-10-21.jsonl`):

| On the 40 fresh replies | Result |
|---|---|
| Rules named a category | 23, right on 16 (70% precision) |
| Handed to you as unclear | 17; the word model's guess right on 10 |
| Unsubscribes caught by the rules | 2 of 5 (the other 3 went to you as unclear, paused) |
| Guesses that would draft where the truth contacts less | 5 of 17 (guesses never act) |

A second fresh set of 41 (`eval/fresh-2026-10-24.jsonl`, written later, scored
once, also not tuned on) read 27 right (66%): the rules named a category for
31, right on 24 (77%); 5 of 7 unsubscribes caught (the misses were "pls remove
from ur list" and a spam threat); no guess would draft where the truth
contacts less; the word model guessed 4 of the 10 handed over. Same author
type as the first set, so read both as ranges, not as accuracy on real inboxes.

A third set of 41 (`eval/fresh-2026-10-24b.jsonl`) scored 34 right (83%) before
any change, but its author had read the other sets' misses, so it flatters the
rules. It exposed two unsubscribes the rules missed ("cease and desist", a French
opt-out); both are now caught, along with German, Spanish and Italian phrasings
(untested on real mail). Details: `eval/README.md`.

The tuning history is the finding: the first rules scored 66/72 on their own
set and 24/48 (50%) on the second; after a round of broader patterns, the
fresh set still scored 15/40 (16/40 after the later "cease" pattern). Keyword rules do not generalise to the ways
people actually write, so this milestone treats them as a floor and hands
everything else to a person. A word model trained on the 120 replies reads
26/40 of the fresh set, better than the rules, but it misreads in the
dangerous direction too (it took "we'd prefer not to receive further emails"
for an objection), so it only suggests. Whether a model on the user's key
closes the gap is the next measurement (`eval/model.mjs`, ROADMAP M2).

**Seventh set, opt-outs (2026-11-03, `eval/fresh-2026-11-03c.jsonl`, 30 replies).** 24 opt-outs plus 6 near-misses, agent-written; scored once before the change: 10 of 24 opt-outs missed; after patterns for "do-not-contact list", "refrain from correspondence", "no-solicitation", "rather you didn't contact me", "leave our company out" and ES/FR/IT phrasings, 24 of 24 caught (tuned, not real inboxes).

**Fourth set, opt-outs (2026-10-25, `eval/fresh-2026-10-25.jsonl`, 42 replies).** Written by an agent that had read the rules' pattern list, aimed at unsubscribe wording (18 of 42), scored once before any change: 25 right (60%), rules acted on 25 and were right on all 25, and only 9 of 18 opt-outs were caught. Missed: "please stop", "Leave me alone", "Strike me from your lists", "I never gave you permission... Don't write again", "unsub", "take it off whatever list you bought", and French, German and Spanish "no longer send" phrasings. An unsubscribe that is not caught is paused for a person but not added to the suppression file, so this is the legal-risk direction. Patterns were added for each; the set then reads 34 of 42 with 18 of 18 opt-outs caught and still no wrong action, so that is a tuned figure. The rest are the old gap: "Pass.", "We tried something like this before", "try Priya Rao there" and a CFO-decides objection go to a person as unclear. The patch moved the 10-21 set from 16 to 17 right (3 to 2 opt-outs missed) and changed no other set. Author-written, not real inboxes.

### Real mail clients, quote stripping (2026-10-24)

On 11 real emails from GitHub's `email_reply_parser` fixtures (MIT;
[`eval/real-threads/`](eval/real-threads/README.md)) the old quote stripper read
5 right. It dropped replies typed under the quote (a bottom-posted "please remove
me" would have vanished), kept a wrapped "On ... wrote:" line and an Outlook
`*From:*` history. All 11 read right after the fix. Not sales replies and a small
sample: a regression floor, not an accuracy figure.

### Call prep and follow-up, measured

On labelled call notes (`eval/calls.mjs`): follow-up line sorting read 32 of 44
right before tuning and 24 of 26 on a fresh set; prep field detection found
about 61% of the fields mentioned in 20 fresh notes (precision 85%) and 48%
(precision 88%) in the first 30 before tuning. Misses are paraphrase; false
matches are rare. The brief says a "known" field may be a false match, so read
the quote. Notes are agent-written, not real calls.

2026-11-02: referral replies. A probe of 14 invented "wrong person" replies had 10 misfiled (one as interested). Added "I left X", "who owns/runs this", "direct inquiries to", "passed it on to" and the wrong-person phrase in six languages; 13 of 14 now route to `left_company` with the named address. Two replies on the existing fresh sets flipped to right, none to wrong (pinned in `engine.test.mjs`). Invented probes only.

2026-11-05: proposed meeting times (`slots.mjs`). When an interested reply offers a time ("Tuesday at 2pm", "Friday morning", "Nov 12 at 10:30", "tomorrow at 3"), triage returns `slots` with the date resolved from the reply's day, and the draft confirms that time instead of asking for one, with a question about their time zone (it never guesses one). Refused days ("can't do Tuesday") are skipped; a time the reply does not give is not made up. Across the 55 replies the eval sets label interested, it found a time in 19 and the reply categories did not change (rules still 72/72 on the main set). Weak spots: "after 3" and "next Tuesday" (read as the nearest Tuesday) are approximate; the sets are agent-written, no real prospect has used it.

2026-11-05 (later): `slots.mjs` also reads day-first dates ("12 Nov at 10:30", "the 3rd of December"), "noon"/"midday", "3pm on Thursday" and a bare "the 14th at 3pm" (next such day). Numeric dates (11/12) and ranges stay unread on purpose. Pinned in `slots.test.mjs`; fixture phrasings only.

## Use it

- **Voice (2026-11-01, optional):** the call section can take dictated notes ("next point" starts a new line, "period" and "comma" add marks) and read the brief or draft aloud, using the browser's own speech tools; the buttons appear only where the browser has them. In Chrome and Edge dictation sends audio to the browser maker's speech service; the page records and stores nothing. Tested: text rules by hand (`voice.test.mjs`), buttons by a Chromium click with a stubbed recogniser. Not tested: a real microphone or voice.

- **Page:** paste replies (each starting `From:`, or separated by `---`), and
  optionally your prospect CSV and suppression list. Download the updated
  prospects, the suppression additions, Deal Keeper rows, your tasks and the
  approved drafts.
- **CLI:** `node cli.mjs --replies replies.txt --prospects prospects.csv
  --suppression suppression.txt --offer offer.json --out out/` writes
  `queue.json`, `prospects.csv`, `suppression-add.csv`, `deals.csv` and
  `tasks.csv`. Set `LLM_PROVIDER`/`LLM_MODEL`/`LLM_API_KEY` (or
  `ANTHROPIC_API_KEY` etc., or `LLM_PROVIDER=ollama`) to add a model.
- **Agents:** `node platform/agents/tools.mjs call sales-agent runInbox
  --input '{"replies":"From: a@x.example\nPlease remove me.","today":"2026-10-21"}'`,
  or `call_tool` on the repository's MCP server.
- **Library:** `runInbox({ replies, prospects, suppression, offer, today })`
  returns `{ items, prospects, suppression, deals, tasks, summary }`.
  `runDaily({ tasks, prospects, suppression, done, today })` (in `daily.mjs`)
  returns `{ queue, held, dropped, stale, summary, brief }`; `runMorning` runs
  the inbox first, then the daily run.
- **Daily run, CLI:** `node cli.mjs --tasks cadence-tasks.csv [--replies replies.txt]
  [--prospects p.csv] [--suppression s.txt] [--done done.txt] --out out/` also
  writes `todays-queue.csv`, `left-out.csv` and `brief.md`.

## Files

- `sources/wa-public-works.mjs`: a list source for `--crm`. Washington subcontractors on public works jobs,
  from L&I's published prevailing-wage intents, the contractor registrations and the trades filed on each
  intent, which name the company's trade in `Industry` (official open-data APIs; nothing scraped or guessed). It drops individuals, writes the list only outside a git working tree, and
  `--summary` prints counts only. Built for PayApps (`ventures/payapps/outbound/README.md`).
- `sources/dod-small-shops.mjs`: a list source for `--crm`. Small manufacturers (machine shops, turned parts,
  aircraft parts, finishing and the rest of a NAICS list) that won DoD contracts in the window, from
  USAspending.gov's award search (official API, no key), grouped by UEI and ranked by awards, buying commands and
  recency. USAspending has no email or website, so those columns are left for a person to fill. Writes only
  outside a git working tree; `--summary` prints counts only. Built for CMMC Workspace
  (`ventures/cmmc/outbound/README.md`).
- `engine.mjs`: reply parsing (headers, quoted history, signatures), date
  finding, the triage rules, the policy per category, draft templates that
  state only what the user typed, and `checkDraft` (no number absent from the
  offer or their reply, no guarantees or fake urgency, no unfilled
  placeholder, an opt-out line).
- `learn.mjs` + `model.mjs`: the naive Bayes second opinion; `node learn.mjs
  --write` rebuilds `model.mjs` from `eval/replies.jsonl` and
  `eval/heldout.jsonl` (a test checks they match).
- `ai.mjs` + `byok.mjs`: model triage and draft polish on the user's own key;
  `byok.mjs` is a synced copy of `platform/llm/byok.mjs`.
- `daily.mjs`: the daily run (M3); `daily.test.mjs` builds its task lists with
  the real cadence builder.
- `eval/`: the labelled sets, `run.mjs` (rules and guesses) and `model.mjs`
  (a model, on your key).
- `invite.mjs`: a tentative `.ics` file for an exact time a prospect proposed (2026-11-06; `cli.mjs` writes `invites/`). Floating time, no zone guessed; none for "Friday morning" or "after 3pm". Nothing is sent; `invite.test.mjs`. 2026-11-06: the self-host approval queue links the same file under an interested reply with an exact time (`GET /api/invite?id=`, behind the admin token, audited, refused for suppressed addresses; fake mailbox only, `self-host/agent.test.mjs`).
- `cli.mjs`, `index.html`, `usage.mjs` (local-only counters with an opt-out).

`node --test` runs the suite.

**Stop is sticky (2026-11-02).** A contact who asked to stop or bounced (in this batch, the table or the suppression list) is not un-stopped by a later out-of-office, and a later interested/question/objection reply gets no draft, only a task to read both messages (`engine.test.mjs`, four tests).

**Non-English opt-outs (2026-11-04).** A second probe of 24 phrasings in SV, DA, NO, PL, TR, FI, CS and RO missed 13; all 24 are now unsubscribes (`engine.test.mjs`). Agent-written, unscored on real mail; unreadable replies still go to a person.

**Terse replies (2026-11-05).** A fresh 30-reply set of mobile-style phrasings went 23/30 after fixing two of my own labels, 0 overreach, 0 opt-outs missed; seven phrasings patched ("call me on", "send me 2-3 times", "sounds expensive", "I don't trust AI", "inbox is no longer monitored", "we're not the right company"), 30/30 on a set I tuned against, no older set fell (`eval/README.md`). Agent-written, unscored on real mail.

**Threats and handovers (2026-11-04).** A 27-phrasing probe found legal threats ("my lawyer will be in touch"), block/report threats, "stop mailing/texting me" and Italian "smettete di contattarmi" in unclear, and "forwarding this to our head of logistics" drafting a reply as interest. The first are now unsubscribes, the last a wrong-person hand-off (`engine.test.mjs`, with look-alikes pinned as not opt-outs). Agent-written, unscored on real mail. 

**Full mailbox (2026-11-05).** A bounce for a full mailbox or quota is tagged `mailbox_full` and its task says the address is probably real: try another channel before dropping the contact. First tried as a soft bounce (not suppressed); 8 of the 117 real bounces in `eval/bounce-corpus` are final notices for a full mailbox, so it stays a bounce. Unit tests plus that corpus; no real campaign.

**Limits.** Rules are tuned for English (opt-outs in about fifteen other languages are probed, not scored). Reads one reply at a time (a stop in the same batch is remembered, but not a full thread). Dates are
read in US order for `3/4`. The free page does not connect to a mailbox, so replies are pasted or exported; the self-hosted server ([`self-host/`](self-host/README.md)) does, tested on real Dovecot and Postfix, not yet a hosted provider.

**No warranty.** Free and as-is; not legal or sales-compliance advice. You are
responsible for honouring every opt-out, including ones this tool misses, and
for CAN-SPAM, GDPR/PECR, CASL and TCPA in your own outreach.

**Privacy.** The page runs in your browser and uploads nothing. With a model
key, each reply and draft goes from your browser to the provider you chose.

2026-11-05 (later): the two weak spots above are handled. "next Friday" said mid-week resolves to the following calendar week and is flagged `ambiguous`; the draft then says how it read the phrase ("I read 'next Friday at 11' as Friday 30 October") so a person sees it before sending. "Thursday after 3pm" is kept as a lower bound (`after`), not an exact time. Unit tests only; agent-written phrases, no real prospect.
