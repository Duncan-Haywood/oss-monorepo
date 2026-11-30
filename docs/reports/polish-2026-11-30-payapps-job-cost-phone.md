---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps' job cost page reads on a phone

Track: polish/0. Item 3 of `docs/reports/polish-2026-11-30-payapps-job-phone-cards.md` (bet #1,
`ventures/payapps`; job costing is a Crew-plan feature, so this is a paid surface). Slug
`payapps-job-cost-phone`.

## What looked weak

A project manager checking a line from the truck got four tables that scrolled sideways inside
their cards at 390 x 844 (touch). Measured by the new spec on main's code, with two lines budgeted,
one line split by cost type, one purchase order and one cost:

| card | content in box (before) | after |
|---|---|---|
| Budget and cost by line | 809 px in 324 px: item and description scrolled off as soon as you looked at the money | fits |
| Budget by cost type | 543 px in 324 px | fits |
| Purchase orders and subcontracts | 666 px in 324 px | fits |
| Costs | 431 px in 324 px | fits |

![Lines before](img/polish-2026-11-30-payapps-job-cost-phone-lines-before.png)
![Lines after](img/polish-2026-11-30-payapps-job-cost-phone-lines-after.png)
![A line opened with More](img/polish-2026-11-30-payapps-job-cost-phone-lines-more.png)
![Cost types before](img/polish-2026-11-30-payapps-job-cost-phone-cost-types-before.png)
![Cost types after](img/polish-2026-11-30-payapps-job-cost-phone-cost-types-after.png)
![POs before](img/polish-2026-11-30-payapps-job-cost-phone-commitments-before.png)
![POs after](img/polish-2026-11-30-payapps-job-cost-phone-commitments-after.png)

## What changed

- `components/phone-row.tsx` (new): `PhoneLabel` and three class strings (`PHONE_ROW`,
  `PHONE_CELL`, `PHONE_MONEY`) for the wrapped-row pattern the job page's change orders and RFIs
  already use. Below `sm` the header row is hidden, so a money cell carries its column name as a
  small label above the value.
- `pages/job-cost.tsx`, budget and cost by line: each line reads item and description, then
  Budget, Cost to date and Remaining three across. "More" (per line, `aria-expanded`) opens
  scheduled value, cost %, billed %, cost to complete and the estimate with its notes. In edit mode
  every line is open, so the cost-to-complete box is reachable, and the inputs go full width. The
  budget input is still one element (moved, not rendered twice).
- Same page, purchase orders: label and category, then date and line, then Committed, Invoiced and
  Open, then the actions. Costs: date, category and amount, then line, then vendor/description and
  Delete.
- `components/cost-type-budgets.tsx`: line heading, then per type the type name and Cost %, then
  Budget, Cost to date and Remaining. Empty item/description cells of later type rows drop out on a
  phone.
- Section ids `#lines`, `#cost-types`, `#commitments`, `#costs` (the page had no ids before), so the
  spec can find each card.
- Desktop is unchanged (1280 px still checked by eye: same columns, same order).
- `test/e2e/09-job-cost-phone.spec.ts` (new): puts the company on Crew in the offline server's local
  D1 (the step `test/stills` already uses), enters budgets, a cost to complete, a split, a PO and a
  cost, asserts no box in the four cards scrolls sideways, and that "More"/"Less" open and close a
  line. It fails on main's code with the numbers above. `E2E_SHOTS=<dir>` writes the stills.

## Measured

`pnpm typecheck` clean; biome clean; apps/payapps unit suite 200 files, 2052 passed (4 skipped);
full e2e suite 9 passed, including the new spec and `03-phone-width`.

## Still weakest, next

1. Carried: a pending change order's actions (PDF, PDF + backup, Files, History, Email, Approve,
   Date sent, Time, Reject, Delete) wrap to two or three lines on a phone. A "More" menu for the
   five pending-only actions could keep one line. (Item 1 of the previous note, taken there by
   `polish-2026-11-30-payapps-qbo-sent-clock.md`; check it landed before taking it.)
2. New: the job cost page's add-a-PO and add-a-cost forms are seven and eight stacked boxes on a
   phone, above the list a PM came to read. Folding each behind an "Add a PO" / "Add a cost" button
   on a phone would put the numbers first.
3. New: the WIP schedule (`/orgs/$orgId/wip`, all jobs) is the same kind of wide report table;
   measure it with the same spec pattern and give it the same wrapped-row treatment.
4. Carried: other PayApps pages still print timestamps with a bare `toLocaleDateString()` (team
   page member dates, billing grace and cancel dates, sworn statement "updated"). `localDay` is
   there to use; billing is the paid surface, so start there.
5. Carried: a sent waiver's date can only be corrected by "Mark draft" then marking it sent again.
   Low priority.
