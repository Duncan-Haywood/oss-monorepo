# T&M tickets

Time-and-material tickets for extra work (`/orgs/:orgId/projects/:projectId/tm-tickets`, every plan,
linked from the job page). Rules in `src/shared/tm-tickets.ts`, storage in `tm_tickets` (migration
0063), service `src/worker/services/payapps/tm-tickets.ts`, routes `src/worker/routes/org/tm-tickets.ts`,
PDF and CSV `src/worker/services/export/tm-ticket-export.ts`, page `src/client/pages/tm-tickets.tsx`.

## Why

When a GC's superintendent asks a sub for work outside the contract, the sub's money depends on a
ticket written up that day and signed on site, then priced and submitted as a change order before the
subcontract's deadline. Paper tickets get lost in trucks, go unsigned, or are never priced, and extra work with no
signed ticket behind it is hard to get paid for. Field and change-order tools for
contractors commonly carry a T&M module; no competitor page was read for this part, so nothing here
compares against one.

## What a ticket holds

- A number per job (the next free one, or a paper ticket book's printed number), the date of the work
  (at most tomorrow in UTC), the work done, the location, who directed it and a reference (the GC's field
  directive, an RFI number).
- Labor lines (trade, workers, hours each in quarter hours, rate per man-hour), material lines
  (description, quantity to three decimals, unit, cost per unit) and equipment lines (description, hours,
  rate per hour), up to 40 of each. A rate left blank is "priced later".
- Markups for labor, material and equipment (0-100%, basis points), each on its own section's subtotal.
  A new ticket starts with the latest ticket's markups, since the subcontract fixes them.
- Line amounts round half up to the cent (`laborCents` etc.); the total exists only once every line is
  priced (`priceTicket`), otherwise the page shows what is priced so far and how many lines are not.
- "Fill blank rates from this job's tickets" copies the latest rate used for the same trade, material or
  equipment name (`ratesFromTickets`, case and edge spaces ignored); nothing is filled without the click.

## The signature, and what it locks

- `PUT .../:ticketId/signature` records the GC representative's name, title and date (not before the
  work, not after tomorrow UTC) and, when they sign on the device, the drawn signature: the page's
  canvas exports a baseline JPEG (base64, at most 150,000 characters and 1600 px a side, checked by
  reading its start-of-frame marker, `jpegInfo`). Without a drawing it is "signed on paper", and the PDF
  says the signed original is kept by the contractor.
- The GC signs for the quantities, not the prices. Once signed, a change to the date, the work, the
  location or any quantity is refused (409) until the signature is taken off (`DELETE .../signature`,
  which deletes the image too); rates, markups, who directed it, the reference and notes still change
  (`signedFactsKey` is the comparison).
- `GET .../:ticketId/signature.jpg` serves the image to members only (`no-store`, `nosniff`, a
  `default-src 'none'` CSP).

## Billing on a change order

- `POST .../tm-tickets/change-order` with ticket ids (up to 50), a change order number and either an
  existing schedule-of-values line or a new line's item number. Every ticket must be signed, fully
  priced and on no change order; the change order is created by the same `createChangeOrder` the job
  page uses, pending, for the tickets' total, described as "T&M tickets 4, 9: <first ticket's work>
  and other extra work" (500 characters at most), and written to the job history.
- A ticket on a change order is billed: only its notes change, and it cannot be unsigned or deleted.
  Deleting the change order (on the job page) puts its tickets back to signed (`ON DELETE SET NULL`).
- Stages are read, never stored: not signed, signed and not on a change order, on a pending change
  order, change order approved, change order rejected (`ticketStage`).
- The log's headline is the signed work not yet on a change order: its count, its priced total, how
  many of those are unpriced, and the oldest one's work date, since subcontracts set deadlines for
  submitting extra work.

## Downloads

- `GET .../:ticketId/ticket.pdf`: the priced copy (rates, amounts, markups, total) with the drawn
  signature. `?prices=0` is the field copy: quantities only, with blank signature, name and date lines
  to sign by hand.
- `GET .../change-order/:coId/backup.pdf`: every ticket on that change order, priced, oldest first,
  each on its own page: the backup a GC asks for with the change order.
- `GET .../log.csv`: one row per ticket, oldest first, sections in dollars; formula-looking text is
  neutralised (`csvCell`).
- The PDF writer (`export/pdf.ts`) gained JPEG images for this: a DCTDecode XObject behind
  ASCIIHexDecode, so the file stays ASCII (`pdf-image.test.ts` checks the stream and the xref offsets).

The PDF and the page carry the same note: a signed ticket records what the GC's representative saw go
into the work; it is not an approved change order, and the subcontract says how extra work is
authorized, priced and billed.

## Roles and tenancy

Every member reads and downloads (including the signature image); editors and up write, sign, unsign,
delete and bill. Every query filters by `org_id` and the job; `test/worker/tm-tickets.test.ts` checks
another company gets 404 on every route, including billing its own change order with our ticket's id.

## The job's rate sheet (part 2, 2026-11-26)

- One per job (`tm_rate_sheets`, migration 0066): labor rates per man-hour by trade, equipment rates
  per hour, material costs per unit (with the unit), the labor, material and equipment markups (each
  optional: blank means "not set"), and where the rates come from as typed ("Subcontract Exhibit D,
  through 2027-06-30"). Up to 150 rates of each kind; a name may appear once per kind (case and edge
  spaces ignored, `rateSheetProblem`).
- `PUT .../tm-tickets/rate-sheet` saves it whole (editors and up); `DELETE` removes it; the log
  (`GET .../tm-tickets`) returns it as `rateSheet`, plus `rateSheetDraft`, a first sheet built from
  the latest priced rate per name on the job's tickets (`rateSheetFromTickets`) so a job that already
  has tickets is one click from a sheet.
- A new ticket starts with the sheet's markups where it sets one, otherwise the latest ticket's
  (`startingMarkups`). "Fill blank rates" takes the sheet's rate first, then the latest ticket's for
  names the sheet does not list (`jobRates`); still nothing fills without the click.
- Saving or removing the sheet never reprices a ticket. Instead, a ticket not yet on a change order
  lists each priced line or markup that differs from the sheet ("Labor: Journeyman electrician
  $98.50 a man-hour; the rate sheet says $95.00.", `rateSheetDifferences`), since GCs check T&M
  pricing against the subcontract's rates. A person decides which one is right.
- Copy from another job (2026-11-29, tm-rate-sheet-copy): `GET .../tm-tickets/rate-sheet/others`
  (editors and up) lists the sheets on the company's other jobs, closed ones included and the sample
  job left out, most recently changed first, at most 25 (`otherTmRateSheets`). Picking one fills the
  form with its rates and markups and a "where from" of "Copied from <job> (<its source>)"; nothing is
  saved until the editor checks the rates against this job's subcontract and saves.
- Company default sheet (2026-11-29, tm-company-rate-sheet): one per company
  (`tm_company_rate_sheets`, migration 0108), the same shape and checks as a job's sheet.
  `PUT`/`DELETE .../tm-tickets/rate-sheet/company` (admins and owners, since it reaches every job; the
  job in the path must be the company's) saves it whole or removes it. The log returns it as
  `companyRateSheet`, with `canSetCompanyRateSheet`. A job with no sheet of its own uses it: `rates`
  is `jobRates(rateSheet ?? companyRateSheet, ...)`, and the page starts new tickets from its markups,
  fills blank rates from it and checks unbilled tickets against it. A job's own sheet always wins.
  On the panel: a job without a sheet shows the default and "Give this job its own sheet" (the form
  filled from it, "where from" set to "Company default (<its source>)"); an admin gets "Make this
  job's sheet the company default", "Edit the company default" and "Remove the company default".
  Changing or removing it reprices no ticket. Tests: `test/worker/tm-tickets.test.ts` ("uses the
  company default sheet ..."), `test/unit/tm-rate-sheet-ui.test.tsx`.

## In the weekly email (part 2, 2026-11-26)

Signed tickets on no change order, across the company's active jobs (not the sample job), are listed
in the weekly "money to chase" email under "Signed T&M tickets to bill", one line per job, oldest work
first, at most 10 jobs (`ticketsToBill`, `tmToBillText`, docs/EMAIL.md). The line gives the ticket
numbers, the priced total, how many are not priced yet and the oldest work date, and links to the
job's T&M page. They are enough on their own to send the email.

## Photos and files, and the job history (part 2, 2026-11-26)

- Files per ticket (`tm_ticket_files`, migration 0072; `services/payapps/tm-ticket-files.ts`): photos
  of the extra work (the default kind), material backup (delivery tickets, receipts, supplier
  invoices), a scan or photo of a paper-signed ticket, and other. Up to 20 per ticket, the same type
  allow-list, 15 MB cap and company storage limit as every other file; objects under
  `orgs/{orgId}/projects/{projectId}/tm-tickets/{ticketId}/`, cleared when the ticket or the job is
  deleted. A file never changes what the GC signed or what a change order bills, so files stay open
  on signed and billed tickets: a photo found later is still evidence.
- `GET|POST .../:ticketId/attachments`, `GET|DELETE .../:ticketId/attachments/:fileId`: every member
  lists and downloads (served as an attachment with nosniff); editors add and delete.
- `GET .../:ticketId/packet.pdf` ("PDF + photos"): the priced ticket, an index, then every file kept
  with it, the paper-signed scan included (on a ticket signed on paper, that scan is the signature).
  `GET .../change-order/:coId/backup-with-files.pdf` ("CO backup + photos"): every ticket on the change
  order, then each ticket's files in ticket order, each named on the index with its ticket ("T&M 3:
  Photo of the extra work").
- The job history (`tmTicketEvents` in `@shared/job-history`, written by the route after the change
  succeeds, never for the sample job): written up, changed (naming the fields, with quantities apart
  from rates, since rates may change after the GC signs and quantities may not; a renumbering and a
  moved work date give both values), signed (name, title, date, drawn or on paper), signature taken
  off, billed on a change order (one row per ticket with its own total), deleted, and each file
  attached or removed. The history CSV's "About" column names the ticket ("T&M 3").
- Tests: `src/shared/job-history-tm.test.ts` (the rows and sentences),
  `test/worker/tm-ticket-files.test.ts` (upload, list, download headers, the count on the log, both
  packets, files on signed and billed tickets, storage, history, roles, tenancy, cleanup).

## Signing by email link (part 3, 2026-11-29)

The superintendent who asked for the work has often left by the time the crew finishes, and a ticket
that waits a week for a signature is the one that gets disputed. So an editor can email the GC's
representative a link to sign on their own phone (`services/payapps/tm-sign-requests.ts`,
`routes/tm-sign.ts`, page `pages/tm-sign.tsx` at `/sign/tm/<token>`).

- **Sending.** "Send to sign" on an unsigned ticket not on a change order takes the representative's
  name (prefilled from "directed by") and email. `POST .../:ticketId/sign-request` stores a request
  (`tm_sign_requests`, migration 0102) and emails a link from PayApps, reply-to the sender's own
  address. A new request cancels the ticket's pending one. The sample job sends none. Throttles: 30
  requests an hour per company and 5 a day per ticket (`SIGN_REQUEST_THROTTLE`), since the email goes
  to someone who has no account. `DELETE .../:ticketId/sign-request` withdraws the pending link.
- **The link.** 32 random bytes, base64url; only the SHA-256 is stored, so a copy of the database
  cannot sign. 14 days to sign, used once. `GET /api/tm-sign/:token` (no session) answers the field
  copy only: work, location, who directed it, the reference and the quantities, never a rate,
  markup or total. Reading it changes nothing, since mail scanners open links. An unknown or
  malformed token is 404.
- **What closes it.** Signed (once), withdrawn or replaced (410), expired (410), the ticket signed on
  the device or put on a change order (409), or the work or quantities changed after it was sent
  (409: the request keeps `signedFactsKey` of the ticket as sent, the same key that locks a signed
  ticket, so a rate change does not close it and a quantity change does). The page says which, and
  to ask the contractor for a new link.
- **Signing.** `POST /api/tm-sign/:token` needs a drawn signature (no "on paper" through a link), the
  name, an optional title, the signer's own date (checked like a signature on the device: not before
  the work, not after tomorrow UTC) and a ticked statement ("For <GC>, I saw the labor, material and
  equipment above used for this extra work on <date>. I sign electronically."). The request is claimed
  before the ticket is written, so a double submit signs once; a refused date or image reopens it.
- **What the ticket keeps.** The usual signature fields plus `signed_remote_email` and
  `signed_remote_at`; the PDF prints "Signed through a link emailed to <address>, <time> UTC" under
  the name, and the ticket page says the same. Unsigning clears them.
- **Who hears.** The member who sent the link gets an email when it is signed. The signer gets
  their own copy at the address the link went to (`signedCopyEmail`): the work, location and
  quantities (no rates, costs or totals), the name, title and date they entered, the time, and the
  same link, which keeps showing the signed ticket; reply-to the sender. Since 2026-11-29
  (tm-signer-copy) it carries the ticket's PDF (`signerCopyPdf`): the field copy, with their drawn
  signature and the "signed through a link" line, without rates, markups, totals or the ticket's
  notes, which the link never shows them. The signed page links the same file at
  `GET /api/tm-sign/:token/ticket.pdf` (no session; 409 before it is signed there or after the
  contractor takes the signature off; `no-store`, `nosniff`). The mail port takes attachments as PDFs
  only, at most three and 5 MB a message, each with a plain file name (`ports/email.ts`,
  `checkAttachments`); the fake sender makes the same check, so a test catches a file the real one
  would refuse. Two days before an unsigned
  link expires, the hourly cron (`sendSignRequestExpiryReminders`, `reminder_sent_at`, migration
  0103) emails the sender once, with a link to the job's T&M tickets: the token is never stored, so
  the reminder cannot carry the signer's link, and the fix is a new link or a signature on site. A
  link whose ticket was signed another way, billed or changed is claimed and skipped. The job history gets
  "signature requested from <name> by a link emailed to <address>", "the signature link ...
  withdrawn" and the signature row "through the link emailed to <address>", with no member as the
  actor.
- **Not recorded.** The signer's IP address or device. The record of who signed is the address the
  link went to, the name and signature they entered and the time; whether that is enough for a given
  subcontract or a dispute is for the contractor and their lawyer, not this page.

Tests: `test/worker/tm-sign-requests.test.ts` (email, view without prices, sign once, PDF line,
history, the signer's copy without prices and its PDF without prices or notes, the download and its
409s, closed by quantity change, replacement, withdrawal,
device signature and expiry, the one expiry reminder (none for signed or changed tickets, none before
the last two days), 404s, editors only, another company's ticket, a header-injection address, the
per-ticket throttle); `src/worker/ports/email.test.ts` (attachments: type, size, count, file name).

## Started from a daily report (part 3, 2026-11-29)

Extra work is usually done by the crew already on that day's daily report (docs/DAILY-REPORTS.md).
A new ticket can start from one, two ways: the "T&M ticket" link on a daily report's row (shown when
the report has an own-crew line; it opens this page with `?fromReport=<id>`), or "Start from a
daily report" above the new ticket's fields, which lists the job's reports with an own-crew line,
newest first, with their trades and man-hours. Either copies the report's date and its own-crew
lines (company left blank on the report) as labor lines, trade by trade, with the workers and the
hours each as the report has them (`ticketCrewFromReport` in `src/shared/tm-tickets.ts`), then fills
blank rates from the job's rates (`withJobRates`). The ticket number, the markups and any
material or equipment already typed stay.

- Other companies' crews on the report (the GC's, another trade's) are named under the form and
  left off: a ticket bills the contractor's own forces.
- The report counts the whole day, so the form says to cut the workers and hours to the time spent
  on the extra work before the GC signs. Nothing guesses that split.
- Nothing is saved until the user describes the work and saves the ticket; the copy reads the daily
  report log the user can already read, so a viewer sees no link and an editor of another
  company's job gets nothing (the log is tenant-scoped).

Tests: `src/shared/tm-from-daily-report.test.ts` (own crew taken, others named, empty lines
skipped, the 40-line limit) and `test/unit/tm-tickets-page.test.ts` (the form: date, labor lines,
rates from the job, markups kept, nothing from a report without own crew).

## Not yet

A company default set from its own settings page rather than from a job (it is set from any job's
T&M page for now), if contractors ask. For signing by link, the signer's copy,
its PDF and the sender's expiry reminder are done (2026-11-29, tm-sign-copy-and-reminder and
tm-signer-copy).
