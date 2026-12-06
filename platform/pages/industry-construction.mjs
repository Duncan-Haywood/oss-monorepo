/**
 * The construction industry landing page: `industries/construction/`.
 *
 * Who it is for (specialty subcontractors, small GCs, remodelers, roofers,
 * framers, estimators, schedulers), the jobs that eat their week (monthly pay
 * apps and retainage, lien waivers, change orders, takeoff and estimating,
 * schedule updates, model checks), the paid products being built for those
 * jobs, the free tools on this site that already do part of each job, and the
 * construction research, labelled as research.
 *
 * Honesty rules this page keeps (prompts/goals.md, "Guardrails"):
 * - every paid product is shown as in development (early access) until it is
 *   verified live; `open-free` (PayApps, deployed 2026-11-27, payapps-deploy run
 *   45949861746) says only what the Free plan does, and names what is in the
 *   paid plans, which are not on sale; no price is quoted while checkout is dark;
 * - no invented statistics or testimonials: the two market facts carry their
 *   source link (both from portfolio/monetization/bets.md);
 * - a free tool is linked only when the build published it (`liveSlugs`), so a
 *   renamed or excluded tool drops off instead of leaving a dead link.
 *
 * Product data is defined here for now. When the site foundation's
 * `platform/pages/business.mjs` lands, the PRODUCTS entries should be read
 * from it instead (follow-up noted in the PR).
 *
 * Pure: `renderConstructionPage` takes everything it needs as arguments, and
 * `build.mjs` passes the shared disclaimer and footer in, so this module never
 * imports `build.mjs`.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { REPO_URL, withSiteHeader } from './site-nav.mjs';
import { renderEarlyAccessForm, EARLY_ACCESS_CSS } from './early-access-form.mjs';

export const CONSTRUCTION_PATH = 'industries/construction/';

/** Page product id -> the edge Worker's early-access product key (`platform/edge/early-access.mjs`). */
export const EARLY_ACCESS_KEYS = { 'pay-apps': 'payapps', 'residential-takeoff': 'takeoff' };
/** The private fallback when the build has no edge origin: the agent-managed inbox. */
export const EARLY_ACCESS_MAILTO = 'mailto:hello@marisstella.app?subject=Early%20access%3A%20Contractor%20billing';

/** Product status words, and what each promises. Only `live` claims a sale. */
export const STATUS_LABELS = {
  'early-access': 'In development · early access',
  'open-free': 'Open · free on one job',
  planned: 'Planned module',
  live: 'Available',
};

export const PRODUCTS = [
  {
    id: 'pay-apps',
    name: 'Pay-app suite (PayApps)',
    status: 'open-free',
    // The deployed app (ventures/pay-app-guides/cta.mjs holds the same origin for the guides' CTAs).
    appUrl: 'https://payapps.marisstella.app/?signup&from=industries/construction',
    for: 'Specialty subcontractors and small general contractors',
    summary:
      'Monthly pay applications in the G702/G703 format from your schedule of values, retainage tracked line by line until release, lien waivers collected and checked against each payment, and change orders logged so approved work reaches the next bill.',
    // `included`: in the deployed app on the Free plan; `paidOnly`: behind a plan flag in
    // ventures/payapps/apps/payapps/src/shared/plans.ts (lienWaivers, quickbooks, jobCosting), so
    // shown as not on sale until checkout is live.
    included: ['pay applications (summary and continuation sheet, PDF and CSV)', 'retainage', 'change orders', 'schedule of values import from Excel, CSV or PDF', 'the cash and retainage report', 'RFI and submittal logs', 'estimates', 'daily reports', 'insurance certificates'],
    paidOnly: ['lien waivers', 'QuickBooks Online sync', 'job costing and the WIP schedule'],
    planned: [],
    freeToday: ['pay-application-generator', 'pay-app-guides', 'retainage-cashflow-calculator', 'lien-waiver-checker'],
    // Its own marketing site at /payapps/ (features and pricing), when the build copied it in.
    site: 'payapps',
  },
  {
    id: 'residential-takeoff',
    name: 'Residential takeoff',
    status: 'early-access',
    for: 'Remodelers, roofers, siding contractors and framers',
    summary:
      'Framing, sheathing, roof and siding quantities from a house you type, draw or open as IFC or DXF, and one supplier material list a lumberyard can quote from. Wall runs, doors and windows clicked on a plan PDF in the free PDF plan takeoff open here as a plan (corners, tees and openings kept), or a vector plan PDF goes straight under the sketch at its printed scale, so walls are traced corner to corner. The paid edition is open to try while checkout is not.',
      planned: ['Wall runs found on a plan PDF without clicking them', 'Feeds estimates into the pay-app suite'],
    freeToday: ['wall-framing-takeoff', 'pdf-plan-takeoff'],
    // The paid edition's app at /residential-takeoff/ (residential-takeoff-app.mjs), when copied in.
    site: 'residential-takeoff',
    siteLabel: 'Try the paid edition (early access, every feature open)',
  },
  {
    id: 'schedule-check',
    name: 'Schedule checking',
    status: 'planned',
    for: 'Schedulers and project controls on GC and owner jobs',
    summary:
      'A module of the contractor suite: check each Primavera P6 or Microsoft Project update before it goes to the owner, and see what changed since the last one.',
    planned: [],
    freeToday: ['xer-schedule-check'],
  },
  {
    id: 'bim-check',
    name: 'BIM model checking',
    status: 'planned',
    for: 'Firms that receive or deliver IFC models',
    summary:
      'A module of the contractor suite: check IFC models against the client’s information requirements (buildingSMART IDS) and pull quantities from the geometry.',
    planned: [],
    freeToday: ['ids-model-check', 'ifc-quantity-takeoff'],
  },
];

/**
 * The jobs, in the order the trade meets them each month. `product` names a
 * PRODUCTS id; `tools` are venture slugs published at `/<slug>/`.
 */
export const PROBLEMS = [
  {
    id: 'pay-apps',
    title: 'Monthly pay applications and retainage',
    who: 'Subcontractors and small GCs',
    pain:
      'Every month the schedule of values is rolled forward by hand: percent complete per line, stored materials, retainage held, previous certificates, current payment due. One wrong cell and the GC sends it back, and the payment slips another cycle. Retainage then sits unpaid until close-out.',
    product: 'pay-apps',
    tools: [
      ['pay-application-generator', 'Pay application generator', 'Paste a schedule of values, set retainage, get the G702-style summary and line table.'],
      ['pay-app-guides', 'Schedule of values calculator', 'Roll the continuation sheet forward: work completed, stored materials, retainage, balance to finish and payment due, with over-billed lines flagged.'],
      ['pay-app-guides/pay-application-checker.html', 'Pay application checker', 'Paste last month’s approved SOV and this month’s draft; see the carry-forward and retainage errors a GC would send back.'],
      ['pay-app-guides/schedule-of-values-template.html', 'Schedule of values template (Excel)', 'A free continuation-sheet spreadsheet and a filled-in example.'],
      ['pay-app-guides/construction-invoice-template.html', 'Construction invoice template (Excel)', 'A free contractor invoice with retainage, deposit applied and due date.'],
      ['pay-app-guides/wip-schedule-template.html', 'WIP schedule template (Excel)', 'A free work-in-progress schedule: percent complete, earned revenue, over and underbilling, losing jobs booked in full, backlog.'],
      ['pay-app-guides/three-week-lookahead-template.html', 'Three-week lookahead template (Excel)', 'A free lookahead schedule: workday finish dates that skip holidays, constraints marked ready or not, a 15-day bar grid.'],
      ['pay-app-guides/change-order-template.html', 'Change order form template (Excel)', 'A free change order request: priced lines, overhead and profit, new contract sum and completion date, signatures.'],
      ['pay-app-guides/how-to-fill-out-a-pay-application.html', 'How to fill out a pay application', 'The continuation sheet column by column and the summary page line by line.'],
      ['pay-app-guides/es-como-llenar-una-solicitud-de-pago.html', 'Cómo llenar una solicitud de pago (en español)', 'The same pay application guide in Spanish, with each line’s English name as it appears on the form.'],
      ['pay-app-guides/es-renuncia-de-gravamen-condicional-e-incondicional.html', 'Renuncia de gravamen condicional e incondicional (en español)', 'The conditional vs unconditional lien waiver guide in Spanish, with the English terms printed on a waiver.'],
      ['pay-app-guides/electrical-contractor-billing.html', 'Pay apps for electrical contractors', 'An SOV by area and phase, switchgear and fixtures as stored materials, extras on signed tickets, certified payroll on public jobs.'],
      ['pay-app-guides/mechanical-contractor-billing.html', 'Pay apps for HVAC and plumbing', 'Equipment as stored materials, start-up and balancing as their own lines, and the close-out package retainage waits on.'],
      ['pay-app-guides/drywall-contractor-billing.html', 'Pay apps for drywall and framing', 'An SOV by floor and phase, stocked board, extras from other trades, back charges and punch lists.'],
      ['pay-app-guides/concrete-contractor-billing.html', 'Pay apps for concrete (unit prices)', 'Billing by cubic yard, square foot and linear foot: quantities each month, overruns, pump and standby tickets.'],
      ['pay-app-guides/site-work-contractor-billing.html', 'Pay apps for site work and excavation', 'Unit prices by cubic yard, linear foot and ton: rock on its own line, load tickets, stored pipe, weather days.'],
      ['pay-app-guides/roofing-contractor-billing.html', 'Pay apps for commercial roofing', 'An SOV by roof area and system, material loaded ahead of install, deck found at tear-off, and the warranty retainage waits on.'],
      ['pay-app-guides/masonry-contractor-billing.html', 'Pay apps for masonry', 'Walls by area and material, units on site as stored materials, the mockup, cold-weather protection and cleaning.'],
      ['pay-app-guides/painting-contractor-billing.html', 'Pay apps for commercial painting', 'An SOV by floor and coat, damage by other trades on signed tickets, back charges, punch lists and retainage.'],
      ['pay-app-guides/finish-carpentry-contractor-billing.html', 'Pay apps for millwork and finish carpentry', 'Shop drawings, casework built in your shop as stored materials, install by floor, damage by others and punch.'],
      ['pay-app-guides/flooring-contractor-billing.html', 'Pay apps for flooring and tile', 'An SOV by floor and material, slab moisture and floor prep as extras, material on site as stored, attic stock.'],
      ['pay-app-guides/glazing-contractor-billing.html', 'Pay apps for glazing and curtain wall', 'Engineering, frames and glass fabricated off site as stored materials, the mockup, water tests and broken glass.'],
      ['pay-app-guides/steel-contractor-billing.html', 'Pay apps for structural steel and misc metals', 'Detailing, fabricated steel as stored materials, erection by sequence or ton, embeds delivered early, RFIs.'],
      ['pay-app-guides/low-voltage-contractor-billing.html', 'Pay apps for low voltage and structured cabling', 'Cable pulled vs terminated and tested, head-end gear as stored materials, owner-furnished devices, programming and test reports.'],
      ['pay-app-guides/landscaping-contractor-billing.html', 'Pay apps for landscaping and irrigation contractors', 'Sleeves billed before paving, trees and sod as unit-price lines, nursery stock as stored material, the maintenance period on its own line.'],
      ['pay-app-guides/demolition-contractor-billing.html', 'Pay apps for demolition contractors', 'Hauling billed by the load or ton with tickets, hidden conditions and hazardous material stops as change orders, salvage credits, early retainage.'],
      ['pay-app-guides/waterproofing-contractor-billing.html', 'Pay apps for waterproofing and sealant contractors', 'Membranes billed before backfill covers them, return trips from piecemeal areas, other trades’ damage on T&M tickets, flood tests, warranty retainage.'],
      ['pay-app-guides/elevator-contractor-billing.html', 'Pay apps for elevator contractors', 'An equipment deposit or off-site storage asked for before signing, stored equipment until installed, an unready hoistway as an RFI, construction use priced, retainage per car.'],
      ['pay-app-guides/paving-contractor-billing.html', 'Pay apps for asphalt paving and striping contractors', 'Tons billed with plant tickets, base and surface courses on their own lines, unready base as an RFI, weather and piecemeal trips, patching on T&M tickets.'],
      ['pay-app-guides/stucco-contractor-billing.html', 'Pay apps for stucco, EIFS and plaster contractors', 'Each coat and elevation on its own line, scaffold erect, rental and idle days, openings by others not ready as RFIs, weather protection, patching on T&M tickets.'],
      ['pay-app-guides/solar-contractor-billing.html', 'Pay apps for commercial solar contractors', 'Modules and inverters billed as stored materials, arrays on their own lines, milestone schedules, roof attachment RFIs, final payment not held by the utility.'],
      ['pay-app-guides/specialties-contractor-billing.html', 'Pay apps for Division 10 specialties contractors', 'Toilet partitions, accessories, lockers and signs by product and floor, long-lead items as stored materials, missing blocking as an RFI, keys and spare parts signed for at close-out.'],
      ['pay-app-guides/scaffolding-contractor-billing.html', 'Pay apps for scaffolding contractors', 'Erect, rent and dismantle on their own lines, rental by the month against the months priced, lift changes on T&M tickets, extended rental as a change order.'],
      ['pay-app-guides/acoustical-ceiling-contractor-billing.html', 'Pay apps for acoustical ceiling contractors', 'Grid and tile on separate lines, tile held for the above-ceiling sign-off, delivered tile as stored material, tile pulled for other trades on T&M tickets, attic stock.'],
      ['pay-app-guides/fencing-contractor-billing.html', 'Pay apps for fence contractors', 'Temporary fence rental by the month and extra moves on tickets, permanent fence by the foot, gates and operators on their own lines, rock at post holes.'],
      ['pay-app-guides/door-hardware-contractor-billing.html', 'Pay apps for door, frame and hardware contractors', 'Frames now and doors later on separate lines, stored openings billed once, the hardware schedule on the clock, damage by others on T&M tickets, keys before retainage.'],
      ['pay-app-guides/foodservice-equipment-contractor-billing.html', 'Pay apps for foodservice equipment contractors', 'Equipment stored for months billed once by item number, cut sheets and lead times logged, rough-ins by other trades checked by RFI before setting, start-up and training on their own lines.'],
      ['pay-app-guides/fireproofing-contractor-billing.html', 'Pay apps for fireproofing contractors', 'SFRM and intumescent by floor and product, steel not ready as RFIs, inspection reports with the pay app, other trades\' damage patched on T&M tickets.'],
      ['pay-app-guides/siding-contractor-billing.html', 'Pay apps for siding and exterior cladding contractors', 'An SOV by building and elevation, walls not ready as written notice, fabricated panels as stored materials where allowed, lifts kept longer, cut-ins on T&M tickets.'],
      ['pay-app-guides/rebar-contractor-billing.html', 'Pay apps for rebar contractors', 'Detailing, fabricated bar and placing by pour, tons from the approved placing drawings, inspections before the pour, drawings revised after release.'],
      ['pay-app-guides/deep-foundations-contractor-billing.html', 'Pay apps for piling and deep foundation contractors', 'Rig mobilization on its own lines, piles by the foot against the bid length with the pile records as backup, obstructions and standby on T&M tickets, retainage at foundation acceptance.'],
      ['pay-app-guides/insulation-contractor-billing.html', 'Pay apps for insulation and firestopping contractors', 'Insulation billed before it is covered, pipe insulation after the test, foam as stored material, a penetration log for firestopping.'],
      ['pay-app-guides/plumbing-contractor-billing.html', 'Pay apps for plumbing contractors', 'Underground, rough-in and trim as SOV phases, fixtures and water heaters as stored materials, owner-furnished fixtures, close-out.'],
      ['pay-app-guides/framing-contractor-billing.html', 'Pay apps for framing contractors', 'An SOV by building and floor, the lumber package and trusses as stored materials, labor-only lines, blocking, other trades’ cuts and pickup.'],
      ['pay-app-guides/fire-protection-contractor-billing.html', 'Pay apps for fire sprinkler contractors', 'Design and permit, pipe and heads as stored materials, rough-in before trim, the hydro test and the AHJ’s final acceptance.'],
      ['pay-app-guides/front-loading-schedule-of-values.html', 'Front-loading check', 'Compare each schedule of values line’s markup with the job’s, see what a reviewer sees, and get a balanced SOV.'],
      ['pay-app-guides/stored-materials-billing.html', 'Billing stored materials', 'The monthly stored-materials rollforward, so installed material is billed once, and the backup reviewers ask for.'],
      ['pay-app-guides/mobilization-billing.html', 'Mobilization: steps and caps calculator', 'How much of the mobilization line each pay app may bill when the contract pays it in steps or caps it, and what work unlocks the next step.'],
      ['pay-app-guides/allowance-billing.html', 'Allowances: bill and reconcile', 'Allowance lines on the schedule of values, never billed past their amount, closed by an add or deduct change order, with a reconciliation calculator.'],
      ['pay-app-guides/unit-price-billing.html', 'Unit-price billing calculator', 'Quantity times unit price on every line to the cent, quantity overruns flagged for change orders, rounding drift explained, and a G703-style continuation sheet.'],
      ['pay-app-guides/retainage-explained.html', 'Retainage explained, with state caps', 'How retainage is calculated and released, and public retainage caps for 25 states, each linked to the statute.'],
      ['pay-app-guides/retainage-tracker.html', 'Retainage tracker', 'Retainage receivable across jobs: aging from your release terms, unbilled releases, totals by GC and a chase list.'],
      ['pay-app-guides/retainage-release.html', 'Retainage release', 'The closeout documents usually asked for, a release date, and a request letter.'],
      ['pay-app-guides/retainage-in-quickbooks.html', 'Retainage in QuickBooks Online', 'The account, item and invoice lines QuickBooks needs, since it has no retainage field.'],
      ['pay-app-guides/gc-portal-billing.html', 'Billing in Procore, Textura and GCPay', 'Where your pay app numbers go in each GC portal, and why a GCPay SOV upload is refused.'],
      ['pay-app-guides/progress-billing.html', 'Progress billing and draw schedules', 'Milestone draws against percent-complete pay apps, the deposit and retainage on each invoice, and the next progress invoice worked out.'],
      ['pay-app-guides/overbilling-underbilling.html', 'Overbilling and underbilling', 'Billed to date against cost-to-cost percent complete for one job, with the adjusting entry.'],
      ['retainage-cashflow-calculator', 'Retainage cash-flow calculator', 'How much retainage is held, what carrying it costs, and a follow-up draft.'],
      ['subcontractor-cashflow-planner', 'Subcontractor cash-flow planner', 'The funding gap that payment terms and retention open, and what closes it.'],
      ['contractor-wip-schedule', 'Contractor WIP schedule', 'Over- and underbilling across open jobs from your job list.'],
    ],
  },
  {
    id: 'lien-waivers',
    title: 'Lien waivers and lien deadlines',
    who: 'Subcontractors and suppliers',
    pain:
      'Each payment trades for a waiver: conditional or unconditional, progress or final. Signing the wrong one, or one that releases more than the payment covers, can give away rights. Preliminary-notice and lien-filing deadlines differ by state and are easy to miss.',
    product: 'pay-apps',
    tools: [
      ['lien-waiver-checker', 'Lien waiver checker', 'Paste the waiver you were sent and see what to fix before you sign.'],
      ['mechanics-lien-deadline-calculator', 'Mechanics lien deadline calculator', 'Notice and filing deadlines for a set of US states, from your dates on the job.'],
      ['pay-app-guides/lien-waiver-log.html', 'Lien waiver log', 'Waivers given and received matched by payment; unconditionals signed before the money cleared flagged; the next pay app’s waiver requests written.'],
      ['pay-app-guides/conditional-vs-unconditional-lien-waivers.html', 'Conditional vs unconditional lien waivers', 'The four waiver types and when to sign each.'],
      ['pay-app-guides/lien-waiver-forms-by-state.html', 'Statutory lien waiver forms by state', 'Which states require their own form, each linked to the statute.'],
      ['pay-app-guides/lien-waiver-form.html', 'Free lien waiver form', 'The four general waivers, conditional and unconditional, filled in once and printed.'],
      ['pay-app-guides/arizona-lien-waiver-forms.html', 'Arizona lien waiver forms', 'The statutory forms (A.R.S. § 33-1008) word for word, blank and ready to print.'],
      ['pay-app-guides/california-lien-waiver-forms.html', 'California lien waiver forms', 'The statutory forms (Civ. Code §§ 8132–8138) word for word, blank and ready to print.'],
      ['pay-app-guides/florida-lien-waiver-forms.html', 'Florida lien waiver forms', 'The statutory forms (Fla. Stat. § 713.20) word for word, blank and ready to print.'],
      ['pay-app-guides/georgia-lien-waiver-forms.html', 'Georgia lien waiver forms', 'The statutory forms (O.C.G.A. § 44-14-366) word for word, blank and ready to print.'],
      ['pay-app-guides/massachusetts-lien-waiver-forms.html', 'Massachusetts lien waiver form', 'The statutory form (M.G.L. c. 254, § 32(4)) word for word, blank and ready to print.'],
      ['pay-app-guides/michigan-lien-waiver-forms.html', 'Michigan lien waiver forms', 'The statutory forms (MCL 570.1115) word for word, blank and ready to print.'],
      ['pay-app-guides/mississippi-lien-waiver-forms.html', 'Mississippi lien waiver forms', 'The statutory forms (Miss. Code § 85-7-433) word for word, blank and ready to print.'],
      ['pay-app-guides/missouri-lien-waiver-forms.html', 'Missouri lien waiver form', 'The statutory form (RSMo § 429.016.27) word for word, blank and ready to print.'],
      ['pay-app-guides/nevada-lien-waiver-forms.html', 'Nevada lien waiver forms', 'The statutory forms (NRS 108.2457) word for word, blank and ready to print.'],
      ['pay-app-guides/texas-lien-waiver-forms.html', 'Texas lien waiver forms', 'The statutory forms (Prop. Code § 53.284) word for word, blank and ready to print.'],
      ['pay-app-guides/utah-lien-waiver-forms.html', 'Utah lien waiver forms', 'The statutory forms (Utah Code § 38-1a-802) word for word, blank and ready to print.'],
      ['pay-app-guides/wyoming-lien-waiver-forms.html', 'Wyoming lien waiver form', 'The statutory form (W.S. 29-10-101(b)) word for word, blank and ready to print.'],
      ['pay-app-guides/final-payment-affidavit.html', 'Final payment affidavit (G706)', 'The exceptions, final lien waivers and attachments for a G706 close-out package, from your subs and suppliers.'],
      ['pay-app-guides/sworn-statement.html', 'Contractor’s sworn statement', 'The Illinois and Michigan sworn statement table from your subs and suppliers, with the totals checked.'],
    ],
  },
  {
    id: 'slow-payment',
    title: 'Slow payment and the contract terms behind it',
    who: 'Subcontractors waiting on the GC, and the GC waiting on the owner',
    pain:
      'The pay app was approved weeks ago and the money has not come. Whether the sub can push depends on a payment clause few people read closely and on a state prompt payment deadline that differs from job to job.',
    product: 'pay-apps',
    tools: [
      ['pay-app-guides/pay-if-paid-clauses.html', 'Pay-if-paid clause reader', 'Paste the payment clause from a subcontract and see whether it reads as pay-if-paid or pay-when-paid, quoting the words that decided it.'],
      ['pay-app-guides/prompt-payment-laws.html', 'Prompt payment laws', 'Deadlines after the GC is paid, by state, each linked to the statute, with a late-payment interest calculator.'],
      ['pay-app-guides/paid-short.html', 'Paid short? Reconcile the check', 'Split the gap between the pay app and the check into the certification cut, backcharges and the unexplained rest, and send the right waiver.'],
      ['pay-app-guides/construction-backcharges.html', 'Backcharges: check, answer, dispute', 'What to ask for on each backcharge, and a written reply that accepts, disputes or asks for backup item by item.'],
      ['pay-app-guides/pencil-draw.html', 'Pencil draw: compare the GC\'s markup', 'Set your pencil copy against the GC\'s marked-up figures, see the change after retainage, and draft the note for the official application.'],
      ['pay-app-guides/material-price-escalation.html', 'Material price escalation calculator', 'Work out what an escalation clause pays on each material (threshold, cap, two-way) and draft the change order request to the GC.'],
      ['pay-app-guides/joint-checks.html', 'Joint check splitter', 'Split a check payable to you and your supplier, see what an endorsing supplier risks, and write the split letter and waivers.'],
      ['pay-app-guides/california-preliminary-notice.html', 'California 20-day preliminary notice', 'Working a private California job? Who gets the notice, the last day by delivery method, what a late one covers, and a printable draft.'],
      ['pay-app-guides/arizona-preliminary-notice.html', 'Arizona 20-day preliminary notice', 'Sub or supplier on a private Arizona job? Who gets the notice, the 20-day date, what a late one covers, proof of mailing, and the statutory form to print.'],
      ['pay-app-guides/michigan-notice-of-furnishing.html', 'Michigan notice of furnishing', 'Sub or supplier on a Michigan job? Who gets the notice (the designee and the GC), the 20 days and how they wait for the notice of commencement, what a late one costs, and the MCL 570.1109 form.'],
      ['pay-app-guides/notice-of-intent-to-lien.html', 'Notice of intent to lien', 'Owed money on a Colorado, Missouri, North Dakota or Wyoming job? The notice the lien needs first: 10 or 20 days before filing, who gets it, how to serve it, and a draft to print.'],
      ['pay-app-guides/utah-preliminary-notice.html', 'Utah preliminary notice (registry)', 'Working a Utah job, GC included? The 20-day registry filing date, what a late one covers, the notice of completion cut-off, and what the filing must include.'],
      ['pay-app-guides/north-carolina-notice-to-lien-agent.html', 'North Carolina notice to lien agent', 'On a North Carolina job with a lien agent? The 15-day date for the Notice to Lien Agent, what a late one still protects, the 120-day claim of lien, and the statute\'s form filled in.'],
      ['pay-app-guides/washington-notice-to-owner.html', 'Washington notice to owner', 'Supplying a sub on a Washington job, or on a home remodel? The notice reaches back 60 days (10 on a new house): the date that covers your first delivery, and the 90-day lien date.'],
      ['pay-app-guides/oregon-notice-of-right-to-lien.html', 'Oregon notice of right to a lien', 'Not hired by the owner on an Oregon job? The notice reaches back eight business days, counted around Oregon holidays: the mailing date that covers your first day, and the 75-day lien date.'],
      ['pay-app-guides/nevada-notice-of-right-to-lien.html', 'Nevada notice of right to lien', 'Not hired by the owner on a Nevada job? The notice reaches back 31 days: the date that covers your first day, the notice in the statute\'s form, and the 90-day lien date.'],
      ['pay-app-guides/ohio-notice-of-furnishing.html', 'Ohio notice of furnishing', 'Sub or supplier on a private Ohio job? Who gets the notice (the designee and the original contractor), your 21-day date and its extensions, what a late one keeps, and the § 1311.05 form.'],
      ['pay-app-guides/georgia-notice-to-contractor.html', 'Georgia notice to contractor', 'Sub-sub or supplier on a private Georgia job? Whether you need one (only with a filed notice of commencement), your 30-day date, the four items it must state, and a letter to print.'],
      ['pay-app-guides/florida-notice-to-owner.html', 'Florida Notice to Owner', 'Sub or supplier on a private Florida job? The 45-day date, the 40-day certified-mail date, who gets a copy, and the statutory form to print.'],
      ['pay-app-guides/florida-claim-of-lien.html', 'Florida claim of lien', 'Not paid on a private Florida job? The 90-day date to record the claim of lien, serving the owner within 15 days, what the claim must state, and the § 713.08 form to print.'],
      ['pay-app-guides/texas-lien-notice.html', 'Texas lien notice deadlines', 'Not paid on a private Texas job? The notice date for each unpaid month, weekend and holiday extensions, the retainage notice, the lien affidavit, and the statutory form.'],
      ['pay-app-guides/miller-act-payment-bond-claims.html', 'Miller Act bond claim deadlines', 'Not paid on a federal job? Who can claim on the payment bond, the 90-day notice date, the one-year limit, and a notice to the prime.'],
      ['pay-app-guides/state-payment-bond-claims.html', 'State public job bond claims', 'Not paid on a state, county or city job? The little Miller Act notice and suit deadlines in thirty-nine states and D.C., from each statute.'],
      ['pay-app-guides/alabama-payment-bond-claims.html', 'Alabama bond claim deadlines', 'Not paid on a Alabama public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/alaska-payment-bond-claims.html', 'Alaska bond claim deadlines', 'Not paid on a Alaska public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/arizona-payment-bond-claims.html', 'Arizona bond claim deadlines', 'Not paid on a Arizona public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/california-payment-bond-claims.html', 'California bond claim deadlines', 'Not paid on a California public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/colorado-payment-bond-claims.html', 'Colorado bond claim deadlines', 'Not paid on a Colorado public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/delaware-payment-bond-claims.html', 'Delaware bond claim deadlines', 'Not paid on a Delaware public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/district-of-columbia-payment-bond-claims.html', 'District of Columbia bond claim deadlines', 'Not paid on a District of Columbia public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/florida-payment-bond-claims.html', 'Florida bond claim deadlines', 'Not paid on a Florida public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/hawaii-payment-bond-claims.html', 'Hawaii bond claim deadlines', 'Not paid on a Hawaii public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/idaho-payment-bond-claims.html', 'Idaho bond claim deadlines', 'Not paid on a Idaho public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/iowa-payment-bond-claims.html', 'Iowa bond claim deadlines', 'Not paid on a Iowa public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/kansas-payment-bond-claims.html', 'Kansas bond claim deadlines', 'Not paid on a Kansas public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/kentucky-public-job-lien-on-funds.html', 'Kentucky lien on public funds', 'Not paid on a Kentucky public job? The lien statement, delivery and suit steps under KRS 376, with a calculator for your dates.'],
      ['pay-app-guides/louisiana-payment-bond-claims.html', 'Louisiana bond claim deadlines', 'Not paid on a Louisiana public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/maine-payment-bond-claims.html', 'Maine bond claim deadlines', 'Not paid on a Maine public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/maryland-payment-bond-claims.html', 'Maryland bond claim deadlines', 'Not paid on a Maryland public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/massachusetts-payment-bond-claims.html', 'Massachusetts bond claim deadlines', 'Not paid on a Massachusetts public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/michigan-payment-bond-claims.html', 'Michigan bond claim deadlines', 'Not paid on a Michigan public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/minnesota-payment-bond-claims.html', 'Minnesota bond claim deadlines', 'Not paid on a Minnesota public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/missouri-payment-bond-claims.html', 'Missouri bond claim deadlines', 'Not paid on a Missouri public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/montana-payment-bond-claims.html', 'Montana bond claim deadlines', 'Not paid on a Montana public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/nebraska-payment-bond-claims.html', 'Nebraska bond claim deadlines', 'Not paid on a Nebraska public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/nevada-payment-bond-claims.html', 'Nevada bond claim deadlines', 'Not paid on a Nevada public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/new-jersey-payment-bond-claims.html', 'New Jersey bond claim deadlines', 'Not paid on a New Jersey public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/arkansas-payment-bond-claims.html', 'Arkansas bond claim deadlines', 'Not paid on an Arkansas public job? The 90-day notice to the contractor and surety, the suit limit, and a calculator for your dates.'],
      ['pay-app-guides/mississippi-payment-bond-claims.html', 'Mississippi bond claim deadlines', 'Not paid on a Mississippi public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/new-mexico-payment-bond-claims.html', 'New Mexico bond claim deadlines', 'Not paid on a New Mexico public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/new-york-payment-bond-claims.html', 'New York bond claim deadlines', 'Not paid on a New York public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/north-carolina-payment-bond-claims.html', 'North Carolina bond claim deadlines', 'Not paid on a North Carolina public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/north-dakota-payment-bond-claims.html', 'North Dakota bond claim deadlines', 'Not paid on a North Dakota public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/ohio-payment-bond-claims.html', 'Ohio bond claim deadlines', 'Not paid on a Ohio public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/oklahoma-payment-bond-claims.html', 'Oklahoma bond claim deadlines', 'Not paid on a Oklahoma public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/oregon-payment-bond-claims.html', 'Oregon bond claim deadlines', 'Not paid on a Oregon public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/pennsylvania-payment-bond-claims.html', 'Pennsylvania bond claim deadlines', 'Not paid on a Pennsylvania public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/rhode-island-payment-bond-claims.html', 'Rhode Island bond claim deadlines', 'Not paid on a Rhode Island public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/south-carolina-payment-bond-claims.html', 'South Carolina bond claim deadlines', 'Not paid on a South Carolina public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/south-dakota-payment-bond-claims.html', 'South Dakota bond claim deadlines', 'Not paid on a South Dakota public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/texas-payment-bond-claims.html', 'Texas bond claim deadlines', 'Not paid on a Texas public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/utah-payment-bond-claims.html', 'Utah bond claim deadlines', 'Not paid on a Utah public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/virginia-payment-bond-claims.html', 'Virginia bond claim deadlines', 'Not paid on a Virginia public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/washington-payment-bond-claims.html', 'Washington bond claim deadlines', 'Not paid on a Washington public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/west-virginia-payment-bond-claims.html', 'West Virginia bond claim deadlines', 'Not paid on a West Virginia public job? The statute sets no claim dates; what it does say about the bond, and the one step to take.'],
      ['pay-app-guides/connecticut-payment-bond-claims.html', 'Connecticut bond claim deadlines', 'Not paid on a Connecticut public job? The 180-day notice of claim to the surety, the one-year suit limit and a calculator for your dates (C.G.S. § 49-42).'],
      ['pay-app-guides/wyoming-payment-bond-claims.html', 'Wyoming bond claim deadlines', 'Not paid on a Wyoming public job? Each bond claim step in order, who must take it, and a calculator for your dates.'],
      ['pay-app-guides/pay-app-cash-forecast.html', 'When will I get paid? Cash forecast', 'Each job’s pay-app cutoff and pay terms in; the week each payment lands, late money and your first short week out.'],
      ['pay-app-guides/how-to-write-an-rfi.html', 'How to write an RFI', 'One question, the sheet and spec section, a proposed answer and a needed-by date: draft an RFI the GC answers fast, and catch answers that should be change orders.'],
      ['pay-app-guides/certificate-of-insurance-for-subcontractors.html', 'Certificates of insurance', 'What a GC checks on your ACORD 25, the endorsement pages that prove additional insured and waiver of subrogation, and renewals that don’t stall a pay app.'],
      ['pay-app-guides/subcontractor-prequalification.html', 'Subcontractor prequalification', 'What a GC’s prequalification form asks, TRIR and DART worked from your OSHA 300A, what your EMR says, and a check of your packet against the GC’s limits.'],
      ['pay-app-guides/pay-application-software-compared.html', 'Pay application software compared', 'Spreadsheet, QuickBooks, Knowify, PayAppHub, Trimble Pay and Siteline, and what GC portals charge the sub.'],
      ['pay-app-guides/coconstruct-alternatives.html', 'CoConstruct closing: your options', 'No new CoConstruct projects after 31 March 2027: where each kind of builder or sub can go, and how to move a half-billed job.'],
      ['pay-app-guides/buildertrend-alternatives.html', 'Buildertrend alternative for subs', 'What Buildertrend publishes about its pricing and invoicing, which subs it fits, and the questions to ask in any billing software demo.'],
      ['pay-app-guides/knowify-alternatives.html', 'Knowify alternative for subs', 'Knowify\'s plans and per-user prices as published, a seat cost calculator, and when a billing-only pay app tool fits a trade sub better.'],
      ['pay-app-guides/contractor-foreman-alternatives.html', 'Contractor Foreman alternative for subs', 'Contractor Foreman lists G702/G703 invoicing on Pro and Unlimited only: its published plans, a cheapest-plan picker, and when a billing-only pay app tool fits a trade sub better.'],
      ['pay-app-guides/levelset-alternatives.html', 'Levelset alternative: service or software', 'A lien service mails and files for you; billing software tracks the dates, notices and waivers. Which one a sub needs, and what to keep when switching.'],
      ['pay-app-guides/procore-alternatives.html', 'Procore alternative for subcontractors', 'Subs bill a GC\'s Procore project without a licence, but Procore Pay can pass them a fee on every payout: a fee estimator per subcontract, and where a sub\'s own billing tool fits.'],
      ['pay-app-guides/siteline-alternatives.html', 'Siteline alternative for small subs', 'Siteline prices by monthly pay app volume after a demo: what it says it includes, a pay app volume counter, and when a self-serve billing tool fits a smaller sub.'],
    ],
  },
  {
    id: 'change-orders',
    title: 'Change orders',
    who: 'Every trade, and the GC above them',
    pain:
      'Extra work gets done on a verbal OK, priced later, and argued over at the end of the job. A change order needs a price that covers loaded labor, materials, delay and markup, and a record of what was asked, when and by whom.',
    product: 'pay-apps',
    tools: [
      ['pay-app-guides/change-order-log.html', 'Change order log', 'Approved, pending and rejected totals, the revised contract sum, billing on unsigned changes flagged, approved changes written as SOV lines.'],
      ['pay-app-guides/tm-tickets.html', 'T&M ticket log', 'Price time-and-material tickets at your own markups, flag unsigned ones and signed ones with no change order, and draft the change order request.'],
      ['pay-app-guides/punch-list.html', 'Punch list tracker', 'Paste the punch list from the walk-through: open, overdue, done and accepted items, the retainage still waiting on it, and one back-check email to the GC.'],
      ['pay-app-guides/submittal-log-template.html', 'Submittal log template', 'Paste your submittal log: the last day to send each one worked back from lead time and review days, what is overdue back from the GC or due for resubmittal, and which needed-on-site dates are at risk.'],
      ['pay-app-guides/daily-report-template.html', 'Daily report template', 'Fill in the day on site: weather and hours lost, crew and man-hours, work, delays, deliveries and inspections. Print it, email it to the GC, and find the weekdays with no report.'],
      ['pay-app-guides/change-orders-schedule-of-values.html', 'Change orders and the schedule of values', 'How approved and deductive changes enter the SOV and the summary page.'],
      ['change-order-margin-calculator', 'Change order margin calculator', 'Price added work and see what a markup cap actually leaves you.'],
      ['scope-creep-change-order-calculator', 'Scope creep change order calculator', 'Price the small extra requests before they add up.'],
      ['construction-evidence-log', 'Construction daily log and evidence pack', 'A dated daily log and change-order evidence pack, kept in your browser.'],
      ['construction-delay-claim-calculator', 'Construction delay claim calculator', 'Extended time, Eichleay overhead and liquidated damages.'],
    ],
  },
  {
    id: 'takeoff',
    title: 'Takeoff and estimating',
    who: 'Estimators, remodelers, roofers and framers',
    pain:
      'Quantities are measured off plans by hand, sheet by sheet, then retyped into a spreadsheet to price. A misread scale or a forgotten waste factor shows up as a lost bid or a lost margin.',
    product: 'residential-takeoff',
    tools: [
      ['wall-framing-takeoff', 'Wall framing takeoff', 'Stud layout, kings, jacks, headers, cut list and the cheapest board lengths to buy.'],
      ['pdf-plan-takeoff', 'PDF plan takeoff', 'Lengths, areas and counts on a drawing PDF, with the printed scale checked.'],
      ['trade-bid-studio', 'Trade bid studio', 'Labor, materials, subs, overhead and margin into a price and a walk-away number.'],
      ['roofing-bid-calculator', 'Roofing bid calculator', 'Price a reroof by the square.'],
      ['siding-bid-calculator', 'Siding bid calculator', 'Price the squares and the waste.'],
      ['drywall-bid-calculator', 'Drywall bid calculator', 'Price by finish level, not just sheets.'],
      ['concrete-bid-calculator', 'Concrete bid calculator', 'Driveways and patios by the cubic yard.'],
      ['bid-leveling-worksheet', 'Bid leveling worksheet', 'Compare sub bids on the same scope, exclusions priced in.'],
    ],
  },
  {
    id: 'schedules',
    title: 'Schedule updates',
    who: 'Schedulers and project managers',
    pain:
      'Each month’s P6 or Project update goes to the owner and comes back with comments about logic gaps, constraints and float that nobody checked before sending it.',
    product: 'schedule-check',
    tools: [
      ['xer-schedule-check', 'XER schedule check', 'DCMA 14-point check of a P6 XER or Project XML file, with an update-to-update comparison.'],
    ],
  },
  {
    id: 'models',
    title: 'BIM model checks and quantities',
    who: 'Design-build firms, trade detailers and estimators working from IFC',
    pain:
      'A model arrives that is supposed to meet the client’s information requirements, and nobody can say whether it does without specialist software. Quantities in the model may not match its geometry.',
    product: 'bim-check',
    tools: [
      ['ids-model-check', 'IDS model check', 'Check an IFC model against a buildingSMART IDS file; export failures as BCF, CSV or JSON.'],
      ['ifc-quantity-takeoff', 'IFC quantity takeoff', 'A bill of quantities from an IFC model, volumes recomputed from the geometry.'],
    ],
  },
];

/** Market facts, each with the source it came from. Nothing here unsourced. */
export const FACTS = [
  {
    text: 'Specialty-trade contractors include more than 1.9 million independent contractors, 79% of specialty-trade establishments (NAHB analysis of Census data).',
    source: 'https://eyeonhousing.org/2025/08/most-home-builders-are-small-businesses/',
    sourceName: 'NAHB Eye on Housing, August 2025',
  },
  {
    text: 'CoConstruct, used by many remodelers and custom builders, is being folded into Buildertrend; no new CoConstruct projects can be started after 31 March 2027.',
    source: 'https://coconstruct.com/migration',
    sourceName: 'CoConstruct migration page',
  },
];

/** Construction research, shown as research and never as a product. */
export const RESEARCH = [
  {
    slug: 'build-data',
    title: 'Predicting permit and build durations from open permit records',
    summary:
      'Do open permit feeds (Chicago, San Francisco, Austin, Seattle) predict how long a permit and the build behind it take better than each city’s own averages? A multi-session study with published code and results, aimed at a paper.',
  },
  {
    slug: 'buildbot-sheathing',
    title: 'Robots on the residential site: sheathing a wood-frame wall',
    summary:
      'Can a robot hang a 4x8 sheet and land every nail where the panel maker and the code want it, and which error source decides it? Simulation and analysis only: no robot has been built or tested on a site.',
  },
];

/** The venture slug a tool entry belongs to. */
export const toolSlug = (tool) => tool.split('/')[0];

/** Link to a tool entry: a venture's index (`slug/`) or a page inside it. */
export const toolHref = (toRoot, tool) => `${toRoot}${tool.includes('/') ? tool : `${tool}/`}`;

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const jsonLd = (value) =>
  JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

/** Plain-text answers, shown on the page and repeated as FAQPage data. */
export const FAQ = [
  ['Can I buy the pay-app suite today?', 'You can use it today: PayApps is open on the Free plan, one active job with no card (https://payapps.marisstella.app/?signup). Paid plans for more jobs are not on sale yet. The free pay application generator, pay application checker, retainage tracker, change order log and lien waiver log work too, with no account.'],
  ['Are the free tools really free?', 'Yes. They run in your browser on this site with no account and no card, and their code is published (source available, FSL-1.1-MIT).'],
  ['Do the free tools replace an accountant, a lawyer or a scheduler?', 'No. They help you check numbers and documents before you send or sign them. Lien rights, contract terms and retainage rules depend on your state and your contract; check with a qualified professional.'],
  ['Is the construction research a product?', 'No. It is open research with code and results you can check. It may inform products later; nothing here sells it.'],
];

/**
 * The page. `liveSlugs` (a Set of published venture slugs) filters tool links
 * so none is dead; `null` keeps them all (tests, previews).
 */
export function renderConstructionPage({
  baseUrl = '',
  toRoot = '../../',
  disclaimer = '',
  footer = '',
  liveSlugs = null,
  researchSlugs = null,
  earlyAccessUrl = '',
  shots = [],
  // The product sites this build copied in (`payapps` from payapps-site.mjs): their cards link them.
  productSites = new Set(),
} = {}) {
  // A tool is a venture slug (`pay-app-guides`) or a page inside one
  // (`pay-app-guides/retainage-tracker.html`); liveness is the venture's.
  const live = (tool) => !liveSlugs || liveSlugs.has(toolSlug(tool));
  const url = `${baseUrl}${CONSTRUCTION_PATH}`;
  const title = 'Software for construction subcontractors and small builders';
  const description =
    'Pay apps, retainage, lien waivers, change orders and takeoff for subcontractors, small GCs, remodelers and roofers. Free tools, and PayApps free on one job.';
  // Early access goes somewhere private: the edge Worker's list, or the inbox
  // by email. Before 2026-11-26 it went to the public feedback form.
  const earlyAccess = renderEarlyAccessForm({
    edgeUrl: earlyAccessUrl,
    choices: PRODUCTS.filter((p) => p.status === 'early-access' && EARLY_ACCESS_KEYS[p.id]).map((p) => [EARLY_ACCESS_KEYS[p.id], p.name]),
    mailto: EARLY_ACCESS_MAILTO,
    privacyHref: `${toRoot}privacy/`,
  });
  const byId = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));
  const toolName = new Map(PROBLEMS.flatMap((p) => p.tools.map(([slug, name]) => [slug, name])));
  // Real stills of the free tools (showcase/capture.mjs, already filtered to
  // published tools by loadShowcase), keyed by venture slug.
  const still = new Map(shots.filter((s) => s && s.slug && s.file && live(s.slug)).map((s) => [s.slug, s]));
  // The close crop (600 x 375, text about 1.8x larger than the full still) when
  // there is one, with its 1,200 px twin for 2x and 3x screens.
  const figure = (shot, cls, lazy, sizes) => {
    const at = (file) => escapeHtml(`${toRoot}showcase/${file}`);
    const img = shot.hero
      ? `src="${at(shot.hero)}"${shot.heroWide ? ` srcset="${at(shot.hero)} 600w, ${at(shot.heroWide)} 1200w" sizes="${sizes}"` : ''} width="600" height="375"`
      : `src="${at(shot.file)}" width="960" height="600"`;
    return `
        <figure class="${cls}">
          <a href="${escapeHtml(toolHref(toRoot, shot.slug))}"><img ${img} alt="${escapeHtml(`${toolName.get(shot.slug) || shot.slug} with its worked example loaded: ${shot.caption}`)}" decoding="async"${lazy ? ' loading="lazy"' : ''}></a>
          <figcaption>${escapeHtml(shot.caption)}. The free <a href="${escapeHtml(toolHref(toRoot, shot.slug))}">${escapeHtml(toolName.get(shot.slug) || shot.slug)}</a>, with its example loaded.</figcaption>
        </figure>`;
  };
  const toolLink = (slug) => `<a href="${escapeHtml(toolHref(toRoot, slug))}">${escapeHtml(toolName.get(slug) || slug)}</a>`;
  // The hero's first action is the open product, not the waitlist: a visitor
  // who reads "PayApps is open" should find the way in before any form.
  const openProduct = PRODUCTS.find((p) => p.status === 'open-free' && p.appUrl);
  const firstFree = openProduct?.freeToday.find(live);
  const heroCta = openProduct ? `
      <div class="ic-hero-cta">
        <a class="ic-start ic-start-lg" href="${escapeHtml(openProduct.appUrl)}">Start free in PayApps</a>
        <span class="ic-hero-alt">One active job, no card.${firstFree ? ` Or try the ${toolLink(firstFree)} with no account.` : ''}</span>
      </div>` : '';
  const waitlist = PRODUCTS.filter((p) => p.status === 'early-access' && EARLY_ACCESS_KEYS[p.id]);
  const leadShot = still.get(byId['pay-apps'].freeToday.find((slug) => still.has(slug)));

  const problemHtml = PROBLEMS.map((p) => {
    const tools = p.tools.filter(([slug]) => live(slug));
    const product = byId[p.product];
    return `
      <section class="ic-problem" id="${escapeHtml(p.id)}">
        <h3>${escapeHtml(p.title)}</h3>
        <p class="ic-who">${escapeHtml(p.who)}</p>
        <p>${escapeHtml(p.pain)}</p>
        <p class="ic-answer"><strong>${product.appUrl ? 'Use it now' : 'Being built'}:</strong> <a href="#product-${escapeHtml(product.id)}">${escapeHtml(product.name)}</a> <span class="ic-status ic-${escapeHtml(product.status)}">${escapeHtml(STATUS_LABELS[product.status])}</span></p>${tools.length ? `
        <p class="ic-free"><strong>Free today:</strong></p>
        <ul class="ic-tools">${tools.map(([slug, name, what]) => `
          <li><a href="${escapeHtml(toolHref(toRoot, slug))}">${escapeHtml(name)}</a>: ${escapeHtml(what)}</li>`).join('')}
        </ul>` : ''}
      </section>`;
  }).join('');

  const productHtml = PRODUCTS.map((p) => {
    const free = p.freeToday.filter(live);
    const shot = free.map((slug) => still.get(slug)).find(Boolean);
    return `
      <article class="ic-product" id="product-${escapeHtml(p.id)}">
        <h3>${escapeHtml(p.name)}</h3>
        <p><span class="ic-status ic-${escapeHtml(p.status)}">${escapeHtml(STATUS_LABELS[p.status])}</span></p>
        <p class="ic-who">${escapeHtml(p.for)}</p>
        <p>${escapeHtml(p.summary)}</p>${p.included?.length ? `
        <p class="ic-included">On the Free plan: ${escapeHtml(p.included.join(', '))}.</p>` : ''}${p.paidOnly?.length ? `
        <p class="ic-planned">In the paid plans, not on sale yet: ${escapeHtml(p.paidOnly.join(', '))}.</p>` : ''}${p.appUrl ? `
        <p><a class="ic-start" href="${escapeHtml(p.appUrl)}">Start free in PayApps</a> (no card)</p>` : ''}${p.site && productSites.has(p.site) ? `
        <p><a href="${escapeHtml(`${toRoot}${p.site}/`)}">${escapeHtml(p.siteLabel || 'PayApps features and pricing')}</a></p>` : ''}${p.built?.length ? `
        <p class="ic-built">Built, in testing (not open yet): ${escapeHtml(p.built.join(', '))}.</p>` : ''}${p.planned.length ? `
        <p class="ic-planned">Planned: ${escapeHtml(p.planned.join(', '))}.</p>` : ''}${openProduct && p.status === 'early-access' && EARLY_ACCESS_KEYS[p.id] ? `
        <p><a href="#early-access">Ask for early access</a></p>` : ''}${free.length ? `
        <p class="ic-free">Try the free version of part of it now: ${free.map(toolLink).join(', ')}.</p>` : ''}${shot && shot !== leadShot ? figure(shot, 'ic-still', true, '(max-width: 640px) calc(100vw - 66px), 440px') : ''}
      </article>`;
  }).join('');

  const shownResearch = RESEARCH.filter((r) => !researchSlugs || researchSlugs.has(r.slug));
  const researchHtml = shownResearch.map((r) => `
        <li><a href="${escapeHtml(`${toRoot}research/${r.slug}/`)}">${escapeHtml(r.title)}</a>: ${escapeHtml(r.summary)}</li>`).join('');

  const factsHtml = FACTS.map((f) => `
        <li>${escapeHtml(f.text)} <span class="ic-src">Source: <a href="${escapeHtml(f.source)}" rel="noopener">${escapeHtml(f.sourceName)}</a>.</span></li>`).join('');

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
  const social = baseUrl
    ? `<link rel="canonical" href="${escapeHtml(url)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(url)}">
<meta property="og:image" content="${escapeHtml(`${baseUrl}social-card.png`)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:description" content="${escapeHtml(description)}">
`
    : '';

  return withSiteHeader(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
${social}<script type="application/ld+json">${jsonLd(ld)}</script>
<style>
:root{--ic-ink:var(--pfs-ink,#1d2530);--ic-muted:var(--pfs-muted,#4a5666);--ic-line:var(--pfs-line,#d3dce6);--ic-accent:var(--pfs-accent,#1f4e8c);--ic-panel:var(--pfs-panel,#fff);--ic-bg:#f6f7f9;--ic-amber:#8a5300;--ic-amber-bg:#fff3df;--ic-green:#1d6b35;--ic-green-bg:#e3f4e8}
@media (prefers-color-scheme:dark){:root{--ic-bg:#12171d;--ic-amber:#f5c37a;--ic-amber-bg:#3a2a12;--ic-green:#8fdca6;--ic-green-bg:#173322}}
body{margin:0;background:var(--ic-bg);color:var(--ic-ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.ic-wrap{max-width:960px;margin:0 auto;padding:24px 16px 48px}
.ic-wrap h1{font-size:clamp(1.6rem,4vw,2.3rem);line-height:1.2;margin:.2em 0 .4em}
.ic-wrap h2{margin-top:2em;font-size:1.35rem}
.ic-wrap h3{margin:.2em 0 .3em;font-size:1.1rem}
.ic-lede{font-size:1.1rem;color:var(--ic-muted);max-width:44em}
.ic-note{border-left:4px solid var(--ic-amber);background:var(--ic-amber-bg);padding:10px 14px;border-radius:4px}
.ic-grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))}
.ic-problem,.ic-product{background:var(--ic-panel);border:1px solid var(--ic-line);border-radius:8px;padding:14px 16px}
.ic-who{color:var(--ic-muted);font-size:.93rem;margin:0 0 .5em}
.ic-status{display:inline-block;font-size:.8rem;font-weight:600;padding:2px 8px;border-radius:999px;background:var(--ic-amber-bg);color:var(--ic-amber)}
.ic-status.ic-open-free{background:var(--ic-green-bg);color:var(--ic-green)}
.ic-wrap a.ic-start{display:inline-block;background:var(--ic-accent);color:#fff;padding:8px 14px;border-radius:6px;text-decoration:none;font-weight:600}
.ic-wrap a.ic-start:hover{filter:brightness(1.1)}
.ic-wrap a.ic-start:focus-visible{outline:3px solid var(--ic-accent);outline-offset:2px}
.ic-wrap a.ic-start-lg{padding:12px 20px;font-size:1.05rem}
@media (prefers-color-scheme:dark){.ic-wrap a.ic-start{color:#0b1622}}
.ic-hero-cta{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;margin:18px 0 4px}
.ic-hero-alt{color:var(--ic-muted)}
.ic-tools{padding-left:1.2em;margin:.3em 0 0}
.ic-tools li{margin:.25em 0}
.ic-free{margin-bottom:0}
.ic-src{color:var(--ic-muted);font-size:.9rem}
.ic-cta a{display:inline-block;background:var(--ic-accent);color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:600}
@media (prefers-color-scheme:dark){.ic-wrap .ic-cta a{color:#0b1622}}
.ic-wrap a{overflow-wrap:anywhere;color:var(--ic-accent)}
.ic-wrap .ic-cta a{color:#fff}
.ic-still{margin:14px 0 0}
.ic-still img{display:block;width:100%;height:auto;border:1px solid var(--ic-line);border-radius:8px;background:#fff}
.ic-still figcaption{color:var(--ic-muted);font-size:.9rem;margin-top:6px}
.ic-lead-still{max-width:720px;margin:24px 0 8px}
.ic-wrap{--ea-panel:var(--ic-panel);--ea-line:var(--ic-line);--ea-muted:var(--ic-muted);--ea-accent:var(--ic-accent)}${EARLY_ACCESS_CSS}
.ic-lead-still img{box-shadow:0 6px 24px rgba(20,30,45,.12)}
.ic-faq dt{font-weight:600;margin-top:1em}
.ic-faq dd{margin:.3em 0 0}
</style>
</head>
<body>
  <div class="ic-wrap">
    <main>
      <h1>${escapeHtml(title)}</h1>
      <p class="ic-lede">For specialty subcontractors, small general contractors, remodelers, roofers, framers, estimators and schedulers: software for the paperwork that decides whether a job gets paid on time.</p>
      <p class="ic-note"><strong>PayApps, the pay-app suite, is open</strong> on its Free plan: one active job, no card. Its paid plans, and the other products on this page, are <strong>in development</strong>; none is on sale yet. The free tools linked below work today, in your browser, with no account.</p>
${heroCta}${openProduct ? '' : `
      ${earlyAccess}`}${leadShot ? figure(leadShot, 'ic-still ic-lead-still', false, '(max-width: 752px) calc(100vw - 32px), 720px') : ''}

      <h2>The jobs that eat the week</h2>
      <div class="ic-grid">${problemHtml}
      </div>

      <h2>What is being built</h2>
      <p>One contractor suite, started from its sharpest job, monthly pay apps, and grown job by job. Each product below shows its real status.</p>
      <div class="ic-grid">${productHtml}
      </div>
${openProduct && waitlist.length ? `
      <h2 id="early-access">Early access: ${escapeHtml(waitlist.map((p) => p.name).join(', '))}</h2>
      <p>Not open yet. Leave a work email and we write once when it opens.</p>
      ${earlyAccess}
` : ''}
      <h2>Why construction</h2>
      <ul>${factsHtml}
      </ul>
${shownResearch.length ? `
      <h2>Construction research</h2>
      <p>Open research, not products: questions studied over many sessions with the code and data published so anyone can check them. Produced with AI assistance.</p>
      <ul>${researchHtml}
      </ul>
` : ''}
      <h2>Questions</h2>
      <dl class="ic-faq">${FAQ.map(([q, a]) => `
        <dt>${escapeHtml(q)}</dt>
        <dd>${escapeHtml(a)}</dd>`).join('')}
      </dl>
      <p class="ic-src">This page is built by <a href="${escapeHtml(`${REPO_URL}/blob/main/platform/pages/industry-construction.mjs`)}">platform/pages/industry-construction.mjs</a>; product status changes there, in the open.</p>
    </main>
    <footer>
      ${disclaimer}
      ${footer}
    </footer>
  </div>
</body>
</html>
`, { toRoot, crumbs: [{ label: 'Construction' }] });
}

/** Writes the page into `outDir`; returns its path relative to the site root. */
export async function buildConstructionPage(outDir, options = {}) {
  const dir = path.join(outDir, CONSTRUCTION_PATH);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'index.html'), renderConstructionPage(options));
  return CONSTRUCTION_PATH;
}
