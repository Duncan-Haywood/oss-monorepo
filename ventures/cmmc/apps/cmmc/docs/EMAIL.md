# Email

CMMC Workspace sends account mail (transactional messages to the address a person typed, about
their own account) and one reminder: the affirmation reminder below. The code is a port of apps/jobshop-quote's (2026-11-25), itself from
apps/payapps and apps/grants; the rules below match that app's `docs/EMAIL.md`.

| Mail | When | Link | Expires |
| --- | --- | --- | --- |
| Confirm your email | sign-up (when verification is required), or "Send a new confirmation link" | `/verify-email?token=` | 24 hours |
| Reset your password | "Forgot password?" on the sign-in page | `/reset-password?token=` | 1 hour, single use; a reset signs the user out everywhere and marks the address confirmed |
| Affirmation reminder | daily cron, when a date reaches 60 or 7 days out (below) | `/?tab=affirmations`, and the signed `/unsubscribe?o=&u=&t=` | the stop link never expires (RFC 8058) |
| You already have an account | sign-up with an address that already has one (the API answers the same as a new sign-up, so it reveals nothing) | `/forgot-password` | n/a |

## When verification is required

`requiresEmailVerification` (`src/worker/services/auth/auth.ts`): always on production and any
HTTPS `APP_URL`, and wherever real mail is sent. Off only under `APP_ENV=test` (a worker test opts
in per request with the `x-test-require-email-verification: 1` header) and the plain-http offline
demo (`FAKE_EXTERNALS=true`), where mail goes to an in-memory fake nobody can open.

Where it is on:

- email+password sign-in answers 403 `EMAIL_NOT_VERIFIED` until the link is used; the sign-in form
  then offers "Send a new confirmation link";
- sign-up answers without a session, and the page says to check the inbox;
- opening the link confirms the address and signs the person in;
- an admin cannot add an account that has not confirmed its address to an organization
  (`addMember`, 400), so an account someone created with another person's address and never
  confirmed cannot be put into an organization under that address.

## Affirmation reminders

`src/worker/services/affirmations/reminders.ts`, run by the daily cron (`23 11 * * *`, after
midnight in every US time zone):

- **What:** every annual affirmation, self-assessment or POA&M closeout date on the Affirmations
  page that is 60 days out or less (stage 60) or 7 days out or less (stage 7), and one notice once
  a date has passed with no newer affirmation recorded (stage 0, `OVERDUE_STAGE`), sent only while
  the date passed at most 30 days ago (`OVERDUE_NOTICE_DAYS`), so a date that lapsed long before the
  first run does not start mailing; the page shows it in red either way. The notice asks the admin
  to record the affirmation if the official already entered it in SPRS. One message per member per organization per day, listing every date that reached a stage,
  with the eCFR basis and the planning-aid note (the app never submits to SPRS).
- **Who:** members with role admin or owner, with a confirmed address where sign-in needs one,
  who have not turned it off. Editors and viewers see the setting but get nothing.
- **Once:** each (org, level, deadline, due date, stage) is inserted into `affirmation_reminder_sent`
  before sending; only rows this run inserted are mailed, so overlapping runs never repeat one. A
  new affirmation moves the due date, so the next cycle is reminded again. A missed day sends on
  the next run. A failed send is logged with counts and not retried.
- **Stopping it:** the "Email me 60 and 7 days before each date falls due, and once if it passes" box on the Affirmations
  tab (`GET|PUT /api/orgs/:orgId/affirmations/reminders`, the member's own row in
  `member_notifications`), or the signed link in every message: `List-Unsubscribe` plus
  `List-Unsubscribe-Post: List-Unsubscribe=One-Click` point at
  `POST /api/unsubscribe/affirmation-reminders?o=&u=&t=`, and the text links the `/unsubscribe`
  page, whose button sends the same POST. GET never changes anything (scanners open links). The
  token is an HMAC-SHA256 of the list label, org id and user id under `AUTH_SECRET`
  (`src/worker/lib/unsubscribe-token.ts`, from apps/payapps); a bad one is a 404. Without an
  `AUTH_SECRET` of 32+ characters there is no link and the text points to the page instead.

## Suspect parts reminders (2026-12-06, `suspect-parts-reminder`)

`src/worker/services/suspect-parts/reminders.ts`, run by the same daily cron after the other two:

- **What:** each open item in the suspect and counterfeit parts register (Suppliers tab) whose
  report date (day aware + 60, FAR 52.246-26 (b)(2) and (b)(4) where the clause applies) is 14 days
  out or less (stage 14), 3 days out or less (stage 3), and one notice once it has passed (stage 0),
  only while it passed at most 30 days ago. Only rows with a report step unrecorded: no notice date,
  or no GIDEP date and no reason the report is not the shop's to make. Closed rows and rows shown
  authentic get nothing. Stages: `src/shared/suspect-reminders.ts`. One message per member per
  organization per day, with each item's number, item, supplier, report date and what is still to
  send, and a line that the app does not report to GIDEP or decide whether the clause applies.
- **Who:** members with role admin or owner, confirmed where sign-in needs it, who have not turned
  it off (`member_notifications.suspect_reminders`, on by default).
- **Once:** each (item, report date, stage) is inserted into `suspect_reminder_sent` before sending;
  only rows this run inserted are mailed. A changed date aware gives a new report date and a new set
  of stages. Deleting the item deletes its rows. A failed send is logged and not retried.
- **Stopping it:** the "Email me 14 and 3 days before an open item's report date" box on the Suspect
  and counterfeit parts card (`GET|PUT /api/orgs/:orgId/suspect-parts/reminders`), or the signed link
  in every message (`POST /api/unsubscribe/suspect-reminders?o=&u=&t=`, list label
  `cmmc:suspect-reminders-unsubscribe:v1`, so it never stops the affirmation or getting-started
  emails), whose page is `/unsubscribe?list=suspect-reminders&...`.

## Getting-started reminders (2026-11-30, `cmmc-getting-started-emails`)

`src/worker/services/getting-started/reminders.ts` (words in `src/shared/onboarding-email.ts`), run by
the same daily cron right after the affirmation reminders. Ported from Job Shop Quote's and PayApps'
getting-started emails.

- **What and when:** two plain-text emails, each at most once per organization, both written from the
  dashboard's getting-started checklist (`src/shared/getting-started.ts`), so an email never calls a
  step done that the page does not.
  - **Start** (`start`): the organization was created 3 to 30 days ago and not one requirement of its
    level is assessed. How to begin: the Controls tab, or "Import spreadsheet" for a shop that already
    tracks the controls in Excel; the system profile step too when it is still open.
  - **Next step** (`next-step`): created 7 to 60 days ago, at least one requirement assessed, the
    checklist not finished. What is done, then the next open step with its tab link (the unfinished
    assessment first, since everything else leans on it).
- **Once only:** a row in `onboarding_email_sent` (primary key org + kind, migration 0028) is inserted
  before the send, so overlapping runs never mail twice. An organization checked and not due is not
  claimed and is checked again the next day while inside its window; a send that reached nobody deletes
  the row so a later run can try. Up to 300 organizations per kind per run, oldest first. Sample
  workspaces (`organization.metadata` `{"sample":true}`) never get one.
- **To whom:** the organization's owners only, with a confirmed address where sign-in needs one and a
  safe address (`isSafeEmailAddress`). On by default; each owner turns it off for themselves under the
  dashboard checklist (`GET|PUT /api/orgs/:orgId/getting-started/emails`,
  `member_notifications.getting_started`; the GET says `eligible: false` to non-owners, who see no
  switch).
- **One-click stop link:** each email carries the owner's own signed link under the footer
  (`/unsubscribe?list=getting-started&o=&u=&t=`) and as RFC 8058 headers pointing at
  `POST /api/unsubscribe/getting-started?o=&u=&t=`. The token is signed for its own list
  (`getting_started` in `lib/unsubscribe-token.ts`), so it never stops the affirmation reminders and
  an affirmation link never stops these. A member who has left the organization reads as off; a POST
  for them is a no-op. Without an `AUTH_SECRET` of 32+ characters the emails go without the link.
- **What it names:** the organization's name (one line, 80 characters), counts of requirements, the
  checklist's own step titles and tab links. Nothing from evidence, notes or statements. The footer
  says the app is not a certification and submits nothing to SPRS.
- **Failures:** logged with org and user ids (addresses replaced by `[address]`); the cron never stops
  on one.

Tests: `src/shared/onboarding-email.test.ts` (wording, when each is null),
`test/worker/getting-started-reminders.test.ts` (windows, once only, owners only, samples skipped, the
switch, a failed send released, the stop link and its list separation, tenant isolation).

## Abuse limits

- Per user, durable in D1 (`verification` rows named `throttle:<kind>:<userId>`): 3 confirmation
  mails and 3 reset mails per 15 minutes, 1 "already have an account" mail per hour. A throttled or
  failed send never changes the API's answer, so neither reveals whether an address has an account.
- Per IP, Better Auth's in-memory limits on hardened deployments (best effort, per isolate): 3 a
  minute for resends and reset requests, 10 for resets, 10 for sign-in, 5 for sign-up.
- Logs carry user ids and kinds, never addresses, links or tokens.

## Providers (`src/worker/ports/email.ts`)

- Cloudflare Email Service through the Worker's `send_email` binding `EMAIL` (wrangler.jsonc), when
  `EMAIL_FROM` is set. Every recipient must be one bare address; subjects and display names are put
  on one line, so a name with a line break cannot add a header.
- `FakeEmailSender` in tests and the offline demo (never in production).
- `LogEmailSender` otherwise: logs that a message was not sent (recipient count and subject only).

`GET /api/health` reports `email: true` only when mail actually leaves the Worker. The deploy's
smoke test (`.github/workflows/cmmc-deploy.yml`) warns when it is false.

## Turning it on (owner)

1. Onboard the sender domain to Cloudflare Email Service (the same domain jobshop-quote uses works;
   Cloudflare adds the SPF and DKIM records on a zone it hosts).
2. Optional: set the repository variable `CMMC_EMAIL_FROM` (default
   `CMMC Workspace <no-reply@marisstella.app>`).
3. Run `cmmc-deploy`; the smoke test should print `"email":true`.

Not built yet: emailed invitations (members are still added by an existing, confirmed account's
address).
