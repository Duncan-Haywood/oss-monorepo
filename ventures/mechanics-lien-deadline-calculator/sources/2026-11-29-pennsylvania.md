# Lien filing deadline, Pennsylvania, read 2026-11-29

The Mechanics' Lien Law of 1963 (Act 497 of 1963, P.L. 1175, 49 P.S. § 1101 and following) is an
unconsolidated statute. Its text was fetched on 2026-11-29 from the Pennsylvania General
Assembly's own site, which serves the act as amended:

https://www.palegis.us/statutes/unconsolidated/law-information/view-statute?txtType=HTM&SessYr=1963&ActNum=0497.&SessInd=0

The excerpts below are the sentences the rule in `../calc.mjs` and in PayApps
(`ventures/payapps/apps/payapps/src/shared/lien-deadline.ts`) rests on, quoted from that text.
Section numbers are the act's own (§ 502 is 49 P.S. § 1502). Statutes change: re-read before
relying on a date.

## § 502(a), the filing clock (amended June 29, 2006, P.L. 210, No. 52)

> Section 502. Filing and Notice of Filing of Claim.-- (a) Perfection of Lien. To perfect a lien,
> every claimant must: (1) file a claim with the prothonotary as provided by this act within six
> (6) months after the completion of his work; and (2) serve written notice of such filing upon the
> owner within one (1) month after filing, giving the court, term and number and date of filing of
> the claim. An affidavit of service of notice, or the acceptance of service, shall be filed within
> twenty (20) days after service setting forth the date and manner of service. Failure to serve such
> notice or to file the affidavit or acceptance of service within the times specified shall be
> sufficient ground for striking off the claim.

"Every claimant": the same six months for a contractor and a subcontractor, commercial or
residential. Both tools count six calendar months from the claimant's last day of work, which is
the completion of its work.

## § 501(b.1), the subcontractor's formal notice (amended 2006)

> (b.1) Time Period of Formal Notice. No claim by a subcontractor, whether for erection or
> construction or for alterations or repairs, shall be valid unless, at least thirty (30) days
> before the same is filed, he shall have given to the owner a formal written notice of his
> intention to file a claim, except that such notice shall not be required where the claim is filed
> pursuant to a rule to do so as provided by section 506.

§ 501(c) lists the notice's contents (claimant, who it contracted with, amount, the work, the date
of completion, the property) and § 501(d) its service: "by first class, registered or certified mail
on the owner or his agent or by an adult in the same manner as a writ of summons in assumpsit, or if
service cannot be so made then by posting upon a conspicuous public part of the improvement."

Both tools date the notice 30 days before the lien deadline's safe date, the latest day it can be
given and still leave the claim timely.

## § 501.3(b), the Notice of Furnishing on a searchable project (added 2014, Act 142)

> (b) Notice of Furnishing. A subcontractor that performs work or services or provides material in
> furtherance of a searchable project shall comply with the following if a Notice of Commencement
> has been filed and posted in accordance with subsection (a): (1) File a Notice of Furnishing with
> the directory within forty-five (45) days after first performing work or services at the job site
> or first providing materials to the job site in connection with the searchable project.

Shown as a note only: it applies only where the owner filed a Notice of Commencement in the State
Construction Notices Directory, which neither tool can know.

## § 301, the $500 floor and the residential exception (amended July 9, 2014, P.L. 1019, No. 117)

> (a) General Rule. ... provided that the amount of the claim, other than amounts determined by
> apportionment under section 306(b) of this act, shall exceed five hundred dollars ($500).
> (b) Subcontractor. A subcontractor does not have the right to a lien with respect to an
> improvement to a residential property if: (1) the owner or tenant paid the full contract price to
> the contractor; (2) the property is or is intended to be used as the residence of the owner or
> subsequent to occupation by the owner, a tenant of the owner; and (3) the residential property is
> a single townhouse or a building that consists of one or two dwelling units ...

A note in both tools; it does not move the date.

## Read and not modeled

> Section 506. Rule to File Claim.-- (a) Entry of Rule; Effect. At any time after the completion of
> the work by a subcontractor, any owner or contractor may file a rule or rules, as of course, in the
> court in which said claim may be filed requiring the party named therein to file his claim within
> thirty (30) days after notice of said rule or be forever barred from so doing.

A rule can shorten the clock, and neither tool knows of one; the customer post names it.

## Not read

- Who counts as a subcontractor (§ 201): a sub-subcontractor's rights were not read here; both tools
  model first- and second-tier claimants only and say so.

## States tried the same day and left out

Wisconsin (docs.legis.wisconsin.gov), West Virginia (code.wvlegislature.gov, wvlegislature.gov),
Connecticut (cga.ct.gov), Illinois (ilga.gov), Massachusetts (malegislature.gov) and New Hampshire
(gc.nh.gov) did not answer through the session's network (connection reset, HTTP 503 or an empty
reply); Oklahoma (oscn.net) serves a bot check, which was not worked around. Nothing about them is
modeled from memory.
