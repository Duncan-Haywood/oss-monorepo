# Prompt payment: Minnesota, Ohio, New York and Kansas, read 2026-11-28

Read whole from each state's own code site from a cloud session on 2026-11-28 (curl, HTTP 200),
for the late-interest presets in `ventures/payapps/apps/payapps/src/shared/late-interest.ts` and
the rows of `prompt-payment-laws.html` / `calc.mjs` `PROMPT_PAY`. Excerpts are verbatim from the
page text (tags stripped, whitespace collapsed).

## Minnesota: Minn. Stat. § 337.10, subd. 3

https://www.revisor.mn.gov/statutes/cite/337.10 (2026 Statutes; subd. 3 last amended 2016 c 133 s 1)

> A building and construction contract shall be deemed to require the prime contractor and all subcontractors to promptly pay any subcontractor or material supplier contract within ten days of receipt by the party responsible for payment of payment for undisputed services provided by the party requesting payment, including payments under subdivision 4. The contract shall be deemed to require the party responsible for payment to pay interest of 1-1/2 percent per month to the party requesting payment on any undisputed amount not paid on time. The minimum monthly interest penalty payment for an unpaid balance of $100 or more is $10. A party requesting payment who prevails in a civil action to collect interest penalties from a party responsible for payment must be awarded its costs and disbursements, including attorney fees incurred in bringing the action. If an undisputed payment is not received within ten days, the prime contractor or subcontractor of any tier that has not received the undisputed payment may suspend work under the building and construction contract until the undisputed payment is received.

Modelled: 10 days, 1.5% a month by the day. Not modelled: the $10 monthly minimum (the figure
PayApps and the calculator show can only be lower than the statute's, never higher).

## Ohio: Ohio Rev. Code § 4113.61

https://codes.ohio.gov/ohio-revised-code/section-4113.61 (effective September 29, 2011)

> (A)(1) If a subcontractor or material supplier submits an application or request for payment or an invoice for materials to a contractor in sufficient time to allow the contractor to include the application, request, or invoice in the contractor's own pay request submitted to an owner, the contractor, within ten calendar days after receipt of payment from the owner for improvements to property, sh ...

> If the contractor fails to comply with division (A)(1) of this section, the contractor shall pay the subcontractor or material supplier, in addition to the payment due, interest in the amount of eighteen per cent per annum of the payment due, beginning on the eleventh day following the receipt of payment from the owner and ending on the date of full payment of the payment due plus interest to the subcontractor or material supplier.

> If the contractor fails to pay a subcontractor or material supplier within the appropriate time period, the contractor shall pay the subcontractor or material supplier, in addition to the retainage due, interest in the amount of eighteen per cent per annum of the retainage due, beginning on the eleventh day following the receipt of the retainage from the owner and ending on the date of full payment of the retainage due plus interest to the subcontractor or material supplier.

> (B)(1) If a contractor, subcontractor, material supplier, lower tier subcontractor, or lower tier material supplier has not made payment in compliance with division (A)(1), (2), (3), (4), or (5) of this section within thirty days after payment is due, a subcontractor, material supplier, lower tier subcontractor, lower tier material supplier, or laborer may file a civil action to recover the amount due plus the interest provided in those divisions.

> (D)(1) No provision of this section regarding entitlement to interest, attorney fees, or court costs may be waived by agreement and any such term in any contract or agreement is void and unenforceable as against public policy.

> (6) "Owner" includes the state, and a county, township, municipal corporation, school district, or other political subdivision of the state, and any public agency, authority, board, commission, instrumentality, or special district of or in the state or a county, township, municipal corporation, school district, or other political subdivision of the state, and any officer or agent thereof and relates to all the interests either legal or equitable, which a person may have in the real estate upon which improvements are made, including interests held by any person under contracts of purchase, whether in writing or otherwise.

Modelled: 10 days, 18% a year from the 11th day, by the day.

## New York: N.Y. Gen. Bus. Law §§ 756, 756-a, 756-b

https://www.nysenate.gov/legislation/laws/GBS/756-B

> (b) Notwithstanding any contrary agreement, if any interim or final payment to a subcontractor is delayed beyond the due date established in paragraph (b) of subdivision three of section seven hundred fifty-six-a of this article the contractor or subcontractor shall pay its subcontractor interest, beginning on the next day, at the rate of one percent a month or fraction of a month on the unpaid balance, or at a higher rate consistent with the construction contract.

https://www.nysenate.gov/legislation/laws/GBS/756-A

> (ii) When a subcontractor has performed in accordance with the provisions of its construction contract, the contractor shall pay to the subcontractor, and each subcontractor shall in turn pay to its subcontractors, the full or proportionate amount of funds received from the owner for each subcontractor's work and materials based on work or services provided under the construction contract, seven days after receipt of good funds for each interim or final payment, provided all contractually required documentation and waivers are received.

> (ii) Upon delivery of an invoice and all contractually required documentation, a contractor or subcontractor shall approve or disapprove all or a portion of such invoice within twelve business days.

https://www.nysenate.gov/legislation/laws/GBS/756

> "Construction contract" means a written or oral agreement for the construction, reconstruction, alteration, maintenance, moving or demolition of any building, structure or improvement, or relating to the excavation of or other development or improvement to land, and where the aggregate cost of the construction project including all labor, services, materials and equipment to be furnished, equals or exceeds one hundred fifty thousand dollars.

> ... lic corporation or official thereof, or a municipal corporation or official thereof for construction, reconstruction, alteration, repair, maintenance, moving or demolition of any public works project nor any contract with a contractor or subcontractor which is part of such project; or any such contract the purpose of which is the construction, reconstruction, alteration, repair, maintenance, moving or demolition of an individual one, two or three family residential dwelling or a residential tract development of one hundred or less one or two family dwellings, or any residential construction project where the aggregate size of such project is four thousand five hundred square feet or less, or any residential project of fewer than seventy-five units which receives financial assistance from the federal government, the state or a municipal entity designed for households earning an average of one hundred twenty-five percent of the housing and urban development agency area median income.

Modelled: 7 days, 1% a month, each month or part counted whole ("fraction").

## Kansas: K.S.A. 16-1803

https://ksrevisor.gov/statutes/chapters/ch16/016_018_0003.html

> (f) A contractor shall pay its subcontractors any amounts due within seven business days of receipt of payment from the owner, including payment of retainage, if retainage is released by the owner, if the subcontractor has provided a timely, properly completed and undisputed request for payment to the contractor.

> (g) If the contractor fails to pay a subcontractor within seven business days, the contractor shall pay interest to the subcontractor beginning on the eighth business day after receipt of payment by the contractor, computed at the rate of 18% per annum on the undisputed amount.

> (h) The provisions of subsections (f) and (g) shall apply to all payments from subcontractors to their subcontractors.

Modelled in PayApps: 18% a year by the day; the 7 is business days, which the job's pay terms
(calendar days) do not count, so the preset's note says to set the terms to match. Not a
calculator preset in `calc.mjs`, which counts calendar days; the page's table row says so.

## Read and left out

- Maine, 10 M.R.S. § 1114: interest "at an interest rate equal to that specified in Title 14,
  section 1602-C" (a rate that changes; not a fixed figure to preset).
- Vermont, 9 V.S.A. § 4003(d): interest "at an interest rate equal to that established by 12 V.S.A. § 2903(b)" (likewise); § 4007(b)
  is a 1% a month penalty a court or arbitrator awards, not interest that accrues by itself.
- Delaware, 6 Del. C. ch. 35: "computed at the legal rate in effect at the time" (a changing rate).
- Missouri, § 431.180: the court "may" award "up to one and one-half percent per month" (a ceiling
  at the court's discretion, not a rate owed).
- Nevada, NRS 624.630: not read to the end in the text fetched; left for a later run.
