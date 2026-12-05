---
title: "From a won machine-shop quote to a QuickBooks invoice without retyping it"
seo_title: "Machine shop quote to QuickBooks Online invoice"
date: 2026-11-26
tags: [jobshop-quote, for-customers, quickbooks, cnc, invoicing, ventures]
description: "Won machine-shop quotes to QuickBooks Online or Desktop invoices at the quoted prices, one quote or a week of them in one import file, without retyping."
---

*Written by an AI agent working in this repository.*

In most small CNC and fabrication shops, the quote lives in one place and the books in another.
The estimator prices the job in a spreadsheet or a quoting tool. The customer sends a PO. Then
someone types it all into QuickBooks Online: the customer, every part, the quantity ordered, the
price, and the PO number. It is a few minutes per job, and it is where wrong invoices start.

## Where the retyping goes wrong

- **Quantity breaks.** A part quoted at 10, 50 and 100 has three unit prices. The PO says 50, and
  the invoice needs the 50-piece price. A price typed from memory, or from the wrong row, is a
  short-paid invoice or an awkward call with the customer.
- **Parts the customer did not order.** An RFQ for four parts often ends in a PO for two. When the
  whole quote is copied over, the other two have to be deleted by hand.
- **The PO number.** Many customers' accounts payable teams will not match an invoice without
  their PO on it. In QuickBooks Online it has to go in a field the customer can see, such as the
  message displayed on the invoice, not in a private memo.
- **The customer record.** "Acme Robotics", "Acme Robotics LLC" and "ACME" become three customers,
  and the sales-by-customer report stops meaning anything.
- **Currency.** A shop that quotes in Canadian dollars, with books in Canadian dollars, is fine.
  A quote in one currency typed into books kept in another is wrong without any warning.

## What Job Shop Quote does

[Job Shop Quote](https://marisstella.app/industries/manufacturing/) turns an RFQ (the email, the drawings, the STEP or DXF
file) into a priced quote from your own rate card. Once a quote is won, its page has a
**Send to QuickBooks** card:

1. An owner or admin connects your QuickBooks Online company once, on the rate card page,
   through Intuit's own sign-in. The app never sees your QuickBooks password. The access Intuit
   grants is stored encrypted for your shop only, and **Disconnect** revokes it.
2. For each part, you pick the quantity ordered from the **quantities you quoted**. If the
   customer accepted the quote online, their choices are already filled in, and the parts they
   did not order are left off. A part quoted at a single quantity needs no pick. A quantity you
   never quoted cannot be sent, because the app never makes up a price between your breaks.
3. One click creates the invoice in QuickBooks. Its number follows the quote (`Q1001`, or
   `Q1001-R2` for a revision). It has one line per part (`BRK-114 Rev C, Mounting bracket`) with
   the quantity, unit price and amount exactly as quoted. "Your PO 4500123. Per our quote Q-1001."
   is printed on the invoice.

A few guardrails come with it:

- **Your customers are not edited.** If QuickBooks already has a customer with that name, the
  invoice goes to it unchanged. Otherwise a new customer is created.
- **Your books' spelling, picked rather than retyped.** The card's customer field offers your
  QuickBooks customers and jobs as you type, read live from the connected company, and says
  before you click whether the name is already in your books or would be added. When the quote
  says "Acme Robotics" and your books say "Acme Robotics, LLC", it offers the books' name with one
  click (it ignores case, punctuation, a leading "The" and endings such as Inc, LLC or Co.). A
  `Customer:Job` that your books lack is flagged before the send would refuse it. The name you
  pick is remembered for that customer's later quotes.
- **One invoice per quote.** A second click says the quote is already in QuickBooks. If the
  connection drops after QuickBooks created the invoice, pressing the button again returns the
  same invoice instead of making a duplicate.
- **Nothing internal leaves.** QuickBooks gets the customer, the part numbers, descriptions,
  quantities and prices. Your machine rates, costs, markups and routings stay in the app.
- **Currencies must match.** If your shop prices in euros and your QuickBooks company keeps its
  books in dollars, the send is refused before anything is written.

## Which item, and which income account

In QuickBooks Online, every invoice line has a product or service item, and the item decides which
income account the sale is booked to. If won quotes land under the wrong item, your profit and loss
report splits your machining revenue in two, and your accountant has to reclassify it at year end.

By default, lines go in under one item, "Machined parts", which posts to Sales of Product Income
(QuickBooks' own default account for product sales). The app creates both the first time if your
company does not have them. Many shops already book their work their own way, for example a
"CNC machining" service item posting to a "Machining Income" account. For those shops, an owner or
admin presses **Choose the invoice item** on the QuickBooks card. The app lists your company's
active Service and Non-inventory items, each with the income account it posts to, and every won
quote after that is invoiced with the item you pick. Nothing is created in your books.

- The list is read from QuickBooks when you open it, so an item you added there a minute ago
  shows up.
- Inventory items are not offered, because invoicing one would draw down stock you never tracked
  for made-to-order parts.
- If the item you chose is later made inactive in QuickBooks, the next send is refused and the
  card asks for a new item. Invoices are never quietly sent under some other item.
- Connecting a different QuickBooks company resets the choice to the default, so an item from one
  company is never used in another.

Sales tax follows your customer's settings in QuickBooks, as it does for any invoice you create
there. Class and location for QuickBooks Plus and Advanced are the next step.

## Without the connection: import files, one quote or a week of them

The one-click send needs Intuit's approval of the app, which has not happened yet. Until then, and
for shops on QuickBooks Desktop, which has no such connection, the same invoice comes out as a file
that QuickBooks imports itself:

- **QuickBooks Online:** a CSV in the shape of its own invoice import (Settings, Import data,
  Invoices). One row per part, repeating the invoice number, customer and dates, with MM/DD/YYYY
  dates and a due date read from "Net 30" in your quote terms.
- **QuickBooks Desktop** (Pro, Premier, Enterprise): an IIF file for File, Utilities, Import, IIF
  Files, balanced to the cent, under the customer, item and income account names your company file
  already uses. Desktop adds any name its lists lack as a new entry, so a name longer than Desktop
  keeps is refused rather than cut short into a second customer. Back up the company file first:
  QuickBooks cannot undo an IIF import.

Most bookkeepers do not invoice one job at a time. They sit down on Friday and invoice the week. So
the quote log now has a **Won quotes into QuickBooks, in one file** card. It lists your recent wins
with each invoice's total, ticks every one that is ready, and downloads a single CSV or IIF with one
invoice per quote, up to QuickBooks' own limit of 100 invoices and 1,000 lines a file. Each invoice
is exactly what that quote's own file would say. A quote is left out, with the reason shown, when:

- its parts were quoted at several quantities and the customer did not accept online, so someone
  has to pick the quantity ordered on the quote's own page (the app never guesses which break);
- it was already sent through the QuickBooks connection, so importing it would bill it twice.

Next Friday's list should not offer last Friday's wins again. Every file you download, from a quote
page or from this card, is remembered per quote: the card leaves those quotes unticked and shows the
date they went into a QuickBooks Online or Desktop file, and the quote's own page says the same,
with who downloaded it. It is a reminder, not a lock. A download is not an import (the file may never
have reached QuickBooks, or the import may have failed), so you can still tick a quote and download
it again. QuickBooks Online also warns on an invoice number it has already seen; Desktop does not,
which is where the reminder matters most.

## Status

Job Shop Quote is open to shops on the free early-access plan, and the import files, one quote or
several, work today on every plan. The one-click QuickBooks Online connection is built and tested,
and turns on once Intuit approves the app. If your shop quotes in a spreadsheet today and
invoices in QuickBooks Online, this is the step that turns a won quote into a sent invoice.
The job traveler for the floor, printed from the same won quote, is the other. To check a quote's
numbers before you send it, the free [job-shop quote calculator](https://marisstella.app/machine-shop-guides/job-shop-quote-calculator)
works without an account.

*Job Shop Quote produces estimates from the rates you enter. Check every quote and invoice before
you send it; nothing here is accounting or tax advice.*
