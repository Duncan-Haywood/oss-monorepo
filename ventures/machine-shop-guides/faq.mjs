// The "Common questions" section on every machine-shop-guides page, and the FAQPage JSON-LD
// that matches it. One source, so the visible questions and the structured data cannot drift.
//
// Every answer restates what the page it sits on already says (the rule, the clause, the method);
// none adds a fact the page does not carry or source. Keep it that way: an answer engine quotes
// these lines on their own.
//
// index.html gets the visible section only: the site build derives its FAQPage from question-shaped
// headings on entry pages (faqEntries() in platform/pages/build.mjs), so a hand-written block there
// would ship the questions twice.
//
// Edit a question: change it here, then run `node faq.mjs` to rewrite the pages and
// `node platform/pages/llms-answers.mjs ventures/machine-shop-guides` (from the repo root) to rewrite llms.txt Answers.
// page.test.mjs fails if a page has no entry here or its block is out of date.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMoved } from "./moved.mjs";

export const FAQ = {
  "index.html": [
    ["What is an SPRS score and how is it calculated?",
      "It is the NIST SP 800-171 DoD Assessment score a contractor posts in the Supplier Performance Risk System. You start at 110 and subtract 5, 3 or 1 point for each of the 110 requirements not met. The SPRS score calculator here does that arithmetic, with the partial credit for MFA and FIPS cryptography."],
    ["Do I need CMMC Level 1 or Level 2?",
      "It depends on what the contract sends you. Federal Contract Information (FCI) only, under FAR 52.204-21, means Level 1: 15 requirements and a yearly self-assessment. Controlled Unclassified Information (CUI), such as a drawing marked CUI, puts the systems that touch it in Level 2 scope: the 110 requirements of NIST SP 800-171."],
    ["How do I price a machined part?",
      "From your own records: a shop rate built from your books, material per part from the stock price and yield, setup and programming spread over the lot, cycle time at the machine rate, secondary and outside operations, then markup. Re-run it at each quantity for the price breaks. The job-shop quote calculator does the arithmetic and ships no rates of its own."],
    ["Is anything I type uploaded?",
      "No. Every tool on these pages runs in your browser; drawings, models, RFQs and answers are not uploaded. Some pages can keep a draft in your browser if you turn that on."],
  ],
  "cmmc-level-1-self-assessment.html": [
    ["What are the CMMC Level 1 requirements?",
      "The 15 safeguarding requirements of FAR 52.204-21(b)(1)(i) to (xv). 32 CFR 170.14(c)(2) makes them the CMMC Level 1 requirements, and each is judged against its NIST SP 800-171A assessment objectives, 59 in all, reading FCI wherever an objective says CUI."],
    ["Does CMMC Level 1 have a score or a POA&M?",
      "No. Each requirement is met or not met in its entirety, there is no point score, and 32 CFR 170.21 allows no plan of action and milestones at Level 1. Every one of the 15 has to be met before you claim the level."],
    ["How often is the Level 1 self-assessment done?",
      "Every year. The result goes into SPRS with the level, date, scope and CAGE codes, and an Affirming Official affirms compliance at the end of each self-assessment and every year after (32 CFR 170.22)."],
  ],
  "cmmc-subcontractor-flow-down.html": [
    ["What CMMC level does my subcontractor need?",
      "It depends on what the subcontract sends them. Under 32 CFR 170.23, a supplier that will only process, store or transmit FCI needs Level 1 (Self). One that handles CUI needs Level 2 (Self) at least, and Level 2 (C3PAO) when the prime contract requires Level 2 (C3PAO) or Level 3 (DIBCAC)."],
    ["Do I have to flow CMMC down to my plater or heat treater?",
      "Yes, when the subcontract will involve FCI or CUI. DFARS 252.204-7021(f)(1) has you insert the substance of the clause, except paragraph (e)(1), in subcontracts that will contain a requirement to process, store or transmit FCI or CUI, commercial ones included; commercially available off-the-shelf items are excluded."],
    ["What do I check before I award a subcontract?",
      "That the supplier has a current CMMC status at the level the information calls for (252.204-7021(f)(2)) and has completed its affirmation before award (paragraph (d)(4)). Current means a Final Level 1 status within 1 year, a Final Level 2 status within 3 years, or a Conditional status within 180 days, each with an affirmation no older than 1 year."],
  ],
  "cmmc-scoping-worksheet.html": [
    ["What are the CMMC asset categories?",
      "For Level 2, 32 CFR 170.19 sorts every asset into five: CUI Assets, Security Protection Assets, Contractor Risk Managed Assets, Specialized Assets and Out-of-Scope Assets. Each has its own documentation and assessment requirements."],
    ["Are CNC controllers in CMMC scope?",
      "Usually as Specialized Assets: equipment that can process CUI but cannot be fully secured, such as operational technology and test equipment. They are documented and managed under your risk-based policies, but not assessed against the other requirements. At Level 1, Specialized Assets are not part of the assessment scope."],
    ["Why scope before writing the SSP?",
      "Every asset you put in scope as a CUI Asset has to meet all 110 requirements and becomes a line in the SSP and the SPRS score. A small enclave, such as one mailbox, one share, two workstations and the shop-floor machines as Specialized Assets, is often far less work than securing the whole office."],
  ],
  "sprs-score-calculator.html": [
    ["How is the SPRS score calculated?",
      "The NIST SP 800-171 DoD Assessment Methodology starts at 110 and subtracts 5, 3 or 1 point for each requirement not implemented, using the weights in its Annex A. The lowest possible score is minus 203."],
    ["What is the minimum SPRS score for CMMC Conditional Level 2?",
      "88, which is 80% of 110, under 32 CFR 170.21, and every open item must be one the rule allows on a POA&M: in general 1-point requirements only, plus 3.13.11 at its 3-point partial value. Six requirements can never be left open: 3.1.20, 3.1.22, 3.12.4, 3.10.3, 3.10.4 and 3.10.5."],
    ["Which requirements get partial credit?",
      "Two. 3.5.3 multifactor authentication costs 3 points instead of 5 when MFA covers only remote and privileged users, and 3.13.11 costs 3 instead of 5 when CUI is encrypted but the module is not FIPS-validated. 3.12.4, the system security plan, has no points, but without it no score can be completed."],
  ],
  "nist-800-171-policy-templates.html": [
    ["What policies does NIST 800-171 require?",
      "NIST SP 800-171 Rev. 2 has 14 requirement families, from Access Control to System and Information Integrity. Small shops usually keep one written policy per family; neither NIST nor the CMMC rule sets the number of documents, only that each requirement is covered by something written, approved and followed."],
    ["What goes in a NIST 800-171 policy?",
      "This template writes purpose, scope, roles, the family's requirements in NIST's own words, a procedure for each requirement (copied from your SSP's implementation statements where you have them), exceptions, enforcement and review. Everything but the requirement text is boilerplate to edit."],
    ["How often should security policies be reviewed?",
      "NIST SP 800-171 Rev. 2 sets no interval for policies. The template uses the interval you pick (6, 12, 24 or 36 months) and also asks for a review after a significant change to the system, its scope or its service providers, or after an incident."],
    ["Are these policies ready to use as they are?",
      "No. They are drafts: the procedures need your own steps, the boilerplate needs to match how your organization works, and a policy counts only once it is approved and followed. Nothing on this page is an assessment."],
  ],
  "nist-800-171-ssp-template.html": [
    ["What does a NIST 800-171 SSP need to include?",
      "Requirement 3.12.4 asks for the system boundaries, the environments of operation, how each security requirement is implemented, and the relationships with or connections to other systems. NIST prescribes no format; this template lays it out as contacts, the system, a summary, one entry per requirement and the POA&M."],
    ["Can I get an SPRS score without an SSP?",
      "No. The DoD Assessment Methodology says an assessment cannot be completed without a system security plan, which is why 3.12.4 has no point value but blocks the score."],
    ["What date do I post in SPRS for reaching 110?",
      "A Basic assessment asks for the date you expect to reach 110. The template takes it from the latest milestone date on your POA&M gaps, and only when every gap has one."],
  ],
  "ssp-and-poam.html": [
    ["What is the difference between an SSP and a POA&M?",
      "The system security plan says what your system is and how each NIST SP 800-171 requirement is met (requirement 3.12.4). The plan of action and milestones says how and when you will close what is not met (requirement 3.12.2)."],
    ["What can be left on a POA&M for CMMC Level 2?",
      "Under 32 CFR 170.21: a score of at least 88 of 110, generally only 1-point requirements open (plus 3.13.11 at its 3-point partial value), never 3.1.20, 3.1.22, 3.12.4, 3.10.3, 3.10.4 or 3.10.5, and everything closed by a closeout assessment within 180 days. Level 1 allows no POA&M at all."],
    ["What goes in a POA&M row?",
      "The requirement, the weakness as you found it, the planned action, who is responsible, the resources needed, milestone dates and the current status. NIST does not prescribe a format."],
  ],
  "cmmc-affirmation-dates.html": [
    ["How often does a CMMC affirmation have to be made?",
      "After every assessment, including a POA&M closeout, and annually thereafter (32 CFR 170.22(a)). The Affirming Official enters each one in SPRS. This page counts the year from the latest affirmation you enter."],
    ["How long do I have to close out a Conditional CMMC Level 2 status?",
      "180 days from the Conditional CMMC Status Date. For Level 2 (Self) the closeout self-assessment is posted to SPRS within that time; for Level 2 (C3PAO) a C3PAO performs the closeout assessment. If the 180 days pass without a closeout, the Conditional status expires."],
    ["When is the next CMMC assessment due?",
      "A year after the CMMC Status Date for Level 1 (Self), and three years after it for Level 2, by yourself or by a C3PAO. A POA&M closeout does not restart the three years: they count from the original status date."],
  ],
  "cmmc-cost.html": [
    ["How much does CMMC certification cost a small business?",
      "DoD's own estimate in the CMMC final rule (89 FR 83092) is $104,670 over three years for a small business at Level 2 (C3PAO): $101,752 for the assessment and its affirmation, of which $31,234 is the C3PAO, plus two annual affirmations of $1,459. Level 2 (Self) is $37,196 over three years and Level 1 (Self) $5,977 a year. This page recomputes those lines with your own rates."],
    ["Does DoD's CMMC cost estimate include implementing the controls?",
      "No. The rule says its estimates do not include the cost to implement the Level 1 or Level 2 security requirements, maintain them, or remediate a plan of action, because FAR 52.204-21 and DFARS 252.204-7012 already required them. If your shop is not yet compliant, that cost is on top; enter your own figure for it here."],
    ["What hourly rates did DoD assume for CMMC?",
      "$190.52 an hour for a director, $86.24 for a small business's staff IT specialist, and $260.28 for an outside service provider (ESP) or C3PAO assessor, which the rule says includes overhead, G&A and profit. For small businesses DoD assumed most of the work goes to an ESP."],
  ],
  "dfars-7012-incident-reporting.html": [
    ["How long do I have to report a cyber incident under DFARS 252.204-7012?",
      "72 hours from discovery. The clause defines \"rapidly report\" as within 72 hours of discovery of any cyber incident, and the report is filed at dibnet.dod.mil. The clock starts at discovery, not when your review ends."],
    ["How long must I keep images after an incident?",
      "At least 90 days from submitting the cyber incident report, under paragraph (e): images of the affected systems and the relevant monitoring and packet capture data. The 90 days start at the report, not at discovery."],
    ["What do I need before I can file on DIBNet?",
      "A DoD-approved medium assurance certificate, obtained through the External Certification Authority program (paragraph (c)(3)). Get it before an incident, not inside the 72 hours."],
  ],
  "stock-size-from-step-file.html": [
    ["How do I find the stock size from a STEP file?",
      "Drop the .step, .stp or .stl file on this page. It works out the part's bounding box, the round bar it would turn from, and the stock to cut with your allowance per side, facing and cut-off, and rounding. The file is read in your browser and never uploaded."],
    ["How accurate is the bounding box?",
      "For STEP it reads the solid's edges, so faces on planes, cylinders and cones give the exact box; spheres, fillets and free-form surfaces get a containing shape and a warning. Checked against OpenCascade on 68 parts (9 test parts kept in the source repository, 59 more generated by a script there that needs OpenCascade to rerun), it never gave a box smaller than the part, 60 were exact and the rest were at most 2.8 mm too large and flagged."],
    ["Can it estimate cycle time?",
      "As a first number, from your own cutting data: roughing time is the metal to remove divided by your removal rate, finishing time is the surface area divided by your stepover times feed, plus your non-cutting allowance. It knows nothing about holes, threads or setups, so treat it as a starting line."],
  ],
  "job-shop-quote-calculator.html": [
    ["How do job shops calculate a quote?",
      "Material, setup, programming, cycle time, secondary operations and markup, from the shop's own rates. This calculator adds those lines and spreads the once-per-lot costs over the quantity, then shows the price per part at every quantity break."],
    ["Why does a small quantity cost more per part?",
      "Setup, programming and any flat lot charge are paid once per lot. Spread over 5 parts they add far more to each part than spread over 100, so the quantity breaks are arithmetic, not a discount schedule."],
    ["What is the difference between markup and margin?",
      "Markup is on cost: price = cost × (1 + markup). Margin is on price. A 25% markup on cost is a 20% margin on price."],
  ],
  "machining-quote-template.html": [
    ["Is there a free machining quote template for Excel?",
      "Yes: a two-sheet .xlsx with no macros. The quote worksheet prices material with scrap, setup, programming spread over the lots expected, cycle time, up to six other operations and markup at six quantity breaks, from your own rates. The customer quote sheet shows price each and extended price only."],
    ["Why is the price each rounded up to the cent?",
      "So the quote never comes in under the calculated price, and so the extended price is the quoted price each times the quantity and the quote adds up line by line."],
    ["Should the cost lines go on the quote I send?",
      "No. Material, setup, machining and markup are your internal numbers. The template keeps them on the quote worksheet; the customer quote sheet carries part number and revision, quantities, price each, extended price, lead time, validity and terms."],
  ],
  "how-to-price-a-machined-part.html": [
    ["How do I work out a machine shop rate?",
      "From your books: the year's overhead (rent, utilities, insurance, software, equipment payments or depreciation, indirect wages) plus direct labour, divided by the hours you actually bill, not the hours the doors are open. Many shops keep separate rates per machine type."],
    ["How do I calculate material cost per part?",
      "Take the price of the stock form you will buy and divide by the number of parts one unit yields after saw kerf, facing stock, unusable remnant and workholding grip, then add an allowance for setup pieces and rejects."],
    ["How should outside processes go on a quote?",
      "Outside processes such as plating, anodizing or heat treatment usually carry a per-part price and a lot minimum. For short runs the minimum is what you pay, so quote it as a flat charge per lot rather than burying it in the part price."],
  ],
  "machine-shop-quoting-software.html": [
    ["What kinds of machine shop quoting software are there?",
      "Four: a spreadsheet or calculator, the quoting module inside a job-shop ERP, a standalone quoting platform, and the newer AI RFQ readers that draft the parts and operations from the email, drawing and model for an estimator to check. Each needs your own rates before it gives a good number."],
    ["How much does machine shop quoting software cost?",
      "Public listings checked on 24 November 2026 showed QuotedPart at $199 a month per shop (Toolradar), JobBOSS² at about $3,000 a year (SoftwareConnect) and ProShop at $650 to $715 a month (G2). We could confirm no public price for Paperless Parts or the AI quoting entrants. Listings disagree, so get the current price from the vendor."],
    ["Can I upload CUI drawings to a quoting tool?",
      "Only to a service that may hold them. Under DFARS 252.204-7012(b)(2)(ii)(D), a cloud service that stores covered defense information for you must meet security requirements equivalent to the FedRAMP Moderate baseline. Ask the vendor in writing, and keep CUI and export-controlled drawings out of any tool that says no."],
  ],
  "quote-vs-actual.html": [
    ["How do I compare quoted and actual hours?",
      "Export the job cost or estimate-vs-actual report from your ERP, or keep the same columns from travelers and the time clock, and paste it here. The page shows, per machine, the median of actual ÷ quoted, the hours missed and what they cost at your rate."],
    ["What is a quote correction factor?",
      "The median ratio of actual to quoted hours on a machine: 1.20 means the typical job took 20% longer than quoted. The job-shop quote calculator multiplies your setup and cycle-time estimates by it. It is offered with at least 5 jobs and called rough below 15."],
    ["Why use the median instead of the average?",
      "So one scrapped-and-rerun job does not move every future quote. Jobs that took more than twice, or under half, the quoted time are listed separately as worth a look."],
  ],
  "rfq-review.html": [
    ["What should I check in an RFQ before quoting?",
      "Part numbers and drawing revisions, lot sizes and annual usage, material and finish specs, the tightest tolerances, the quote and delivery dates, and the FAR and DFARS clauses that add cost or decide whether you can take the job. Whatever is missing becomes a question for the buyer."],
    ["Which DFARS clauses matter for a machine shop?",
      "252.204-7012 (protecting CUI to NIST SP 800-171), 252.204-7019 and -7020 (a current SPRS score), 252.204-7021 (a CMMC level), 252.225-7009 (specialty metals) and 252.225-7048 (export control), alongside FAR 52.246-11 (a named quality standard) and 52.211-15 (DPAS-rated orders)."],
    ["Do ISO 9001 and AS9100 require contract review?",
      "Both ask for a review of the requirements before you commit to supply, in clause 8.2.3 (review of the requirements for products and services)."],
  ],
  "bar-stock-weight-calculator.html": [
    ["How do I calculate the weight of bar stock?",
      "Multiply the cross-section area by the length and the density. The areas: round, pi/4 x diameter squared; hex, about 0.866 x across-flats squared; square, side squared; flat, width x thickness; tube, the outside area minus the inside. A 1 in round carbon steel bar at 7.85 g/cm3 weighs about 2.67 lb per foot."],
    ["How many parts can I get from a bar?",
      "Set aside the end the chuck or bar feeder can't run, then divide what is left by the part length plus the facing stock plus one cut-off width, and round down. Everything left over, the unusable end included, is the drop."],
    ["How do I work out material cost per part for a machining quote?",
      "Divide what the bar costs by the parts it yields, so the drop is charged to the parts that made it. Add a scrap allowance for setup pieces and rejects on top when you price the part."],
  ],
  "machine-hour-rate.html": [
    ["How do I calculate a CNC machine hour rate?",
      "Add up what the machine costs a year (depreciation or lease, the cost of money tied up in it, floor space, maintenance and its share of shop overhead) and divide by the hours you can bill, then add the per-hour costs: power, tooling and, for an attended hour, the operator. This page does that per machine from your own numbers."],
    ["Why does utilization change the machine rate so much?",
      "Most of an hour's cost is yearly cost spread over billable hours, so the same machine billing fewer hours costs more per hour. The page shows each machine's rate at 10 points more and less utilization, so an optimistic guess is easy to see."],
    ["Should a machine shop have one shop rate or a rate per machine?",
      "A rate per machine prices work more accurately when the machines cost very different amounts to own and run: a single blended rate undercharges hours on the expensive machines and overcharges hours on the cheap ones. The page gives both the per-machine rates and the blended one."],
  ],
  "certificate-of-conformance-template.html": [
    ["What is a certificate of conformance for machined parts?",
      "A signed statement from the shop, shipped with the parts, that they were made and inspected to the purchase order and the drawing at the revision shown. It lists the PO, part number and revision, quantity, material and heat or lot, and the outside processes, over a signature from someone in the shop."],
    ["What is the difference between a certificate of conformance and a material cert?",
      "The material cert, or mill test report, comes from the mill and says what the metal is: its heat, chemistry and properties. The certificate of conformance comes from the shop and says the finished parts meet the order. Aerospace and defense POs usually ask for both, plus the outside processors' certs."],
    ["Who should sign a certificate of conformance?",
      "A person in the shop who can vouch for the inspection, usually the quality manager or the owner, with their title and the date. A shop with an ISO 9001 or AS9100 quality system names who may sign in its own procedures."],
    ["What does FAR 52.246-15 require on a certificate of conformance?",
      "Where the contract carries the clause and the contract administration office has authorized it in writing, the shop ships with a certificate in the clause's own wording: the date, the contractor, the contract number, the carrier and the shipping document, and that the supplies conform in all respects to the contract requirements. This page prints that wording word for word."],
  ],
  "drawing-review.html": [
    ["What should I check on a part drawing before quoting?",
      "The title block (part number, revision, material, finish), whether the revision table's last row matches it, the general tolerance block, every numbered note, the tightest tolerances and surface finishes, and any distribution or export marking."],
    ["What does \"unless otherwise specified\" mean on a drawing?",
      "It sets the tolerance for every dimension with none of its own, usually by decimal places, plus angles and sometimes fractions; an ISO 2768 class uses that standard's tables instead. It often decides the machine and the inspection, because it covers most of the part."],
    ["What do distribution statements on a drawing mean?",
      "Statement A means approved for public release; B to F limit distribution, so check before forwarding the drawing to a plating or heat-treat house. A CUI marking means the systems holding the file must meet NIST SP 800-171."],
  ],
  "cui-markings.html": [
    ["What does CUI//SP-CTI mean on a drawing?",
      "CUI is the control marking, so the drawing is Controlled Unclassified Information. SP-CTI is the category: Controlled Technical Information, and SP- means CUI Specified, where the law behind it sets its own handling rules. Under DFARS 252.204-7012 the systems that hold it are in scope for NIST SP 800-171, which is CMMC Level 2."],
    ["What do NOFORN and FEDCON mean in a CUI banner?",
      "They are limited dissemination controls, after the second double slash. NOFORN means no foreign nationals or non-US citizens may receive it. FEDCON means federal employees and contractors only, for work on the contract. NOCON and FED ONLY leave contractors out, so a shop holding one should ask the sender."],
    ["Is a drawing marked FOUO CUI?",
      "Not by that marking alone: FOUO is a legacy marking from before the CUI Program, and 32 CFR 2002.20 says legacy markings are void. But unmarked CUI is still CUI, so ask the buyer whether the file is CUI and for a properly marked copy."],
  ],
  "first-article-inspection.html": [
    ["What is a first article inspection?",
      "A full inspection of one part made by the production process, to show the process can make the part to the drawing before the lot runs. Aerospace and defense customers usually ask for it in the AS9102 format: Form 1 part number accountability, Form 2 product accountability, Form 3 characteristic accountability."],
    ["When is a first article inspection required?",
      "Normally on a new part, and again after a change that could affect it: the design, the process or source, the inspection method, the tooling or the location. A partial FAI covers only what the change touched. Lapses in production differ by customer, so the PO clauses and quality manual decide."],
    ["What gets an FAI report rejected?",
      "A characteristic with no balloon or no result, \"accept\" written where a value can be measured, a result out of limits with no nonconformance number, fewer results than places on a multi-place feature, and missing certificates or a revision mismatch on Forms 1 and 2."],
  ],
  "iso-9001-internal-audit-checklist.html": [
    ["What does an ISO 9001 internal audit cover?",
      "Over the programme, every clause of the quality system that applies to the shop, 4 to 10, at intervals the shop plans by how important each process is and how it has gone. One audit can take a few clauses or a process; the programme as a whole has to reach them all."],
    ["How often should internal audits be done?",
      "ISO 9001 sets no interval; the shop plans it. One workable plan for a small shop is four audits a year that together touch every applicable clause, with production and inspection more often. CMMC Workspace flags any applicable clause not audited in 12 months and not planned."],
    ["Can someone in the shop audit their own department?",
      "No. Clause 9.2 asks for auditors chosen so the audit is objective and impartial, which in practice means nobody audits their own work. In a small shop people audit each other's areas, or an outside auditor covers what the quality lead owns."],
    ["What is the difference between a major and a minor nonconformity?",
      "The standard does not grade findings; registrars do. A major is a requirement not met at all, or a lapse that could let bad product reach the customer. A minor is a single lapse in a system that otherwise works. Both need a corrective action; an observation or improvement need not."],
  ],
  "corrective-action-log-template.html": [
    ["What goes in a corrective action log?",
      "One row per corrective action: a reference, the date raised and where it came from, the nonconformity, the correction made at once, the root cause, the corrective action, the owner with due and done dates, the effectiveness check (when, by whom, what was checked and whether it worked), the stage and the date closed."],
    ["What is the difference between a CAPA log and a CAR log?",
      "Mostly the name. CAPA (corrective and preventive action) comes from medical and older ISO practice; CAR (corrective action request or report) is common in machine shops and with aerospace customers. ISO 9001:2015 asks for corrective action under clause 10.2 and handles prevention through risk, so one log covers both."],
    ["When should a corrective action be closed?",
      "After a check that found it worked: a look at the parts, lots or records made since the action was done, often about 90 days later, written down with who checked and what they found. If the check found it did not work, mark it not effective, go back to the cause and open a new action."],
  ],
  "corrective-action-report.html": [
    ["What is the difference between a correction and a corrective action?",
      "A correction deals with the parts already made: quarantine, sort, rework, scrap, tell the customer. A corrective action removes the cause so the problem does not come back. A report needs both, and an auditor sends it back when the action only repeats the correction."],
    ["Why is \"operator error\" not accepted as a root cause?",
      "Because it stops at a person. Auditors and customers ask why the slip was possible and why the check did not catch it; asking why three to five times usually reaches a process cause the shop can change, such as a hand-typed offset or an inspection interval set for another material."],
    ["How do you show a corrective action was effective?",
      "Set a date to check, often about 90 days after the action is done, then look at the parts, lots or records made since and write down what was checked and what was found. If it did not work, go back to the cause and record a new action. Close the report only after a check that found it worked."],
  ],
};

const START = "<!-- faq: generated by faq.mjs, do not edit by hand -->";
const END = "<!-- /faq -->";
const LD_START = "<!-- faq-ld: generated by faq.mjs -->";
const LD_END = "<!-- /faq-ld -->";

const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Inside <script>, "</" would end the block early; JSON allows the escaped form.
const json = (v) => JSON.stringify(v).replace(/<\//g, "<\\/");

export function section(name) {
  const qa = FAQ[name].map(([q, a]) => `  <h3>${esc(q)}</h3>\n  <p>${esc(a)}</p>`).join("\n");
  return `${START}\n<section id="faq">\n  <h2>Common questions</h2>\n${qa}\n</section>\n${END}`;
}

export function ld(name) {
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ[name].map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  return `${LD_START}\n  <script type="application/ld+json">${json(data)}</script>\n  ${LD_END}`;
}

function replaceOrInsert(html, start, end, block, anchor, name) {
  const at = html.indexOf(start);
  if (at >= 0) return html.slice(0, at) + block + html.slice(html.indexOf(end) + end.length);
  const pos = html.indexOf(anchor);
  if (pos < 0) throw new Error(`${name}: no ${anchor} to put the FAQ before`);
  return html.slice(0, pos) + block + "\n" + html.slice(pos);
}

export function apply(html, name) {
  if (!FAQ[name]) throw new Error(`add ${name} to FAQ in faq.mjs`);
  let out = replaceOrInsert(html, START, END, section(name), "</main>", name);
  if (name !== "index.html") out = replaceOrInsert(out, LD_START, LD_END, ld(name), "</head>", name);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = new URL("./", import.meta.url);
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".html") && !isMoved(f))) {
    const file = new URL(name, dir);
    const html = readFileSync(file, "utf8");
    const out = apply(html, name);
    if (out !== html) { writeFileSync(file, out); console.log(`updated ${name}`); }
  }
}
