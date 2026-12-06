# QuickBooks Online

PayApps sends each sent pay application to QuickBooks Online as an invoice to the general
contractor (Crew plan and up). QuickBooks has no retainage of its own in most companies, so the
invoice uses the pattern in `packages/qbo-sync` ("Retainage pattern"): retainage held is a
negative line on a `Retainage` item that posts to a `Retainage Receivable` asset account, and
retainage released is a positive line on the same item. The account's balance is retainage held
to date.

## What gets written

For a pay application (status submitted, certified or paid):

| Line | Item | Amount |
| --- | --- | --- |
| one per schedule-of-values line with a change | the company's own item when an admin chose one ("Your own item"), else `Contract Billing` (income account `Contract Income`) | what this application adds to column G: work this period plus the change in materials stored |
| retainage | `Retainage` (account `Retainage Receivable`) | line 8 minus the work lines: negative when held, positive when released |

The invoice total is always the application's own line 8 (`src/shared/qbo-invoice.ts`, tested in
`qbo-invoice.test.ts`): the retainage line is the difference, so nothing is recomputed from a rate.
With consistent history it equals minus the change in line 5; the planner reports any gap.

- **Customer:** the job's general contractor by name (`upsertCustomer`; an existing customer with
  that display name is reused).
- **Number:** `PA` + job number + application number, e.g. `PA24-117-03` (at most 21 characters,
  QuickBooks' limit). A retry first looks the number up, so a send that reached QuickBooks but not
  our database is recorded, not duplicated; a different invoice under that number is refused.
- **Dates:** the application date; due date = application date (or the period end, when the job's
  terms count from it) + the job's pay terms when set, the same date the cash report uses. On a
  pay-when-paid job (terms count from the owner's payment to the GC) the due date is that day + the
  terms once it is recorded on the application, or the job's outer limit ("in any event within 90
  days", from the application date) when that is earlier or the owner's payment is not recorded; an
  invoice sent with neither has no due date, and PayApps does not change an invoice already in
  QuickBooks when the date is recorded later.
- **Billing email:** the job's GC billing contact (`gc_billing_email`) as the invoice's own
  `BillEmail`, so "Send" in QuickBooks reaches the GC's accounts payable for that job. It is set on
  the invoice, never on the customer, because jobs for the same GC can bill different contacts. An
  address QuickBooks would refuse (over 100 characters) is left off with a note in the preview
  rather than failing the send; no contact, no billing email, and the preview says how to add one.
- **Sent once:** `qbo_invoice_syncs` keeps one row per pay application. Disconnecting keeps it.
- **Refused:** drafts; a negative line 8 (QuickBooks cannot take a negative invoice; record a credit
  memo there); an application that bills nothing.

## Your own item

Most companies already bill contract work with an item of their own (say "Electrical Labor",
posting to "Construction Income"), and their bookkeeper will not want a second income account
appearing. On the QuickBooks page an admin picks the item the work lines are billed with
(`GET /api/orgs/:orgId/quickbooks/items`, read live from QuickBooks; `PUT .../invoice-item` with
`{ "itemId": "<id>" | null }`). Stored on `qbo_connections` (`invoice_item_id`, `invoice_item_name`,
migration 0017).

- **Offered:** active Service and Non-inventory items that post to an income account
  (`listSaleItems`, `select * from Item where Type IN ('Service', 'NonInventory')`; QuickBooks
  queries return active items only). Checked again on save: the item must exist, be one of those
  types, post to an income account and not be the `Retainage` item (work on it would land in
  Retainage Receivable).
- **Sending:** the item is read again before each invoice (`getItem`). If it was deleted or made
  inactive in QuickBooks, the send stops with a 409 naming it and nothing is written; PayApps never
  falls back to the default on its own, which would post income somewhere the bookkeeper did not
  choose. With the chosen item, `Contract Income` and `Contract Billing` are never created.
- **Null** goes back to the default item. The preview on each pay application names the item.
- **Another company:** item ids belong to one QuickBooks company, so connecting a different one
  (another realm id) clears the choice; reconnecting the same company keeps it.
- Invoices already sent are not changed.

## An item per job

A contractor who bills service work apart from new construction, or a tenant-improvement job to
its own income account, can give one job its own item. Below the company's item on the QuickBooks
page, admins see every job (the sample job left out, closed jobs last) with "The company's item"
selected, and can pick another (`PUT /api/orgs/:orgId/quickbooks/job-items/:projectId` with
`{ "itemId": "<id>" | null }`; the job list comes back as `jobs` on `GET .../quickbooks/items`).
Stored on `projects` (`qbo_item_id`, `qbo_item_name`, `qbo_item_realm_id`, migration 0031).

- **Checked like the company's item:** active Service or Non-inventory, posting to an income
  account, not the `Retainage` item. The sample job is refused (409); a job in another company is
  not found (404).
- **Sending:** the job's item wins over the company's, and is read again before each invoice. If it
  was made inactive, that job's send stops with a 409 naming the job and the item; other jobs keep
  sending. The preview on each pay application names the item the job uses.
- **Null** goes back to the company's item (or the default when the company has none).
- **Another company:** the choice is tied to the QuickBooks company it was made in
  (`qbo_item_realm_id`), so connecting a different one ignores it; reconnecting the same company
  brings it back.
- Invoices already sent are not changed.

## An item per line

One job can carry work that belongs in different income accounts: switchgear sold as equipment,
labor, a design fee. Each job on the QuickBooks page has **Lines**, which opens its
schedule-of-values lines with "The job's item" selected; admins can pick another for any line
(`GET /api/orgs/:orgId/quickbooks/job-items/:projectId/lines`, and
`PUT .../lines/:sovLineId` with `{ "itemId": "<id>" | null }`). The job's row counts the lines that
have their own item (`linesWithOwnItem` on `GET .../quickbooks/items`). Stored on `sov_lines`
(`qbo_item_id`, `qbo_item_name`, `qbo_item_realm_id`, migration 0033).

- **Order:** the line's item, else the job's, else the company's, else the default. Each invoice
  line still bills exactly what the application adds to that line's column G; the retainage line is
  unchanged, so the invoice total is still line 8.
- **Checked like the company's item:** active Service or Non-inventory, posting to an income
  account, not the `Retainage` item. The sample job is refused (409); a line of another job, or a
  job in another company, is not found (404).
- **Sending:** every line item the invoice uses is read again first. If one was made inactive,
  the send stops with a 409 naming the line, the job and the item, and nothing is created; an
  application that bills nothing on that line still sends. When every work line has its own item,
  the job's and company's items are not read at all.
- **Preview:** each work line names its item when it differs from the job's.
- **Another company:** tied to the QuickBooks company it was chosen in, like the job's item.
- Invoices already sent are not changed. A line deleted from the schedule takes its choice with it.

## Class and location per job

QuickBooks Online Plus and Advanced can tag transactions with a **class** (say "New work",
"Service", or "New work:Tenant improvements") and a **location** (QuickBooks may call it a
division, property or department, whatever the company chose), so the profit and loss can be run
by class or location. A contractor who tracks them would otherwise have to open every invoice
PayApps sends and set them by hand. On the QuickBooks page, below the items, admins see every job
(the sample job left out, closed jobs last) with a class and a location picker
(`GET /api/orgs/:orgId/quickbooks/tracking`; `PUT .../quickbooks/tracking/:projectId` with
`{ "classId"?: "<id>" | null, "locationId"?: "<id>" | null }`, a key left out keeps its choice).
Stored on `projects` (`qbo_class_*`, `qbo_location_*`, `qbo_tracking_realm_id`, migration 0052).

- **Read from the company:** its preferences (`GET /v3/company/{realmId}/preferences`,
  `AccountingInfoPrefs.ClassTrackingPerTxn`, `ClassTrackingPerTxnLine`, `TrackDepartments`,
  `DepartmentTerminology`) and its active classes and departments (`select * from Class`,
  `select * from Department`). The panel only appears for a kind the company tracks, under the
  company's own word for locations. Sub-classes and sub-locations show with their parents.
- **Checked on save:** the class or location must be active in the connected company and that
  kind of tracking must be on (400 otherwise). The sample job is refused (409); a job in another
  company is not found (404).
- **Sending:** the company's preferences are read again with each invoice. A company that tracks
  one class per line gets the job's class on every line, work and retainage alike
  (`SalesItemLineDetail.ClassRef`); one that tracks a class per transaction gets it on the invoice
  (`ClassRef`). The location goes on the invoice (`DepartmentRef`). The credit memo for a balance
  closed short carries the same. A class or location made inactive stops that job's send with a
  409 naming the job and the choice, and nothing is created; a kind the company stopped tracking is
  left off. A job with neither costs no extra QuickBooks call.
- **Preview:** each pay application names the job's class and location.
- **Another company:** tied to the QuickBooks company it was chosen in, like the job's item.
- Invoices and credit memos already sent are not changed. Payments are not tagged: in QuickBooks a
  payment applied to an invoice follows that invoice.
- **To verify in a sandbox company:** the field names come from Intuit's published schema
  (packages/qbo-sync README, "Sources"), which marks the transaction-level `ClassRef` on a sales
  transaction as "Product: QBW" (the line-level `ClassRef` is "Product: ALL"). PayApps sends the
  transaction-level one only to a company that tracks one class per transaction, where a line
  class has no place in QuickBooks' own form. Intuit's QuickBooks Online reference page could not
  be read from the build environment (it renders in the browser), so check one invoice in such a
  sandbox company shows the class before relying on it.

## Payments received

Once the invoice is in QuickBooks, the panel lists each payment recorded on the pay application
(Payments received) with a **Send to QuickBooks** button (editors). Each becomes one QuickBooks
payment from the GC, applied to that invoice: amount, date received as the transaction date, and
the check number or reference as `PaymentRefNum` (first 21 characters). `qbo_payment_syncs` keeps
one row per payment.

- **Balance check first.** Before sending, PayApps reads the invoice and compares its open balance
  with what it expects: the invoice total less the payments it already sent (or marked). If they
  differ, someone entered a payment in QuickBooks directly or changed the invoice, and sending could
  count the money twice, so nothing is sent (409 `quickbooks_balance_mismatch`, both figures in the
  message). A payment larger than the open balance is refused the same way.
- **Already in QuickBooks.** When the bookkeeper entered a check in QuickBooks by hand, **Already in
  QuickBooks** (`?already=1`) records that and sends nothing, so later sends reconcile again.
- **Idempotency key.** Each send carries `requestid`, 32 hex characters derived from the org and
  payment ids (Intuit's Java SDK appends a `requestid` like this to every create,
  `PrepareRequestInterceptor.java`), so a retry of the same payment is the same request to
  QuickBooks. That QuickBooks answers a repeated `requestid` with the first result is Intuit's
  documented behaviour as we understand it but is not yet checked in a sandbox; the balance check
  does not depend on it.
- **Deleting a payment** that is in QuickBooks asks first (409 `payment_in_quickbooks`, then
  `?confirmQuickBooks=1`): PayApps never deletes or voids anything in QuickBooks, so the editor
  deletes it there too. If they don't, the next send is refused by the balance check.
- **Marked paid in full.** "Mark paid in full" asks for the date received and the check number and
  records the balance as one payment, which is then sent like any other. An application marked paid
  without a date shows the amount with no payment behind it on the pay-app page, with a form that
  records it as one payment (`POST .../payments/unrecorded`); until then there is nothing to send.
- **Not sent:** payments on an invoice that is in another QuickBooks
  company than the one connected now.
- **A balance closed short** (backcharge, disputed or written off; `src/shared/payments.ts`) is
  sent as a credit memo when an editor asks (below); until then the invoice keeps that open
  balance in QuickBooks. The balance check counts payments plus a credit applied to the invoice.

### Balance closed short (credit memo)

When the GC pays short and the rest is closed as a backcharge, a dispute or a write-off, the
invoice in QuickBooks still shows that balance open, so the A/R aging there disagrees with the cash
report. On the pay application's QuickBooks panel, **Send as a credit memo** (editors;
`POST .../pay-apps/:payAppId/quickbooks/short-credit`) writes one credit memo to the GC and applies
it to the application's invoice (`sendShortCredit` in `services/quickbooks.ts`, planned by
`src/shared/qbo-credit.ts`). `qbo_credit_memo_syncs` keeps one row per pay application
(migration 0032).

- **Payments first.** Every payment on the application must be in QuickBooks (sent or marked);
  until then the panel says so and the send is refused, so the open balance means one thing.
- **Balance check.** The invoice's open balance must equal its total less the payments sent. The
  credit is then exactly that open balance: the amount closed short, plus, when the GC certified
  less than line 8, a second line for the difference ("Certified by the GC at ..., below the ...
  billed"). Any other figure is a mismatch: 409 `quickbooks_balance_mismatch`, nothing sent; the
  editor checks QuickBooks and, if the credit is already there, presses **Already in QuickBooks**
  (`?already=1`), which records it and sends nothing.
- **What is written.** Number `CR` + the invoice number's tail (`PA24-117-03` becomes
  `CR24-117-03`), date = the day the balance was closed, customer = the invoice's customer, lines on
  the item the job's work lines are billed with (the job's own item, else the company's, else `Contract Billing`), so the
  income billed is reduced where it was booked, with the reason and the note as the description.
  `requestid` keys derived from the org and application ids go with the memo and its application.
- **Applied to this invoice.** PayApps reads the invoice back after creating the memo. If
  QuickBooks applied the credit there itself ("Automatically apply credits"), nothing more is
  sent. If the credit is still unapplied, PayApps applies it with a zero payment that links the
  invoice and the memo. If QuickBooks applied it to another open invoice of the GC, the row records
  `applied: false` and the panel tells the editor to move the credit to this invoice in QuickBooks;
  the balance check then keeps expecting the amount open on this invoice.
- **Retries.** A send that reached QuickBooks but not PayApps finds the memo by its number and
  records it, never a second one; a memo with that number for another customer or amount is
  refused.
- **Reopening** a balance that is in QuickBooks as a credit (reopening it, or deleting a payment of
  an application closed short) asks first (409 `credit_in_quickbooks`, then
  `?confirmQuickBooks=1`) and forgets the row; PayApps never deletes or voids anything in
  QuickBooks, so the editor voids the memo there.
- **Not sent:** the sample job; an invoice in another QuickBooks company than the one connected.
- History: `quickbooks_credit_sent` and `quickbooks_credit_marked` on the application.
- Not yet run against an Intuit sandbox: the credit memo and the zero-payment application
  (`packages/qbo-sync/README.md`, "Not yet verified").

### A cut on the certificate (credit memo)

When the GC certifies less than an application's line 8 and the application is not closed short,
the cut is billed again on the next application's line 8 (its `certificate_gap` invoice line; see
"What gets written"). Without a credit, QuickBooks then shows the cut open twice, on the earlier
invoice and on the next one, so the A/R aging there is high by the cut. On the earlier application's
QuickBooks panel, **Credit the cut in QuickBooks** (editors;
`POST .../pay-apps/:payAppId/quickbooks/certificate-credit`) writes one credit memo to the GC for
the cut and applies it to that invoice, leaving the certified amount open
(`sendCertificateCredit` in `services/quickbooks.ts`, planned by `planQboCertificateCredit` in
`src/shared/qbo-credit.ts`). `qbo_certificate_credit_syncs` keeps one row per pay application
(migration 0109).

- **When.** The invoice is in QuickBooks and the certified amount is below its total. Payments need
  not all be there: the invoice's open balance must equal its total less the payments PayApps sent,
  and at least the cut must be open; anything else is 409 `quickbooks_balance_mismatch`, nothing
  sent, and **Already in QuickBooks** (`?already=1`) records a credit entered by hand.
- **Closed short instead.** An application closed short does not show this card: its balance
  closed short credit carries the cut as its second line, so one memo covers both. Sent the other
  way round (the cut credited, then the application closed short), the short credit sees the cut
  already credited and credits only the amount closed short.
- **What is written.** Number `CG` + the invoice number's tail (`PA24-117-03` becomes
  `CG24-117-03`), dated the day the certificate was recorded, on the item the job's work lines use,
  one line "Certified by the GC at ..., below the ... billed (pay application #n); the difference is
  billed again on the next application". Applying, QuickBooks' own automatic application, retries
  and idempotency keys work as for the balance closed short.
- **Later payments** on the application expect the invoice's open balance less this credit.
- **A corrected certificate** after the credit was sent: the panel shows the credited amount and
  says to correct the memo in QuickBooks by hand; PayApps never edits or voids anything there.
- History: `quickbooks_certificate_credit_sent` and `quickbooks_certificate_credit_marked`.
- Not yet run against an Intuit sandbox (as for the other credit memos).

### Sent as soon as recorded (opt-in)

An admin can turn on **Send each payment to QuickBooks as soon as it is recorded** on the QuickBooks
page (`PUT /api/orgs/:orgId/quickbooks/auto-payments {enabled}`, `qbo_connections.auto_send_payments`,
migration 0030; off by default, and off again after a disconnect since that deletes the row). Then
every payment recorded on an application whose invoice is already in QuickBooks (the payment form,
"Mark paid in full" with a date, and recording the money of an application marked paid without one)
goes through the same `sendPayment` as the button, with every check above: plan, same company, open
balance, the requestid key. It never blocks the record: the payment is saved first, and a refusal
comes back as `quickbooksAuto: {sent: false, message}` on the response, shown under the payment form,
and the payment waits in the panel to be sent or marked by hand. A send is logged in the
application's history as `quickbooks_payment_sent`. Applications not yet sent to QuickBooks, and the
sample job, are left alone (`quickbooksAuto: null`). `services/quickbooks.ts`, `autoSendPayment`.

### Not yet in QuickBooks (cash report)

The Cash and retainage page lists every payment recorded on an application whose invoice is
already in QuickBooks that is not itself there yet (not sent, not marked as entered by hand),
oldest first, across the company's jobs: mostly automatic sends QuickBooks refused, which used to
wait unseen on each pay application's page. Any member sees the list
(`GET /api/orgs/:orgId/quickbooks/unsent-payments`, `unsentPayments`); editors get **Send to
QuickBooks** and **Already in QuickBooks** on each row, which call the pay application's own
`POST .../payments/:paymentId/quickbooks` route, so every check above runs again and a refusal shows
its reason. A payment whose invoice is in another QuickBooks company than the one connected now is
listed and flagged, without buttons. The sample job is left out, and the card hides while the
integration is dark or nothing is waiting. Each payment is joined to its invoice, application and
job within the org (`org_id` on every join).

### Joint checks (the supplier's share as a bill payment)

A joint check (`pay_app_payments.joint_payee`, `joint_payee_cents`) is received in full on the
invoice like any payment: the GC paid all of it. The supplier's share then leaves the company, by
endorsement or by a check after the deposit. Under the payment's row in the panel, once the check
itself is in QuickBooks (sent or marked by hand), an editor can **Send as a bill payment**: PayApps
reads the company's vendors, picks the one named like the supplier on the check (case, punctuation
and "Inc."/"LLC" ignored; nothing is picked when none or two match), lists that vendor's open bills
with the oldest ones covering the share ticked, and the company's bank accounts
(`GET .../payments/:paymentId/quickbooks/joint-share[?vendorId=]`). Sending
(`POST` same path, `{vendorId, bankAccountId, billIds}`) writes one QuickBooks `BillPayment`:

| Field | Value |
| --- | --- |
| `VendorRef` | the vendor picked |
| `PayType`, `CheckPayment.BankAccountRef` | `Check`, the bank account picked (the one the check was deposited to, so the check in and the share out net to what was kept) |
| `TotalAmt` | the share |
| `TxnDate`, `DocNumber` | the day the check was received, its check number (21 characters at most) |
| `Line[]` | the share spread over the bills picked, oldest first, each up to its open balance, each `LinkedTxn` `TxnType` `Bill` |
| `PrivateNote` | the supplier, the check number, the application and the job |

Refused, with nothing sent: a payment that is not a joint check; the check not yet in QuickBooks, or
in another company; a vendor, bank account or bill not in the connected company (bills are re-read
before sending); bills that owe less than the share (the rest would sit there as a vendor
prepayment: enter the supplier's bill first); a bill the older ones already cover; a second send.
The requestid key (from the org and payment) returns the first bill payment on a retry after a lost
response. **Already in QuickBooks** records a share entered by hand. Either is one row in
`qbo_joint_share_syncs` (migration 0117) and a history line (`quickbooks_joint_share_sent`,
`_marked`); deleting the payment then warns that both the payment and the share are in QuickBooks.
The field names are Intuit's v3 schema (`Finance.xsd` in Intuit's Java SDK: `BillPayment`,
`BillPaymentCheck`, `BillPaymentTypeEnum` `Check`/`CreditCard`; `AccountTypeEnum` `Bank`; read
2026-11-30), tested against hand-written fixtures and the in-memory fake, not yet a sandbox company.
Bills are queried by `VendorRef` and their `Balance` filtered in PayApps, since the schema marks
`Balance` filterable for QuickBooks Desktop only. Rules: `src/shared/joint-share.ts`; service
`sendJointShare` and `jointShareOptions` in `services/quickbooks.ts`; adapter `payBills`,
`listOpenBills`, `listVendors`, `listBankAccounts` in `packages/qbo-sync`.

### Late-payment interest (its own invoice)

An application paid in full after its due date, on a job with a late-payment rate, earns interest
the cash report lists under "Interest earned on late payments" (`paidLateApps` in
`src/shared/cash-report.ts`). On that row, and on a row already marked billed, **Invoice in
QuickBooks** (editors; `POST .../pay-apps/:payAppId/quickbooks/interest-invoice`,
`sendInterestInvoice` in `services/quickbooks.ts`, planned by `src/shared/qbo-interest.ts`) writes
one invoice to the GC. `qbo_interest_invoice_syncs` keeps one row per pay application (migration
0094); `GET /api/orgs/:orgId/quickbooks/interest-invoices` lists them for the cash page.

- **What is written.** Number `LI` + the application's invoice tail (`PA24-117-03` becomes
  `LI24-117-03`, whether or not the application itself was sent); customer = the job's GC (the
  same customer the application's invoice uses); date = the day the interest was marked billed,
  else today; one line for the interest, on the item `Late Payment Interest` (created on an income
  account of the same name the first time; an existing item or account of that name is reused,
  never changed, so a bookkeeper can point the item at Other Income in QuickBooks and later sends
  follow). The line reads "Interest on late payment of pay application #3, invoice PA24-117-03:
  $45,000.00 due 2026-09-30, paid 2026-10-31, 31 days late, at 1.5% a month (Subcontract § 7.2)";
  the invoice message names the job. The job's class and location and the GC billing email are
  set as on the application's invoice. No due date is set, so QuickBooks applies the customer's
  terms.
- **The figure.** The interest the cash report shows today, or, for an application already marked
  billed, the figure kept with the mark. Waived interest, and an application not on the paid-late
  list, are refused (409).
- **Marks it billed.** An application not yet marked is marked billed today with "QuickBooks
  invoice LI…" as the note, so it leaves the to-do list; an earlier billed mark keeps its date and
  note. Undoing the mark later leaves the row and the invoice (QuickBooks is the books of record).
- **By hand.** **Already in QuickBooks** (`?already=1`) records an invoice the bookkeeper entered
  and marks the interest billed ("Entered in QuickBooks by hand"); nothing is sent.
- **Retries.** A `requestid` derived from the org and application ids goes with the invoice, and a
  send that reached QuickBooks but not PayApps finds the invoice by its number and records it; an
  invoice with that number for another amount is refused.
- **Not sent:** the sample job; plans without QuickBooks; without a connection.
- History: `quickbooks_interest_sent` (with the invoice number) or `quickbooks_interest_marked`,
  and `interest_billed` when the send made the mark.
- Not yet run against an Intuit sandbox (`packages/qbo-sync/README.md`, "Not yet verified").

## Job costs from QuickBooks

Most subcontractors' bookkeepers already enter every vendor bill, check and card charge in
QuickBooks and tag it to a customer or job, so typing those costs again on the job-cost page is
double entry. **Costs from QuickBooks** on the job-cost page (editors, Crew plan and up) reads them
instead. Nothing is written to QuickBooks.

1. **Link the job** to the QuickBooks customer or job (sub-customer, "Acme General:Riverside
   Clinic") its expenses are tagged to (`GET .../projects/:projectId/job-cost/quickbooks/customers`,
   read live; `PUT .../job-cost/quickbooks/link {customerId | null}`). Stored in
   `job_cost_qbo_links` (one row per job, migration 0051) with the QuickBooks company (realm id) it
   was made in: connecting a different company ignores the link, reconnecting the same one brings it
   back. Only that customer's own lines are read, never its sub-customers', so linking a job to the
   GC's top-level customer does not pull in the GC's other jobs.
   **Companies that track jobs by class** (QuickBooks Online Plus and Advanced; the bookkeeper
   tags each bill line with a class such as "Jobs:Mesa Clinic" instead of a customer) link the job
   to that class instead: "Costs tagged by: Class" (`GET .../job-cost/quickbooks/classes`, read
   live, with `jobClassId`, the class on the job's invoices from the QuickBooks page, offered
   first; `PUT .../link {classId}`). The link row's `match_by` is "class" (migration 0054; the
   `customer_id`/`customer_name` columns then hold the class's id and full name). Lines are matched
   on the `ClassRef` of `AccountBasedExpenseLineDetail`, `ItemBasedExpenseLineDetail` (through
   `ItemLineDetail`) and `JournalEntryLineDetail`; a purchase order line with no class takes the
   order's own `ClassRef`. Bill, Purchase and VendorCredit carry no transaction-level class in
   Intuit's schema (PHP SDK `IPPBill`, `IPPPurchase`, `IPPVendorCredit`, `IPPPurchaseOrder`, read
   2026-11-26), so a company that sets "one class per transaction" still gets the class on each
   line in the API. Only the exact class is read, never its sub-classes, as with customers.
2. **Read a date range** (at most two years; `GET .../job-cost/quickbooks/lines?from=&to=`):
   `Bill`, `Purchase` (checks, cash and credit-card expenses) and `VendorCredit` lines whose
   `AccountBasedExpenseLineDetail` or `ItemBasedExpenseLineDetail` carries the linked `CustomerRef`
   (`packages/qbo-sync/src/costs.ts`). Vendor credits and card credits (`Credit: true`) count
   negative. `JournalEntry` lines count too when their `JournalEntryLineDetail.Entity` is the
   linked customer (type `Customer`, or the older `Job`) and their account is an expense account
   (`Classification` "Expense", or an `AccountType` of Expense, Cost of Goods Sold or Other
   Expense; enums from Intuit's Finance.xsd, read 2026-11-26): this is how an outside payroll
   service that posts each payroll as a journal entry split by job, and an accountant's reclass,
   reach the job. A debit is a cost and a credit counts negative (listed as "Journal entry"). Lines
   on any other account are left out, so an Accounts Receivable write-off that names the customer
   is not a cost. The chart of accounts (`select * from Account`) is read only when an entry in
   the window names the job, since a journal line carries its account's id and name but not its
   type; a line on an inactive account QuickBooks leaves out of that list is not read. Bill payments are not read, so a bill paid by check counts once. Each line gets a
   suggested category from its account or item name (`suggestCostCategory`: "Job Materials" is
   material, "Subcontractors" is subcontract, "Equipment Rental" is equipment), which the person
   checks before importing. Queries page by 1,000 rows, at most ten pages per transaction type; past
   that the list says to narrow the dates (`truncated`).
3. **Import the ticked lines** (`POST .../job-cost/quickbooks/import`), each on a schedule-of-values
   line (or none) and a category. The server reads QuickBooks again and takes the date, amount,
   vendor, memo and number from there, never from the browser; a line no longer there as listed
   (deleted, retagged, moved out of the dates) refuses the whole import (409) so nothing half-lands.
   The cost's reference is the transaction type and number ("Bill INV-7781", "Card").
   A line from one of the job's lower-tier subs whose insurance certificate is missing, expired,
   short of the job's requirements or expiring (the subs' insurance rule, ROADMAP "Subcontractors'
   insurance", parts 1 to 6) says so on its row before it is imported, and a note under the import
   button names those subs while one of their lines is ticked. It warns and never blocks.

- **Never twice.** Each imported cost keeps its source, `<realm>:<type>:<txn id>:<line id>`, in
  `job_cost_entries.qbo_source`, unique per org, so a second import (or two at once) skips it. A
  line imported into another job linked to the same customer shows as such and cannot be imported
  again.
- **The vendor's name is yours.** Each imported cost and purchase order keeps the QuickBooks vendor
  it was paid to, `<realm>:<vendor id>`, in `qbo_vendor_id` (migration 0127): the bill's
  `VendorRef`, or a check's or card charge's `EntityRef` only when its `type` is "Vendor" (an
  employee's or customer's id can equal a vendor's). A later import of the same vendor is saved
  under the name already saved for it here (renamed on the job-cost page, or merged on the Subs and
  suppliers page; the most recently changed row wins), even after the vendor is renamed in
  QuickBooks; a vendor new to the import takes the spelling already on the company's purchase
  orders and subcontracts when it is the same company (`vendorKey`: "abc supply, inc." is saved as
  "ABC Supply", "ABC Supply West" is not). The list says "Imported as ABC Supply, the name on your
  jobs" under such a line before it is imported (`savedAs`); amounts and every other field are
  QuickBooks'. Costs and orders imported before 2026-12-01 carry no id and are matched by name only.
- **Changed since.** When a bill is edited in QuickBooks after it was imported, the list shows the
  amount in PayApps next to QuickBooks' figure; the cost is not changed on its own. Edit or delete
  it on the page (a deleted cost can be imported again).
- **Payroll counted once.** Labor from a payroll journal entry and labor from a payroll report
  upload (or typed weekly totals) for the same weeks would count twice: use one source per job.
- **Not read:** payroll from QuickBooks Payroll (paychecks are not an Accounting API entity; upload
  the payroll report or paste weekly totals instead), and QuickBooks Projects' `ProjectRef` (a project is also a
  sub-customer, which is what is matched). Class tracking is not used to pick lines. Purchase
  orders are read separately, as commitments (next section).
- **Not sent:** the sample job is never linked. Viewers see whether a job is linked, nothing more.
- Not yet run against an Intuit sandbox (`packages/qbo-sync/README.md`, "Not yet verified").

## Purchase orders from QuickBooks

A sub that issues purchase orders in QuickBooks (switchgear, fixtures, a lift rental, a
lower-tier sub) already has its commitments there. **Read purchase orders**, under Costs from
QuickBooks on the job-cost page (same link, same dates, editors on Crew and up), lists them and
imports the ticked lines as commitments, so the job's estimate at completion counts what is still
to come. Nothing is written to QuickBooks.

1. **List** (`GET .../job-cost/quickbooks/purchase-orders?from=&to=`): `PurchaseOrder` lines whose
   `AccountBasedExpenseLineDetail` or `ItemBasedExpenseLineDetail` carries the linked
   `CustomerRef`, by the order's `TxnDate`, with its `POStatus` (Open or Closed) and
   `ManuallyClosed`. Open lines start ticked. Closed ones do not: QuickBooks closes an order when it
   is billed in full, or a person closes it by hand, and either way nothing more is to come on it.
2. **Import** (`POST .../job-cost/quickbooks/purchase-orders/import`, the same body as the cost
   import): each line becomes a commitment with the vendor, the order date, the line's amount and
   "PO <number>" as its reference, all re-read from QuickBooks; a line no longer there as listed
   refuses the whole import (409). A line put in the Subcontract category becomes a subcontract,
   any other a purchase order. The line's key, `<realm>:PurchaseOrder:<txn id>:<line id>`, is kept
   in `job_cost_commitments.qbo_source`, unique per org (migration 0053), so an order line is
   never imported twice.
3. **Bills made from an order are counted against it.** When a bill or check in QuickBooks is made
   from a purchase order, its line carries a `LinkedTxn` of type `PurchaseOrder`
   (`IPPLine.LinkedTxn`, `IPPLinkedTxn.TxnId`/`TxnLineId` in Intuit's PHP SDK, read 2026-11-26).
   The cost import keeps that link in `job_cost_entries.qbo_po_source`. Whichever is imported
   first, the cost is put on the commitment as soon as both are on the job, so the order's open
   amount shrinks as it is billed instead of counting twice. When QuickBooks names only the order
   and not its line, the cost goes on the order's one imported line on this job, and on none when
   there are several. Only costs on no commitment are moved, and only the costs or orders just
   imported, so a cost someone moved off an order stays where they put it.

- **Changed since.** An order edited in QuickBooks after import shows the PayApps amount next to
  QuickBooks'; change the commitment's amount on the page (a change order to a PO is a new amount).
- **Closed after import.** Closing an order in QuickBooks does not change the commitment. When an
  order is closed by hand with part of it never billed, lower the commitment to what was billed.
- **Not read:** item receipts, and partial receipt quantities (`Received`), which the open amount
  does not need: it is the order less the costs entered against it.
- Not yet run against an Intuit sandbox, like the cost import.

## Connecting

1. An admin presses **Connect QuickBooks** on `/orgs/:orgId/quickbooks`
   (`POST /api/orgs/:orgId/quickbooks/connect`). The server stores the SHA-256 of a random 256-bit
   `state`, bound to that org and that user, for 10 minutes, and returns Intuit's consent URL.
2. Intuit redirects the browser to `GET /api/integrations/quickbooks/callback`. The state row is
   deleted on first use; it must belong to the signed-in user, who must still be an admin of the
   org. The code is exchanged for tokens.
3. Tokens are stored only as AES-256-GCM ciphertext (`lib/token-box.ts`): key from `QBO_TOKEN_KEY`
   via HKDF-SHA-256, a random IV per write, the org id as additional data (a row copied to another
   org does not decrypt). Every refresh saves the newest refresh token (Intuit expires older ones).
4. **Disconnect** (`DELETE /api/orgs/:orgId/quickbooks`) revokes the refresh token at Intuit (best
   effort) and deletes the row.

Errors: an expired or revoked connection answers 409 `quickbooks_reconnect`; a QuickBooks fault
answers 502 (503 when retryable) with Intuit's message and its `intuit_tid` reference.

## Turning it on (owner)

Dark until all five are set; the UI then shows the panels. Tests and the offline demo
(`FAKE_EXTERNALS=true`, never production) use an in-memory fake company instead.

| Name | Kind | Value |
| --- | --- | --- |
| `QBO_CLIENT_ID` | secret | the owner's Intuit developer app (sandbox keys first) |
| `QBO_CLIENT_SECRET` | secret | same app |
| `QBO_TOKEN_KEY` | secret | at least 32 random characters, e.g. `openssl rand -base64 48`; changing it disconnects every company |
| `QBO_REDIRECT_URI` | var | `${APP_URL}/api/integrations/quickbooks/callback`, registered on the Intuit app |
| `QBO_ENVIRONMENT` | var | `sandbox` or `production` |

Before production: connect a sandbox company, send a pay application with stored materials and a
retainage release, and check the invoice and the Retainage Receivable balance in QuickBooks
(`packages/qbo-sync/README.md` lists the API details still to verify against a live sandbox).
Intuit's app review is needed before production keys work for other companies.
