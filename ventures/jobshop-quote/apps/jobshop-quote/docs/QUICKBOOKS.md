# QuickBooks Online

A won quote goes to the shop's QuickBooks Online company as an invoice in one click: the customer,
each part at the quantity it was quoted at and that quantity's price, and the customer's PO and the
job's work order number printed on the invoice. It is on every plan while the product is in early access, and dark until the owner
sets the Intuit keys (below).

Code: `src/shared/qbo-invoice.ts` (what the invoice says, pure), `src/worker/services/quickbooks.ts`
(connect, disconnect, send), `src/worker/ports/accounting.ts` (real, fake or none),
`packages/qbo-sync` (the QuickBooks Online API and Intuit OAuth, shared with payapps),
`src/client/routes/quickbooks.tsx` (the rate card's QuickBooks card and the won quote's card).
Tests: `src/shared/qbo-invoice.test.ts`, `test/worker/quickbooks.test.ts`.

## Connecting

An owner or admin presses **Connect QuickBooks** on the rate card page. The app stores a single-use
OAuth state (its SHA-256 only), bound to that admin and the shop, valid 10 minutes, and sends the
browser to Intuit. Intuit redirects to `/api/integrations/quickbooks/callback`; the state must be one
the same signed-in user started for a shop they still administer. Intuit's tokens are stored
AES-GCM sealed under `QBO_TOKEN_KEY` and bound to the shop's id (`src/worker/lib/token-box.ts`), so a
row copied to another shop does not decrypt. **Disconnect** revokes the tokens at Intuit (best effort)
and deletes them; the record of invoices already sent stays.

## Sending a won quote

On a won quote's page, the QuickBooks card lists each part with its quoted breaks. The quantity per
part is, in order: the one the estimator picks; else the break the customer accepted online (a part
they did not order is left off); else the line's only break. A part quoted at several breaks with
none of these must be picked. "Not ordered" leaves a part off. An estimator sends; a viewer sees
what would be sent.

What the invoice says (`planQuoteInvoice`, `invoiceMemo`):

- **Number:** `Q1001`, or `Q1001-R2` for Rev 2 (QuickBooks allows 21 characters).
- **Customer:** the quote's customer company, matched by display name. One the books already have is
  used as it is and never edited; a new one is created with that name.
- **Lines:** one per part, the shop's chosen item (below), else **Machined parts** (NonInventory, posting to the income account
  **Sales of Product Income**, QuickBooks' own default for product sales; both are found by name and
  created only if missing), description `BRK-114 Rev C, Mounting bracket` as the PDF names the part,
  quantity, unit price and amount from the quoted break exactly. A quantity that was not quoted is
  refused, never priced between breaks (the no-invented-prices rule of ARCHITECTURE.md).
- **Message on the invoice** (`CustomerMemo`): `Your PO 4500123. Work order 1042. Per our quote Q-1001 Rev 2.`
  The work order is the number the win gave the job (ROADMAP, "Work order numbers"), the same one on
  the traveler and the packing slip, so the customer's receiving dock and accounts payable match the
  bill to the parts. A part left blank is left out ("Per our quote Q-1001." with neither).
- **Bill to** (`BillAddr`): when the customer has a saved bill-to (the quote page's address card),
  the quote's customer company on the first line and the saved lines under it, as the quote PDF's
  "Prepared for" prints them; a full five-line address goes alone, since QuickBooks keeps five
  lines (`invoiceBillTo`, `src/shared/customer-address.ts`). With none saved, nothing is sent and
  QuickBooks fills in the customer's own billing address. The card shows these lines before the
  send ("Bill to, as the invoice will show it"), or says that none is saved and QuickBooks will use
  its own (`billTo` on `GET /quotes/:id/quickbooks`, the same `invoiceBillTo` lines the send and the
  Desktop file use; `BillToNote` in `src/client/routes/quickbooks.tsx`). It also says that the Online
  import CSV carries no address.
- **Ship to** (`ShipAddr`): the company over where the parts go, the saved ship-to, else the saved
  bill-to (blank ship-to means the bill-to, the packing slip's rule), five lines at most in the
  same way (`invoiceShipTo`). With no address saved, nothing is sent and QuickBooks fills in the
  customer's own shipping address.
- **Date:** today in the shop's time zone. No due date: QuickBooks applies the customer's terms.
- **Private note:** `From Job Shop Quote: Q1001.`
- Nothing internal: no costs, rates, markups, operations or notes.

### Once, and safe to retry

- A row in `qbo_quote_invoices` (one per quote) records the invoice; a second send answers 409
  "Already in QuickBooks as invoice Q1001".
- The create carries a QuickBooks `requestid` derived from the shop and quote, so a send whose
  response was lost and is pressed again gets the same invoice back, not a second one.
- If QuickBooks already has an invoice with the quote's number (sent before the response was lost,
  or typed by hand), it is reused only when its total is what this send would bill; a different
  total is refused with the number named, so the bookkeeper decides.

### Currency

The shop's currency (rate card) must be the QuickBooks company's home currency (read from the
company's preferences, `CurrencyPrefs.HomeCurrency`). A mismatch is refused before anything is
written, since the amounts would land in the company's currency. If a company's preferences do not
say, a US-dollar shop may send and any other is refused.

### Errors

An expired or revoked connection answers 409 "QuickBooks needs to be connected again"; a refusal by
QuickBooks answers 502 with QuickBooks' message; nothing is recorded as sent unless QuickBooks
returned the invoice. Logs carry ids only (shop, quote, invoice), never names, PO numbers or amounts.

## The invoice item

By default every line goes in under **Machined parts** posting to **Sales of Product Income**. A
shop that already books its sales its own way (a "CNC machining" service item posting to
"Machining Income", say) chooses that item instead: an owner or admin presses **Choose the invoice
item** on the QuickBooks card, and the list is read live from the company (its active Service and
Non-inventory items that post to an income account, with the account named). The choice is saved
on the connection, tied to the company it was chosen in: connecting a different company goes back
to the default. Choosing the default again forgets it.

- On save, an item that is not in the company, inactive, or not a Service or Non-inventory item
  posting to an income account is refused (400) with its name.
- At send, the item is read again; one made inactive since refuses the send (409), nothing written,
  and the admin chooses another. Neither "Machined parts" nor its account is created for a shop
  that chose its own.
- API: `GET /quickbooks/items` → `QuickBooksItemsDto`, `PUT /quickbooks/item` `{ itemId | null }`
  (admins; a viewer or estimator gets 403). The status (`GET /quickbooks`) names the item in use.

## Without the connection: the import file

Until the owner sets the Intuit keys (below), and for any shop that does not want to connect, a won
quote's QuickBooks card offers **Download invoice CSV**: the same invoice as a file for QuickBooks
Online's own invoice import (Settings, Import data, Invoices). `POST /quotes/:id/quickbooks.csv`
takes the same `choices` as the send plus `dueDays`; any member may download it, since it carries
only what the quote page shows. Nothing is recorded, so it can be downloaded again, and the quote
can still be sent through the connection later.

What the file says (`invoiceImportCsv`, `src/shared/qbo-invoice.ts`):

- **Columns:** Invoice No, Customer, Invoice Date, Due Date, Product/Service, Description, Qty,
  Rate, Amount, Message on invoice. QuickBooks asks on upload which column is which, so the names
  only need to be clear. Intuit's help says the import needs invoice number, customer, invoice
  date, due date and item amount, with every line repeating its invoice's number, customer and
  dates ([Intuit, "Import multiple invoices"](https://quickbooks.intuit.com/learn-support/en-us/help-article/import-export-data-files/import-multiple-invoices/L7E9Xrd8l_US_en_US),
  read 2026-11-28). We could not read the sample CSV QuickBooks offers in-product; if its column
  names differ, the mapping step still takes these.
- **Lines:** the plan the send uses (picked, accepted online, or the only break), each at its
  stored unit price and amount, as plain decimals (`1234.50`). A line whose amount is not quantity
  × unit price is refused, as on the send.
- **Number, customer, memo:** `Q1001`/`Q1001-R2`, the quote's customer company, and "Your PO ...
  Work order ... Per our quote ...". QuickBooks keeps the number only with custom transaction numbers turned on,
  and adds a new customer only with "Add new customers" ticked ([Intuit, import guide PDF](https://digitalasset.intuit.com/DOCUMENT/A5EA0szyV/import-invoices-quickbooks-online-guide.pdf)).
- **Product/Service:** "Machined parts", or the shop's chosen item when QuickBooks is connected.
  QuickBooks bills a name it does not have as its generic "Sales" item (Intuit's help).
- **Dates:** the shop's day as MM/DD/YYYY (choose that format on upload); due `dueDays` later
  (0 to 365), defaulting to "Net N" from the quote terms, else 30.
- **Cells** starting `=`, `+`, `-` or `@` (not a number) get a leading apostrophe, as the other CSVs.

QuickBooks' own limits (Intuit's help): 1,000 rows and 100 invoices a file, no negative amounts,
and no invoice import at all in a company that has set up sales tax; the card says so.

## QuickBooks Desktop: the IIF file

QuickBooks Desktop (Pro, Premier, Enterprise) has no connection here; it imports transactions from
IIF files (File, Utilities, Import, IIF Files). The won quote's card offers **Download for
QuickBooks Desktop (.iif)** under the CSV. `POST /quotes/:id/quickbooks.iif` takes the CSV's
`choices` and `dueDays` plus optional `customerName` (up to 41 characters), `itemName`,
`incomeAccount` and `terms` (up to 31 each); any member may download it, and nothing is recorded.

What the file says (`invoiceIif`, `src/shared/qbd-iif.ts`):

- **Rows:** the headers `!TRNS`, `!SPL`, `!ENDTRNS`; one `TRNS` row (type INVOICE) posting the
  total to the receivables account (`Accounts Receivable`) as a positive amount, with the number
  (`Q1001`), customer, memo ("Your PO ... Work order ... Per our quote ...") and due date; one `SPL` row per line
  posting to the income account as a negative amount, with a negative quantity, the exact rate,
  the line's description and the item; then `ENDTRNS`. The amounts sum to zero to the cent, and
  every row carries the invoice date: QuickBooks refuses an out-of-balance transaction, and one
  whose split dates differ (error 11091).
  Sources, read 2026-11-30: [Intuit, "IIF Overview: import kit, sample files, and headers"](https://quickbooks.intuit.com/learn-support/en-us/help-article/list-management/iif-overview-import-kit-sample-files-headers/L5CZIpJne_US_en_US);
  invoice examples with negative split amount and quantity on [Intuit's community](https://quickbooks.intuit.com/learn-support/en-us/other-questions/importing-invoices-via-iif-why-are-they-out-of-balance-qb/01/1411871),
  where names a company lacks were added on import; the date rule, [error 11091](https://quickbooks.intuit.com/learn-support/en-us/other-questions/iif-import-error-if-the-transaction-header-contains-a-date-then/00/929960).
- **Names:** customer, item and accounts exactly as typed (blank: the quote's customer company,
  "Machined parts", "Sales"). Desktop adds a name its lists lack, so a name over Desktop's length
  (41 for customers, 31 for items and accounts) is refused rather than shortened into a new entry.
  `Customer:Job` and `Parent:Sub` names pass through.
- **Payment terms:** the card's **Terms** field (single and batch) goes in the `TERMS` column
  of the `TRNS` row, after `DUEDATE`, as typed: the name of an entry in the company's Terms list
  ("Net 30", "Due on receipt", "2% 10 Net 30"). Blank writes none. The placeholder suggests
  QuickBooks' own name for the chosen due days ("Net 15"); it is never written unless typed.
  The due date is still written in `DUEDATE`: an imported invoice does not compute it from its
  terms. Type a name your list already has. We have not checked what Desktop does with one it
  lacks, so a name over 31 characters is refused rather than cut. Header order from an
  invoice example on [Intuit's community](https://quickbooks.intuit.com/learn-support/en-us/other-questions/iif-import-invoices-qb2018-pro-desktop/00/1521800)
  (`... ADDR4 DUEDATE TERMS ...`, read 2026-12-01).
- **Bill to:** the `ADDR1` to `ADDR5` columns of the `TRNS` row (after `TERMS`) carry the same
  lines as the Online send: the customer company over the saved bill-to, or blanks when none is
  saved. The `ADDR` columns are the ones on the `TRNS` header of the community invoice example
  above (`BADDR` columns belong to the customer list, `!CUST`, which this file does not write).
  Single and batch files both write it, each invoice with its own customer's address.
- **Text:** tabs and line breaks become spaces, a double quote becomes two apostrophes (`0.500''`),
  and a leading `=`, `+`, `-` or `@` that is not a number gets an apostrophe. Bytes are
  Windows-1252, the encoding Desktop reads IIF in; a character outside it becomes `?`.

Not written: class, sales tax (`AUTOSTAX`) lines, the ship-to address, and the "to be printed"
flag (set to N). We have not checked whether Desktop keeps more than 41 characters of an address
line (the saved lines take up to 70). Not yet checked by importing into a real Desktop company file; back the
file up first, since QuickBooks cannot undo an IIF import.

## Each customer's own payment terms

Most shops bill most customers on the shop's terms and a few on their own: the aerospace prime on
Net 60, the new walk-in on "Due on receipt". Typing those on every invoice card is how one gets
missed. Open a customer on the **Customers** page and save their **Payment terms**, as the
company's QuickBooks Terms list names them (one line, up to 31 characters; blank forgets them;
`PUT /customers/terms` `{ company, terms }`, estimators and up, only for a company the shop has
quoted). Saved per customer, keyed like the addresses and books names
(`src/worker/services/customer-terms.ts`, rules in `src/shared/customer-terms.ts`).

- **The single quote card** starts from them: its due days are the days the terms name ("Net 45"
  is 45, "Due on receipt" and COD the invoice date) and the Desktop **Terms** field is filled with
  them (`customerTerms` and `defaultDueDays` on `GET /quotes/:id/quickbooks`). Both can still be
  changed before the download.
- **A batch file** gives each such customer's invoices their own due date and, in the IIF, their
  terms as `TERMS`; the card's due days and terms apply to every other customer. The list carries
  each quote's `paymentTerms`, and the card names the customers whose saved terms win.
- Terms that name no days ("2% 10th Prox") are still written as the Desktop terms; the due date then
  comes from the card.
- A customer with nothing saved keeps the old default: "Net N" read from the shop's quote terms.
- The Customers page lists the terms under the customer and its CSV has a **Payment terms** column.
- A spelling merged into another customer on the Customers page ("Beta Inc" into "Beta Machining")
  invoices on that customer's terms, and terms saved under it are saved for that customer; terms
  saved under the spelling before the merge are the fallback, and come back if the merge is undone.
- The Online CSV has no terms column, so there only the due date follows them; the connection's
  one-click send writes no due date at all (QuickBooks applies the customer's terms from its own
  customer record).

## Several won quotes in one file

A bookkeeper who invoices a week of wins at once should not download ten files. The quote log's
**Won quotes into QuickBooks, in one file** card lists the 200 most recent wins (newest first), each
ticked by default when it is ready, and downloads one QuickBooks Online CSV or one Desktop IIF with
an invoice per ticked quote (`src/worker/services/quickbooks-batch.ts`).

- `GET /quotes/invoice-batch`: each won quote with its invoice number, customer, PO, total, line
  count, and `problem` (null when ready). Not ready: its lines were quoted at several quantities
  and the customer accepted none online (pick them on the quote's own card, where the single file
  is downloaded); it came from the sample RFQ (invented customer); it was already sent through the
  connection (`inQuickBooks`: importing it too would bill it twice).
- `POST /quotes/quickbooks-batch.csv` `{ quoteIds, dueDays }` and `POST
  /quotes/quickbooks-batch.iif` `{ quoteIds, dueDays, itemName?, incomeAccount?, terms? }`: any member, as
  for the single files; each download is recorded (next section). Every quote must be ready, or the answer is a 400
  naming each one that is not and why; nothing partial is written. The same quote twice is refused.
- Each invoice is planned exactly as the single-quote file plans it with no picks (the accepted
  online quantities, else each line's only break), so a quote's invoice in the batch equals its
  own file's (unit tests: `invoicesImportCsv([inv])` is `invoiceImportCsv(inv)`, and each IIF block
  is the single file's block). One due-date rule for every invoice in the file.
- **Online CSV:** the header once, then every invoice's rows, each repeating its own number,
  customer and dates, which is how the import tells invoices apart. At most 100 invoices and 1,000
  rows a file (QuickBooks' own limits, quoted above); over either is refused before anything is
  written, and the card says to untick some.
- **Desktop IIF:** the `!TRNS`/`!SPL`/`!ENDTRNS` header once, then one `TRNS ... SPL ...
  ENDTRNS` block per invoice, each balanced on its own. Like the single file, not yet imported into
  a real Desktop company file; back the file up first. The customer is each quote's books name
  (next-but-one section), else its customer company; one still over Desktop's 41 characters is
  refused by quote, and the card opens its customer-name list with the count too long. The
  100-invoice cap is kept for Desktop too.
- The list reads quotes, lines, acceptances and sent invoices in a fixed handful of D1 statements
  (ids in slices of 90, `db/in-chunks.ts`), never one per quote, inside the free plan's 50 queries
  a request.

Tests: `src/shared/qbo-invoice.test.ts` and `src/shared/qbd-iif.test.ts` ("several invoices"),
`test/worker/quickbooks-batch.test.ts` (the list and its reasons, both files in the order chosen,
the refusals, a sent quote flagged, another shop's quote).

## Billing a partial shipment

A shop that ships 60 of a 100-piece order bills the 60 now and the 40 later, both at the price on
the customer's PO: the 100-piece break's. The smaller break (the 50-piece price, higher each) is
not what the customer agreed to, and a quantity of 60 was never quoted, so before this the card
refused the invoice and the bookkeeper typed it by hand.

On the quote's QuickBooks card each line has "Shipped on this invoice" beside the quantity ordered
(blank bills all of it). Fewer than ordered makes the invoice a partial shipment's:

- Each partial line bills the pieces shipped at the ordered break's unit price, exactly (a price to
  the tenth of a cent keeps its rate), and its description ends "(60 of 100 ordered)" so the
  customer's accounts payable can match it to the PO line. Lines shipped in full are unchanged.
- The invoice is numbered by shipment: `Q1001-S1`, then `Q1001-S2` (`Q1001-R2-S1` for a revision),
  and "Shipment 1." is printed in the message after the PO and work order. The number is typed on
  the card (1 by default) and required by the API for a partial invoice (`shipment` on
  `POST /quotes/:id/quickbooks.csv` and `.iif`, 1 to 99), because two shipments under one number
  would merge into one invoice on a QuickBooks Online import.
- Refused, never rounded or guessed: more pieces than ordered (bill the order, or revise the quote
  for an overrun), fewer than 1, and a count whose amount would be a fraction of a cent at a price
  to the tenth of a cent; the error names the step that works (for $0.153 each, multiples of 10).
- The connected send (`POST /quotes/:id/quickbooks`) refuses a partial invoice with a 409 and says
  to use a file: it keeps one invoice per quote (`qbo_quote_invoices`), so a first shipment sent
  there would block the rest. Every piece shipping is a whole-order invoice and sends as before.
- The quote's file record (below) keeps the last download only, so after S1 and S2 it names S2.
  The app does not total what has shipped against the order: each shipment's pieces and number are
  typed. Batch files bill whole orders only.

`planQuoteInvoice` (`shipped` per choice, `ordered` and `partial` on the plan), `wholeCentStep`,
`qboDocNumber(..., shipment)` and `invoiceMemo` in `src/shared/qbo-invoice.ts`. Tests:
`src/shared/qbo-invoice.test.ts` ("a partial shipment's invoice"), `test/worker/quickbooks.test.ts`
(both files numbered S1 and S2, the refusals, the send's 409).

## Which quotes went into a file

Without the connection, nothing told the bookkeeper which wins were already in last week's file,
and the batch card ticked every ready quote by default, so the easy mistake was importing a quote
twice and billing the customer twice. Now every import-file download, Online CSV or Desktop IIF,
from the quote page or the batch card, records each quote it carried in `qbo_file_exports`
(migration 0057; `src/worker/services/quickbooks-exports.ts`): format, invoice number, total,
who and when, one row per quote, a newer download replacing it.

- The batch list's items carry `inFile` (null, or that record). The card leaves those quotes
  unticked by default and says "In a QuickBooks Online file 2026-11-30" under the invoice number;
  after a download it reloads and resets the ticks, so the next file starts without them.
- The quote's own QuickBooks card (`GET /quotes/:id/quickbooks`, `inFile`) says the quote was
  already downloaded as which invoice, for how much, when and by whom, above the download buttons.
- A reminder, never a refusal: a download is not proof of an import (the file may never reach
  QuickBooks, or the import may fail), so a recorded quote can be ticked and downloaded again.
  QuickBooks Online also warns on a duplicate invoice number; Desktop does not.
- Written after the file is built, so a refused download (a quote not ready, a name too long)
  records nothing. Rows go 12 a statement (8 columns, under D1's 100 bound parameters) in one batch.
- "Not imported" (2026-11-30): when the import failed or the file was never used, the quote's note
  has "Mark as not imported" and the batch row a "not imported" link. Both call
  `DELETE /quotes/:id/quickbooks-file` (any member, like the download it undoes; another shop's
  quote is a 404), which deletes the quote's row and returns the quote card's data; a quote with no
  row is a no-op. The batch card then ticks the quote by default again.

Tests: `test/worker/quickbooks-batch.test.ts` ("remembers which quotes went into a file", "records a
single-quote file too", "forgets a file record on 'not imported'").

## Customer names as your books spell them

QuickBooks, Online and Desktop alike, matches an imported invoice's customer by exact name and adds
any name it lacks as a new customer. A quote typed for "Example Robotics" imported into books that
call it "Example Robotics, LLC" makes a second customer with one invoice on it, and the bookkeeper
merges them by hand. And a customer company over Desktop's 41 characters could not go in a batch
file at all. So the name is typed once and remembered per customer (`qbo_customer_names`, migration
0059; `src/worker/services/quickbooks-customers.ts`):

- Keyed by the quote's customer company with spaces collapsed and case folded
  (`customerKey`, `src/shared/qbo-customer.ts`), so "ACME  Inc" and "Acme Inc" are one customer.
  The books name is kept as typed (spaces collapsed), up to 41 characters; `Customer:Job` works.
- Where it is typed: on a quote's QuickBooks card ("Customer, as in your QuickBooks", now above
  both download buttons and used by both), and on the batch card's **Customer names in your
  QuickBooks** list, one row per customer in the ticked quotes, filled with the remembered name.
  The list opens by itself when a customer is over 41 characters.
- The API: `customerName` on `POST /quotes/:id/quickbooks.csv` and `.iif` (omitted: the
  remembered name, else the company; blank: the company, and the remembered name is forgotten);
  `customerNames: [{ customer, name }]` on both batch downloads (names for customers not in the
  file are ignored). `GET /quotes/:id/quickbooks` and the batch list carry `booksCustomer`.
- Saved after the file is built, so a refused download changes nothing; a name equal to the
  company, or blank, deletes the entry. Upserts go 16 rows a statement in one D1 batch.
- The one-click send through the connection uses the same name (2026-12-01; `sendCustomer` in
  `src/worker/services/quickbooks.ts`): `customerName` on `POST /quotes/:id/quickbooks` with the
  CSV's rule, and the card's field now sits above the Send button. The customer is found by that
  display name and used as it is (its company name and email are never edited); a name QuickBooks
  lacks is added with the quote's company as its company name, as the import would. A
  `Customer:Job` name is found by the job's own name, which QuickBooks Online keeps unique across
  customers and jobs, and is never created (one made through the API would be a top-level customer,
  not a job under the parent): the send is refused with "add the job under its customer in
  QuickBooks". A typed name is remembered only once the invoice is in QuickBooks.
- Picking from the connected company's customer list (2026-12-01, claim `qbo-customer-picker`):
  `GET /api/orgs/:orgId/quickbooks/customers` (estimators and up, the people who can send; 409
  without a connection) reads the active customers and jobs live (`listCustomers` in
  `packages/qbo-sync`, paged past QuickBooks' 1,000-row query limit up to 10,000, `truncated`
  beyond), each as its display name or, for a job, `Customer:Job` from `FullyQualifiedName`. The
  send card offers them as the field's suggestions and says, as the name is typed, whether the
  name the send would use is in the books, a job the books lack (the send would refuse it), new
  (the send adds it), or close to a books name (`matchBooksName`, `src/shared/qbo-customer.ts`:
  case, punctuation, "&"/"and", a leading "The" and trailing legal forms such as Inc, LLC or Co.
  ignored, and the books' company names compared too), with a "Use" button per suggestion (at
  most three, customers before jobs). Nothing is picked without the estimator, and reading the
  list writes nothing. The list is cached five minutes per shop in the browser; names never reach
  the logs (the count does).
- The same check on the batch card (2026-12-03, claim `batch-books-customer-check`): with
  QuickBooks Online connected, an estimator's **Customer names in your QuickBooks** list offers the
  company's customers as each row's suggestions and says under each row whether the name the file
  will carry is in the books, close to a books name (with its "Use" buttons), a job the books lack,
  or new (the Online import adds it). The section's heading counts them ("2 already there, 1 new",
  "1 to check against your books") and opens by itself when a name is close or a missing job, then
  stays as the user leaves it. It reads the same cached list as the send card and nothing more:
  members below estimator, shops without a connection, and an empty batch see the card as before.
  The check is against the Online company, so it says nothing about a Desktop company's names.

Tests: `test/worker/quickbooks-customers.test.ts` (remembered across quotes and into the batch, a
long name typed on the batch card, blank forgets, a refused download saves nothing, per shop);
`test/worker/quickbooks.test.ts`, "the send's customer, as the books name it" (a remembered name
reaches an existing customer without editing it, a typed one is added and remembered, blank goes
back to the company, `Customer:Job` only to a job that exists). The customer list: `test/worker/quickbooks.test.ts`, "the company's customer list for the send
card" (customers and jobs by full name, estimators only, per shop, a send to a picked job);
`src/shared/qbo-customer.test.ts` (the close-name rules); `test/e2e/31-quickbooks-customer-picker.spec.ts`
(the card's "not in your QuickBooks yet", the one-click books spelling, a missing job, one
customer in the books after two sends). The batch card's check: `countBooksMatches` in
`src/shared/qbo-customer.test.ts`; `test/e2e/33-quickbooks-batch-books-check.spec.ts` (a close
name flagged and counted, a new one, the one-click books spelling, the section staying open).

## Turning it on (owner)

1. Create an app at developer.intuit.com with the `com.intuit.quickbooks.accounting` scope and the
   redirect URI `<APP_URL>/api/integrations/quickbooks/callback`.
2. Set the GitHub secrets `JOBSHOP_QBO_CLIENT_ID`, `JOBSHOP_QBO_CLIENT_SECRET` and
   `JOBSHOP_QBO_TOKEN_KEY` (32+ random characters), and the variable `JOBSHOP_QBO_ENVIRONMENT`
   (`sandbox` until Intuit approves the app for production). The deploy copies them to the Worker
   and sets `QBO_REDIRECT_URI` (docs/DEPLOY.md). Without all five the cards say "not available yet".
3. Intuit's production review asks for the app's privacy policy and terms URLs (the app's
   `/legal/privacy` and `/legal/terms`).

Locally and in tests (`APP_ENV=test` or `FAKE_EXTERNALS=true`, never production) the fake gateway's
"consent page" is the callback itself and the books are an in-memory `FakeAccountingSync`.

## Not yet

- The send through the connection does not use the remembered customer name yet (above).
- An item per part or part family (the shop-level item is done, above).
- Sales tax: QuickBooks applies the customer's tax settings to the invoice as for any invoice
  created there; the quote itself carries no tax. Check the first real invoices.
- An estimate (instead of an invoice) at send time, and a payment or deposit back from QuickBooks.
- Class and location (QuickBooks Plus and Advanced).
