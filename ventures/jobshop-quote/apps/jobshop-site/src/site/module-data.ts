// One landing page per built module of the app, each aimed at the search a shop owner or estimator
// makes for that job ("CNC quoting software", "job traveler software"). Rendered by ./modules.ts,
// routed by ./routes.ts (MODULE_ROUTES), linked from the how-it-works page.
//
// Copy rules are the site's (README.md, "Honesty rules" in pages.ts' header): say only what the
// hosted app does today, from apps/jobshop-quote/ROADMAP.md's "Done" list; every limit the ROADMAP
// names goes in `limits`; no customers, results, time saved, ratings or competitor claims. Every
// module is on every plan: plans differ by RFQs a month and seats, not by features
// (apps/jobshop-quote/docs/BILLING.md). Parts that are built but switched off in the hosted app
// (AI reading, inbound RFQ email, the live QuickBooks connection) are not given pages until they are
// on; the QuickBooks import file, which needs no connection, is on and has one.
//
// Data only, no imports from ./pages, so pages.ts can link the list without an import cycle.

export interface ModuleFaq {
  q: string;
  a: string;
}

export interface ModuleData {
  /** Short id, used in tests. */
  id: string;
  path: `/${string}`;
  /** Breadcrumb and llms.txt label. */
  label: string;
  /** Document title without the site name (routes.ts appends " · Job Shop Quote"). */
  title: string;
  /** Meta description, 70-160 characters. */
  description: string;
  h1: string;
  /** Who it is for and the job it does. No claim the bullets don't carry. */
  intro: string;
  /** What the module does in the hosted app today. */
  does: readonly string[];
  /** What it does not do yet, as the ROADMAP says. */
  limits: readonly string[];
  /** Site guides on the topic (paths on this site). */
  guides: readonly { label: string; path: `/${string}` }[];
  /** One question specific to the module; the plan and "is it new" questions are added for all. */
  faq: ModuleFaq;
  /** A still of the app (a key of SHOTS in ./pages) and its caption, where one shows this module. */
  shot?: {
    key:
      | "quoteLine"
      | "quoteLineTurned"
      | "rateCard"
      | "customerPdf"
      | "customerPage"
      | "quoteLog"
      | "winLoss"
      | "shopLoad";
    caption: string;
  };
  /** Further stills shown after the first, where one picture leaves out work the page sells. */
  moreShots?: readonly { key: "quoteLineTurned"; caption: string }[];
}

/** The day these pages were written or last checked against the ROADMAP. */
export const MODULES_DATE = "2026-11-28";

export const MODULES: readonly ModuleData[] = [
  {
    id: "quoting",
    path: "/cnc-quoting-software",
    label: "CNC quoting software",
    title: "CNC quoting software for machine shops",
    description:
      "Price machined parts from your own rate card: setup and cycle per operation, material, outside processing, minimums and quantity breaks, as a quote PDF.",
    h1: "CNC quoting software that prices from your own rate card",
    intro:
      "For the owner or estimator who quotes machined parts today in a spreadsheet or from memory. You enter your machines, materials and outside processes once; each quote line is then priced by plain arithmetic on those rates, with every figure showing the rate it used.",
    does: [
      "A rate card of machines (hourly rate, optional setup rate, default setup), materials (per lb with density and scrap, per stock piece or by the foot, with a minimum charge), finishing and outside services (per part with a lot minimum), markups on labor, material and outside work, and a line minimum",
      "Each line priced at every quantity break from setup, cycle time, material and finishing, with the rates frozen into the quote so later rate changes never move a sent price",
      "Blocking issues instead of guesses: a line missing a cycle time, a material price or a blank size says so and is not priced",
      "Import the rate card from your own spreadsheet (.xlsx or CSV, read in the browser), and download it again as one Excel workbook with a tab per kind",
      "A quote PDF on your letterhead with your logo, showing prices, dates, lead time and terms and none of the costs, rates or markups behind them",
      'Revisions (Q-1001 Rev 2) with what changed from the last one, side by side, and an optional "Changes from" section on the customer PDF',
      "A default fallout percentage, so 100 good parts at 3% start 104 without typing it on each line",
    ],
    limits: [
      "Reading RFQ emails and PDF drawings with AI is built but not switched on in the hosted app yet; until it is, labelled lines and parts tables are read by fixed rules and you enter the rest",
      "Setup and cycle times are yours to enter, or suggested from STEP and DXF measurements at the rates you set; nothing is assumed",
      "No ERP connection is on yet; the quote is a PDF you download or email",
    ],
    guides: [
      { label: "How to quote a CNC machining job", path: "/how-to-quote-cnc-machining" },
      { label: "How to quote CNC turning and lathe parts", path: "/how-to-quote-cnc-turning" },
      { label: "How to quote Swiss machining", path: "/how-to-quote-swiss-machining" },
      { label: "How to quote wire EDM work", path: "/how-to-quote-wire-edm" },
      { label: "How to quote sinker EDM", path: "/how-to-quote-sinker-edm" },
      {
        label: "How to quote outside processing (heat treat, plating)",
        path: "/how-to-quote-outside-processing",
      },
      { label: "How to quote heat treating", path: "/how-to-quote-heat-treating" },
      { label: "How to quote anodizing", path: "/how-to-quote-anodizing" },
      { label: "How to quote plating", path: "/how-to-quote-plating" },
      { label: "How to quote passivation", path: "/how-to-quote-passivation" },
      { label: "How to quote black oxide", path: "/how-to-quote-black-oxide" },
      { label: "How to quote bead blasting", path: "/how-to-quote-bead-blasting" },
      { label: "How to quote chem film", path: "/how-to-quote-chem-film" },
      { label: "How to quote cylindrical grinding", path: "/how-to-quote-cylindrical-grinding" },
      { label: "How to quote deburring", path: "/how-to-quote-deburring" },
      { label: "How to quote saw cutting", path: "/how-to-quote-saw-cutting" },
      { label: "How to quote gear hobbing", path: "/how-to-quote-gear-hobbing" },
      { label: "How to quote thread rolling", path: "/how-to-quote-thread-rolling" },
      { label: "How to quote laser marking", path: "/how-to-quote-laser-marking" },
      { label: "How to quote broaching", path: "/how-to-quote-broaching" },
      { label: "How to quote honing", path: "/how-to-quote-honing" },
      { label: "How to quote gun drilling", path: "/how-to-quote-gun-drilling" },
      { label: "How to quote titanium machining", path: "/how-to-quote-titanium-machining" },
      { label: "How to quote small-hole EDM", path: "/how-to-quote-small-hole-edm" },
      {
        label: "How to quote stainless steel machining",
        path: "/how-to-quote-stainless-steel-machining",
      },
      { label: "How to quote brass machining", path: "/how-to-quote-brass-machining" },
      { label: "How to set quantity price breaks", path: "/quantity-price-breaks" },
      { label: "How to quote an assembly", path: "/how-to-quote-assembly" },
      { label: "How to quote a blanket order", path: "/how-to-quote-a-blanket-order" },
      { label: "How to quote tooling, fixtures and NRE", path: "/how-to-quote-tooling-and-nre" },
      {
        label: "How to quote machining castings and customer-supplied material",
        path: "/how-to-quote-castings",
      },
      { label: "How to work out a machine shop hourly rate", path: "/machine-shop-hourly-rate" },
      { label: "Machine shop markup and margin", path: "/machine-shop-markup" },
      { label: "Machine shop quote template (free CSV)", path: "/machine-shop-quote-template" },
      { label: "Machine shop quoting software compared", path: "/compare" },
    ],
    faq: {
      q: "Where do the prices come from?",
      a: "Only from your rate card. The same inputs always give the same price, every line lists the rates it used, and a value the app cannot work out stops the line instead of being guessed.",
    },
    shot: {
      key: "quoteLine",
      caption:
        "A priced line on a made-up bracket: one operation and a finish, every quantity break worked out, and the rate behind each figure listed under the table.",
    },
    moreShots: [
      {
        key: "quoteLineTurned",
        caption:
          "A turned part on the same rate card: a round bar blank bought by the foot, with parts per bar and whole bars charged, one operation on the lathe at the lathe's own rate, and three quantity breaks. Made-up shop and part.",
      },
    ],
  },
  {
    id: "sheet-metal",
    path: "/sheet-metal-quoting-software",
    label: "Sheet metal quoting software",
    title: "Sheet metal and laser cutting quoting software",
    description:
      "Quote laser, waterjet and plasma parts from the DXF: cut length and pierces at your own cut speeds, bends, parts per sheet from the nest, and the finish.",
    h1: "Sheet metal quoting from the DXF flat pattern",
    intro:
      "For fabrication shops that quote laser-cut, waterjet or plasma parts and press-brake work. Upload the customer's DXF and the quote line starts with the cut, pierce and bend times at your own speeds, and the sheets the order needs from a nest of the flat pattern.",
    does: [
      "Cut length, pierces and bend lines measured from an ASCII DXF flat pattern, each with a confidence and flag shown on the RFQ",
      '"Cut from DXF" and "Bend from DXF" operations pre-filled at the machine\'s cut speed, pierce seconds and seconds per bend',
      "Cut speeds per material and thickness from your own cut chart, typed in or imported from a CSV, so a 0.5 in A36 part is timed at that gauge's speed",
      "The blank from the flat size and the material row's sheet thickness, and parts per sheet from a rectangular nest on the row's sheet width, length and gap",
      "The nest drawn to scale under the line's parts per sheet, so you can check the count against your nesting program before the quote goes out, with one click to put the nest's count back after you change it",
      "The same rate card, quantity breaks, finishing and quote PDF as machined parts",
    ],
    limits: [
      "Nesting is rectangular: L-shapes and other odd outlines are not nested by their true shape yet",
      "A DXF whose outline or holes read with low confidence, or whose bend lines are only dashed, gets no suggestion; you enter the times",
      "No cut speeds are assumed: with none on your card for the material, the machine's default speed applies, and with none at all nothing is suggested",
    ],
    guides: [
      { label: "How to quote sheet metal and laser cut parts", path: "/how-to-quote-sheet-metal" },
      { label: "How to quote laser cutting", path: "/how-to-quote-laser-cutting" },
      { label: "How to quote welding and fabrication jobs", path: "/how-to-quote-welding" },
      { label: "How to quote powder coating", path: "/how-to-quote-powder-coating" },
      { label: "How to quote tube bending", path: "/how-to-quote-tube-bending" },
      { label: "How to quote plate rolling", path: "/how-to-quote-plate-rolling" },
      { label: "How to quote metal stamping", path: "/how-to-quote-metal-stamping" },
      {
        label: "How to quote hardware insertion and kitting",
        path: "/how-to-quote-hardware-insertion",
      },
      { label: "How to quote waterjet cutting", path: "/how-to-quote-waterjet-cutting" },
      { label: "How to quote plasma cutting", path: "/how-to-quote-plasma-cutting" },
      { label: "How to quote CNC routing", path: "/how-to-quote-cnc-routing" },
      { label: "How to quote 5-axis machining", path: "/how-to-quote-5-axis-machining" },
      { label: "How to work out a machine shop hourly rate", path: "/machine-shop-hourly-rate" },
    ],
    faq: {
      q: "Does it need my cut chart?",
      a: "It needs the speeds you cut at. Enter a default per machine, or a speed per material and thickness, typed in or imported from the cut chart as a CSV; the quote line names which speed it used.",
    },
  },
  {
    id: "cad",
    path: "/step-file-quoting",
    label: "Quoting from STEP files",
    title: "Quote machined parts from STEP files",
    description:
      "Upload a STEP file: the size of the solid sets the blank, and its holes pre-fill drilling, tapping and peck time at your own feeds and seconds per hole.",
    h1: "Quote from the customer's STEP file",
    intro:
      "For machine shops that get 3D models with their RFQs. The app measures the solid and turns what it finds into suggested operations at the rates you set, each labelled with how it was worked out, for the estimator to accept or change.",
    does: [
      "STEP solids measured for size, volume and holes; IGES solids for size and holes; STL meshes for size and volume",
      'The solid\'s bounding box pre-fills the blank, and with one machine that has a measured removal rate, a "Rough from CAD" operation',
      "Hole locations pre-fill \"Drill from CAD\" at the machine's seconds per hole plus each hole's depth at its drill feed, with counterbores counted once and bores over 1 in left out",
      "Drill feeds by material, and peck time for holes deeper than 3×D at the machine's peck depth and seconds per peck",
      'Tapping: the estimator ticks which hole sizes are threaded and the quote adds "Tap from CAD" at the machine\'s seconds per tapped hole',
    ],
    limits: [
      "Native SolidWorks and other proprietary CAD files are stored but not measured",
      "One time per tapped hole: tap size and pitch are not timed separately yet",
      "Only roughing, drilling, tapping and pecking are timed from the model; enter the other operations' times yourself",
    ],
    guides: [
      { label: "How to quote a CNC machining job", path: "/how-to-quote-cnc-machining" },
      { label: "How to work out a machine shop hourly rate", path: "/machine-shop-hourly-rate" },
    ],
    faq: {
      q: "Does it write CAM toolpaths?",
      a: "No. It measures the model for quoting: the blank, roughing from a removal rate you measured, and drilling, tapping and pecking from the holes. It does not program the part.",
    },
  },
  {
    id: "repeat-parts",
    path: "/repeat-part-quoting",
    label: "Repeat parts and routings",
    title: "Quoting repeat parts and saved routings",
    description:
      "See every earlier quote of a part number, start a repeat from the last won quote's inputs at today's rates, and reuse saved routings by part family.",
    h1: "Repeat parts quoted from what you quoted before",
    intro:
      "Most job shops quote the same part numbers again and again. The app shows what you quoted a part at before, what won and what lost, and lets you start the new quote from the last won one, priced from today's rate card.",
    does: [
      '"Quoted before: N earlier quotes" on each line and on the RFQ review: quote number, customer, date, status, PO or loss reason, revision, unit price at each break, material and operations',
      "\"Use these inputs\" copies an earlier line's cost inputs onto a draft and re-prices it from today's rates",
      '"Use clocked cycle times" does the same with the cycle times the floor actually ran at on a won job: each finished, clocked operation\'s time less its quoted setup, over the parts started',
      "\"Use average of N jobs\" pools the part's last five won, clocked jobs: each operation's clocked minutes less each job's quoted setup, over all their parts started, counting only jobs that ran the same step on the same machine at the same revision",
      'An optional shop setting pre-fills each new line whose part number and revision match a won quote, labelled "Pre-filled from Q-1001"',
      "Routings: save a line's operations and finishing as a named routing with a part family, apply or append it on any line, edit it on its own page",
      "A won job built from a routing offers to save its clocked cycle times back into that routing, operation by operation, so the next part of the family starts from what the floor ran; setups stay as they are",
      "Up to three routings suggested from the line's material and description, each with the evidence it rests on from your own earlier lines",
    ],
    limits: [
      "Routings hold operations and times, never prices: a routing always prices at today's rate card",
      "Suggestions come only from your shop's own records, so a new shop has none until it has quoted",
      "Clocked cycle times take the quoted setup as right: one job's clock cannot split a long setup from slow cycles, and clocked times do not yet update saved routings",
    ],
    guides: [
      { label: "How to quote a CNC machining job", path: "/how-to-quote-cnc-machining" },
      { label: "Machine shop quote template (free CSV)", path: "/machine-shop-quote-template" },
    ],
    faq: {
      q: "Does a repeat part keep last year's price?",
      a: "No. It keeps last time's inputs (operations, times, material, blank) and prices them from today's rate card, and the earlier prices are shown beside it so you can see the difference.",
    },
  },
  {
    id: "material-prices",
    path: "/material-price-tracking",
    label: "Material price tracking",
    title: "Material price tracking for machine and fab shops",
    description:
      "Date every material price, keep its history, import a supplier's price sheet, price bar stock by the foot, and see which open quotes a price change affects.",
    h1: "Material prices with dates, history and the quotes they change",
    intro:
      "Metal prices move, and a quote priced off a stale number loses money or loses the job. The app dates every price on your rate card, keeps its history, and shows which open quotes were priced at a price the card no longer has.",
    does: [
      '"Price set N days ago" on each material, amber past the shop\'s limit (90 days by default), and a flag on draft lines that use a stale price',
      "A price history per material: who set it, when, by how much it moved, and from which supplier's price list and date",
      "A supplier's price sheet imported from a spreadsheet, with a preview of each price move and the open quotes it touches before anything is saved",
      '"Quotes this changes": every open quote priced at a price the card no longer has, filtered by how far it moved',
      "Bar, tube and extrusion priced by the foot, with cut allowance, bar length and remnant, charged in whole bars; prices per cwt and per metre kept exactly",
    ],
    limits: [
      "Nothing re-prices on its own: drafts are re-priced when the estimator presses Re-price, and sent quotes keep the price the customer saw",
      "Prices come from your rate card and your suppliers' sheets; there is no live metal price feed",
    ],
    guides: [
      { label: "How to quote a CNC machining job", path: "/how-to-quote-cnc-machining" },
      { label: "How to quote CNC turning and lathe parts", path: "/how-to-quote-cnc-turning" },
      { label: "How to quote Swiss machining", path: "/how-to-quote-swiss-machining" },
      { label: "How to quote sheet metal and laser cut parts", path: "/how-to-quote-sheet-metal" },
      { label: "Machine shop markup and margin", path: "/machine-shop-markup" },
    ],
    faq: {
      q: "Can I load my supplier's price list?",
      a: "Yes, as a spreadsheet: the Materials import reads price per lb, per piece, per foot, per cwt or per metre, keeps the supplier and the list's date in each price's history, and shows the moves before you save.",
    },
    shot: {
      key: "rateCard",
      caption:
        "The rate card's materials, each with its price, density, scrap, minimum and the date the price was set. Made-up shop.",
    },
  },
  {
    id: "acceptance",
    path: "/online-quote-acceptance",
    label: "Online quote acceptance",
    title: "Email quotes and let customers accept online",
    description:
      "Email the quote PDF from the estimator's send button with a link where the customer picks a quantity, adds a PO number and accepts or declines.",
    h1: "Quotes your customer can accept online, with a PO number",
    intro:
      "Once the estimator marks a quote sent, the app emails the exact PDF and can add a link where the customer accepts or declines without an account. An acceptance marks the quote won at the quantity they chose; a decline marks it lost with their reason.",
    does: [
      '"Email to customer" sends the PDF frozen at sending (checked against its SHA-256), From your shop, Reply-To the estimator, with the shop\'s signature',
      "The customer's link shows the quote as sent and the PDF, never rates, costs or markups; they pick one quoted quantity per part, type a name and an optional PO number and note",
      'Accepting marks the quote won at the chosen breaks\' total with the PO; declining marks it lost with "Declined online" and the reason',
      "The estimators who made or emailed the quote get the answer by email; links can be turned off at once",
    ],
    limits: [
      "One answer per quote; a quantity the quote does not carry needs a new quote",
      "No e-signature line on acceptance yet",
      "The app never sends a quote by itself: an estimator presses send",
    ],
    guides: [
      { label: "Machine shop quote template (free CSV)", path: "/machine-shop-quote-template" },
      { label: "How to quote a CNC machining job", path: "/how-to-quote-cnc-machining" },
      { label: "How to set quantity price breaks", path: "/quantity-price-breaks" },
    ],
    faq: {
      q: "Does my customer need an account?",
      a: "No. The link opens the quote as it was sent. Only a hash of the link's token is stored, and the link takes no answer past the quote's valid-until day, and stops working when you turn it off.",
    },
    shot: {
      key: "customerPage",
      caption:
        "The customer's page for a made-up quote on a phone, opened from the link with no account: the quote as sent, the PDF, and the form to pick a quantity and accept or decline.",
    },
  },
  {
    id: "follow-up",
    path: "/quote-follow-up-software",
    label: "Quote follow-up",
    title: "Quote follow-up reminders for job shops",
    description:
      "Every sent quote gets a follow-up day. A morning email lists each estimator's quotes due, and the quote log keeps every call, so no quote goes quiet.",
    h1: "Follow up on every quote you send",
    intro:
      "A quote that is never followed up is a quote half lost. Sending a quote sets its first follow-up day; the quote log and a morning email tell each estimator which quotes are due, and every call or email is logged on the quote.",
    does: [
      "A first follow-up day set when the quote is sent, a number of days after sending that the shop chooses (3 by default; a weekend moves to Monday)",
      'A "Follow up" card on the quote log: quotes due today, longest overdue first, with contact, total, sent day, valid-until, estimator and the last note',
      '"Log follow-up" records what happened and the next day: in 1 to 14 days, a date, or no more follow-ups',
      '"Email a follow-up" drafts a short note to the customer from the quote; you edit it and send it as a reply in the quote email\'s thread, with the PDF again if you like, and it is logged with the next day',
      "Shop follow-up templates on the rate card, one for the first follow-up email and one for the second and later ones, with the contact, quote number, sent day and estimator filled in, so every follow-up starts in the shop's own words; an admin can save an edited follow-up as the template, and both templates and the email signature travel in the rate card's settings spreadsheet",
      "One email each morning to each estimator listing their own quotes due, and another listing quotes that expire today or tomorrow",
      "Quotes expire the day after their valid-until day, and Revise starts the next revision",
      "The Win/loss page shows the win rate by how many follow-ups were logged before the decision, and the median days from sending to a win and to a loss",
    ],
    limits: [
      "Nothing goes to a customer on its own: a follow-up email is sent only when an estimator clicks Send",
      "Each member can turn the reminder emails off for themselves",
    ],
    guides: [
      { label: "Machine shop quote template (free CSV)", path: "/machine-shop-quote-template" },
      { label: "Machine shop quoting software compared", path: "/compare" },
    ],
    faq: {
      q: "Which quotes come up for follow-up?",
      a: "Sent quotes whose follow-up day has come. Won, lost, expired and replaced quotes never do, and a quote the expiry email already names is left out of the follow-up email.",
    },
    shot: {
      key: "quoteLog",
      caption:
        "The quote log for a made-up shop: open quotes, win rate, the follow-up card with what is coming up, and each quote with its status.",
    },
  },
  {
    id: "win-loss",
    path: "/quote-win-rate-tracking",
    label: "Win/loss tracking",
    title: "Quote win rate and win/loss tracking for job shops",
    description:
      "See your win rate by customer, material, machine, markup, estimator, routing and month, the reasons you lose, and the unit prices you won and lost at.",
    h1: "Your quote win rate, and where you win and lose",
    intro:
      "Mark each quote won (with the PO) or lost (with the reason), or let the customer's online answer do it, and the Win/loss page shows where your prices win, where they lose, and at what price.",
    does: [
      "Win rate and won value by customer, material, machine and markup band, over 90 days, 12 months or all time",
      "Win rate by month and by estimator, by the routing a line was built from, and by part family",
      "The cost-weighted markup of won against lost quotes, and lost reasons tallied",
      "Win rate by how many follow-ups were logged before the decision, and the median days from sending to a win and to a loss",
      "\"What price did we win at\": each part's won and lost quotes with every quantity break's unit price",
      "A CSV download of the report",
      "A Customers page: every company you have quoted on one list, with its quotes, open and won value, win rate, newest contact, saved address and payment terms, searchable, editable in place and downloadable as CSV",
      'Two spellings of one customer ("Beta Inc" and "Beta Machining") merged on the Customers page, so their quotes, value and win rate count once and share one saved address; your sent quotes keep the name they went out with, and a merge can be undone',
    ],
    limits: [
      'Counted from your own decided quotes only; rows under 5 decided quotes are marked "few"',
      "Expired quotes are shown but not counted in the win rate",
    ],
    guides: [
      { label: "How to work out a machine shop hourly rate", path: "/machine-shop-hourly-rate" },
      { label: "How to quote a CNC machining job", path: "/how-to-quote-cnc-machining" },
    ],
    faq: {
      q: "How is the win rate counted?",
      a: "Won divided by won plus lost, from the quotes your shop marked won or lost (or the customer answered online). Expired quotes are listed but left out of the rate.",
    },
    shot: {
      key: "winLoss",
      caption:
        "The Win/loss page for a made-up shop: win rate, won value and markup on won and lost quotes, then the same by estimator, customer, markup band and material. Three decided quotes, so every row is marked few.",
    },
  },
  {
    id: "traveler",
    path: "/job-traveler-software",
    label: "Job travelers",
    title: "Job traveler software: travelers from won quotes",
    description:
      "Print a job traveler from a won quote: material and stock to pull, every operation with setup, cycle and run time, finishing, inspection and sign-off lines.",
    h1: "A job traveler from the quote you won",
    intro:
      "The estimate already holds the routing, so the floor's copy should not be typed again. Once a quote is won, the app prints a traveler per part from the quote's own operations, with no prices on it.",
    does: [
      "One sheet per part: customer, quote, PO, work order number and due date; quantity ordered and parts to start at the line's fallout",
      "A work order number given when the quote is won: the next in your own series (a prefix such as WO- or 26-, counting from the number you set, 1001 if you set none), or the one you type from your own system; the packing slip and shop load carry it too",
      "The material, its stock description, the blank and the stock pieces or bars to pull, with a cut list for bar stock",
      "Every operation numbered 10, 20, 30 in the estimate's order with its work center, setup, cycle per part and run time",
      "Finishing and outside services after them, final inspection, a sign-off line per step and a heat/lot box",
      "The quantity from the PO you type, or the break the customer accepted online; a multi-break line with neither is refused, never guessed",
      "A QR code beside each operation: scanned with a phone's camera as the step is signed off, it opens the job and marks the part done through that operation, so shop load stops booking machine time for it",
      "A time clock per operation on the same page: start the clock when the setup begins and stop it when the operation ends (starting another stops the one running), and the won quote shows each operation's clocked hours beside the hours it was quoted at, with the percent over or under; the next quote of the same part can start from the clocked cycle times",
    ],
    limits: [
      "A traveler is a PDF to print: there is no job status beyond operations done and the time clocked on each operation, and the clock does not feed payroll",
      "A code records whole operations, not parts finished partway through a run, and recording needs an estimator's sign-in on the phone",
      "Won quotes only",
    ],
    guides: [
      { label: "How to quote a CNC machining job", path: "/how-to-quote-cnc-machining" },
      { label: "How to quote welding and fabrication jobs", path: "/how-to-quote-welding" },
    ],
    faq: {
      q: "Do prices show on the traveler?",
      a: "No. It carries quantities, material, operations and times only; no price, rate or markup appears on it.",
    },
  },
  {
    id: "certificate-of-conformance",
    path: "/certificate-of-conformance-software",
    label: "Packing slips and certificates of conformance",
    title: "Certificate of conformance software for machine shops",
    description:
      "Print a packing slip and a certificate of conformance for a machine shop order: part, revision, quantity shipped, material, outside processing and heat/lot.",
    h1: "A packing slip and certificate of conformance from the quote you won",
    intro:
      "Many machined-part POs ask for a certificate of conformance in the box, and the quote already holds the part numbers, revisions, material and outside processing it lists. On a won quote, the app prints the packing slip and the certificate together, with no prices, for your quality person to sign.",
    does: [
      "A packing slip: your shop's name and address, the customer, PO, quote and ship date, the ship-to address, and per part the quantity ordered and shipped, with partial shipments marked",
      "Each customer's bill-to and ship-to address saved once on any quote to them, or on the Customers page: the slip ships to the saved ship-to (or the bill-to) unless you type another, and the bill-to prints under the customer on the quote PDF",
      "Up to 10 ship-to addresses per customer (a second plant, a receiving dock, the plater you drop-ship to): the first is the default and the packing slip has a Deliver to list for the others",
      "A certificate of conformance: per part the revision, quantity shipped, material (or customer-supplied), outside processing by name and the heat or lot number you enter",
      "A conformance statement to the PO, drawings and revisions over a blank signature line, with the signer's name and title if you type them",
      "Quantities from the job's saved PO quantities, the break the customer accepted online, or the line's only break; a partial shipment is typed per part, and a multi-break line with none of these is refused, never guessed",
      'A part with no revision on the quote prints "not given" instead of being left blank, and a blank heat/lot box prints a line to write on',
    ],
    limits: [
      "The app does not record shipments: partial shipments to date are not totalled, and a packing slip has no number of its own",
      "The certificate is your shop's statement for your signature; the app does not check the parts, keep inspection records or attach material certs",
      "Won quotes only",
    ],
    guides: [
      { label: "Job travelers from won quotes", path: "/job-traveler-software" },
      { label: "How to quote outside processing", path: "/how-to-quote-outside-processing" },
    ],
    faq: {
      q: "Who signs the certificate of conformance?",
      a: "Your shop does. The app prints the parts, revisions, quantities, material and lot numbers from the quote and what you type, under a statement that the parts conform to the PO and drawings, and leaves the signature line blank for the person who can say so.",
    },
  },
  {
    id: "first-article",
    path: "/first-article-inspection-software",
    label: "First article inspection (AS9102 Form 3)",
    title: "First article inspection software: AS9102 Form 3",
    description:
      "Draft the AS9102 Form 3 characteristic list from the drawing PDF, balloon a copy of the drawing to match, and judge each result against its limits.",
    h1: "The AS9102 characteristic list and ballooned drawing, drafted from the PDF",
    intro:
      "For shops that owe a first article inspection report on aerospace and defense orders. Listing and numbering every characteristic on the drawing is the slow step, and judging a hundred rows of results by eye is the next one. The app drafts the list from the drawing's own text, balloons a copy to match, and checks each reading against its limits, for your inspector to correct and sign off.",
    does: [
      "A draft Form 3 characteristic list as a CSV from a drawing PDF with text: toleranced dimensions with their lower and upper limits, geometric tolerances, threads, surface finish, each numbered note and the material and finish lines, numbered in reading order",
      '"4X" and "2 PL" repeats listed as 4.1 to 4.4; the general tolerance block shown in the header and never applied to a bare number',
      "A ballooned copy of the drawing PDF, each balloon's number the CSV row's number, placed beside the callout from the PDF's own text; the original drawing's content is kept and the balloons are added over it",
      "A balloon placed by clicking the drawing on the inspection screen, for a dimension drawn as lines or to move one the text search placed badly; the click is saved with the row, and the ballooned PDF draws the balloon just clear of the feature with a leader line to it, so the balloon never covers what it numbers",
      "The Reference Location filled from a zoned drawing border (ASME or ISO, sheet prefixes on multi-page drawings) where the inspector entered none; a border whose letters and numbers a CAD export drew as outlines is read by OCR in your browser on request",
      "An inspection screen: per row the zone, key characteristic designator, readings, tooling and NCR number; each reading judged against the limits as it is typed, a reject without an NCR keeping the sheet incomplete, and rows the text missed added by hand",
      "Saved per drawing file, and the CSV then carries the results, a verdict and the reason for each row",
      "Several parts on one sheet when the PO asks for more than one piece measured (the first three off, one per cavity or fixture): list up to 10 serial numbers, enter a result per part on each row, and each part is judged on its own; a row rejects if any part does and names the part, the screen counts each part's accepted, rejected and open rows, each rejecting part takes its own nonconformance number (or one on the row covers every part without one), the CSV has a Results and a Nonconformance Number column per serial number, and the serial numbers fill Form 1",
      "Forms 1 and 2 drafted beside it: Form 1 from the RFQ's part, the shop name, the won quote's PO and the title block; Form 2 from each material, special process and functional test the drawing calls up, plus the part's outside-service steps from the quote (a step the drawing does not call up is added with a flag to check), with the supplier code, approval and certificate number entered and saved per row and carried into the CSV; an outside service's vendor and the customer's approval code for it are saved once on the rate card and fill the special process row on every first article",
    ],
    limits: [
      "It is a draft to check against the drawing, not a finished AS9102 report: the inspector confirms every row, and the app does not measure parts",
      "A scanned drawing with no text layer is read by OCR in your browser on request (the drawing is not sent anywhere): its rows are proposed for you to check, each with its balloon on its callout and its zone where the sheet has a zoned border, unsure reads marked. Each sheet is read upright and turned each way, so text running up or down the sheet is read too, and a sheet scanned crooked (1° to 8°) is straightened before it is read, and text along a sloped edge is read when you ask for the slower angled reads; OCR misses dimensions drawn without text, which you add and click yourself. Encrypted PDFs are refused",
      "A characteristic whose text is not found on the drawing gets no balloon rather than a guessed place until you click its spot or type its zone, and a balloon placed from the text sits beside its callout with no leader to a far-off feature unless you click that feature",
      "Forms 1 and 2 are drafts too: your supplier code and the signatures are yours to fill, the serial number is filled only from the parts you list on the inspection screen, and an outside-service step whose name is no known special process is listed for you rather than placed",
    ],
    guides: [
      {
        label: "How to quote first article inspection (AS9102)",
        path: "/how-to-quote-first-article-inspection",
      },
      { label: "Machining tolerances read as zones", path: "/machining-tolerances" },
      { label: "RFQ review checklist (free CSV)", path: "/rfq-review-checklist" },
      {
        label: "Packing slips and certificates of conformance",
        path: "/certificate-of-conformance-software",
      },
    ],
    faq: {
      q: "Does it write the whole AS9102 report for me?",
      a: "No. It drafts the Form 3 characteristic list and the ballooned drawing from the drawing's text and judges the results you type against their limits; your inspector checks every row against the drawing and signs the report.",
    },
  },
  {
    id: "quickbooks-import",
    path: "/quickbooks-invoices-from-quotes",
    label: "QuickBooks invoices from quotes",
    title: "Machine shop quotes to QuickBooks invoices",
    description:
      "Turn a won quote into a QuickBooks Online import file or a QuickBooks Desktop IIF invoice: each part at its quoted break, the PO on it, no retyping.",
    h1: "Invoice a won quote in QuickBooks without retyping it",
    intro:
      "The quote already says what the customer agreed to pay, so the bookkeeper should not key it in again. On a won quote, the app writes the invoice as a CSV in the shape QuickBooks Online's own invoice import takes, or as an IIF file for QuickBooks Desktop (Pro, Premier and Enterprise).",
    does: [
      "One row per part at the quantity it was quoted at and that quantity's unit price and amount, the stored price exactly",
      "The quantity the customer accepted online, the only break, or the one you pick; a multi-break line with none of these is refused, never priced between breaks",
      'The invoice number Q1001 (Q1001-R2 for a revision), the customer, the invoice and due dates, and "Your PO ... Work order ... Per our quote ..." as the message on the invoice, so the number on the traveler and packing slip is on the bill too',
      'The due date from the customer\'s own payment terms saved on the Customers page, else "Net N" in your quote terms (the invoice date for due on receipt or COD), else 30 days, changeable before download',
      "No costs, rates, markups or operations in the file: the same facts the customer's PDF prints",
      "For QuickBooks Desktop: the same invoice as an IIF file under your own customer, item, income account and payment terms names, with its due date and the customer's saved bill-to address, balanced to the cent and saved in the Windows encoding Desktop reads",
      "Shows the bill-to the invoice will carry before you send or download it, or says that none is saved and QuickBooks will use the address it has",
      "A week of wins in one file: tick the won quotes on the quote log and download one QuickBooks Online CSV or one Desktop IIF with an invoice per quote, up to QuickBooks' 100 invoices and 1,000 lines",
      "Remembers which won quotes already went into a file, and when: the quote log leaves them unticked next week, so a customer is not invoiced twice",
      'Remembers how your books spell each customer ("Example Robotics, LLC" for the quote\'s "Example Robotics"): typed once, used in every later file, so QuickBooks does not add a duplicate customer',
    ],
    limits: [
      "A quote whose parts were quoted at several quantities, with none accepted online, needs its quantities picked on its own page before it can go in a several-quote file",
      "You upload the file in QuickBooks and match its columns there; the app records which quotes were downloaded, not whether the import went through",
      "QuickBooks Online does not take invoice imports in a company that has set up sales tax",
      "QuickBooks Desktop adds any customer, item or account name its lists lack, so a misspelt name becomes a new entry: type them as your books have them",
      "The one-click send to a connected QuickBooks company is built but not switched on in the hosted app yet",
    ],
    guides: [
      { label: "Machine shop quote template", path: "/machine-shop-quote-template" },
      { label: "How to quote a CNC machining job", path: "/how-to-quote-cnc-machining" },
    ],
    faq: {
      q: "Does it work with QuickBooks Desktop?",
      a: 'Yes. The same won quote downloads as an IIF file, which QuickBooks Desktop imports under File, Utilities, Import, IIF Files. You give the customer, item and income account as your company file names them, and the customer name is remembered for that customer\'s later files (blank means the quote\'s customer, "Machined parts" and "Sales"). Back up the company file before any IIF import: QuickBooks cannot undo one.',
    },
  },
  {
    id: "shop-load",
    path: "/machine-shop-lead-time",
    label: "Shop load and lead time",
    title: "Machine shop capacity and quoted lead times",
    description:
      "Put your open jobs on your machines, see the day each one finishes and each machine is booked until, and quote a lead time behind the backlog.",
    h1: "Quote lead times from your real shop load",
    intro:
      'A lead time typed from habit ("3 weeks ARO") is the one promise a shop most often breaks. The Shop load page puts the open jobs on the machines, and a draft quote\'s card plans each quantity break behind them.',
    does: [
      "Open jobs (won and not shipped) placed on the machines by due date, each operation in the estimate's order at setup plus cycle times the starts",
      "Each machine's hours a day, Monday to Friday, set by an admin",
      "The time the first shift starts, so a lead time quoted at 2 pm counts only the hours left in today, not the whole day",
      "The days the shop is closed (holidays, a shutdown week), typed or started from the federal holiday list and then edited, skipped by every finish day and lead time; a promise that spans one names the days it skips",
      "Each job's finish day and \"after the due date\" when it is late; each machine's open hours and the day it is booked until",
      'On a draft quote, "Lead time from shop load" gives the day, the working days and "N weeks ARO" for every quantity break',
      "The whole quote as one order: every part at its largest break, run together so parts that share a machine wait for each other, plus the working days you type for finishing, outside services and shipping",
      "One click puts that \"N weeks ARO\" in the quote's lead time field, the one the PDF and the customer's page print",
      "A won quote's Job card saves the due date, the quantity ordered and the shipped day",
      "Operations done, recorded per part as the traveler's Op 10, 20, 30 are signed off: shop load plans only the rest, so a job half through frees its machines and the next quote's lead time moves up",
    ],
    limits: [
      "An operation under way books its quoted time less the time clocked on it, and one clocked past its quote counts nothing left and is flagged; one with a clock running now goes on its machine first, ahead of jobs due earlier, since the floor finishes what is in the machine; finishing, outside-service and shipping days count only as the number you type",
      'A machine with no hours a day or a line with no cycle time is listed as "can\'t plan" with the reason',
    ],
    guides: [
      { label: "How to price a rush job", path: "/how-to-price-a-rush-job" },
      { label: "How to work out a machine shop hourly rate", path: "/machine-shop-hourly-rate" },
      {
        label: "How to quote outside processing (heat treat, plating)",
        path: "/how-to-quote-outside-processing",
      },
      { label: "Machine shop quote template (free CSV)", path: "/machine-shop-quote-template" },
    ],
    faq: {
      q: "Is this a full scheduling system?",
      a: "No. It is a finite-capacity estimate from your quotes' own routings, good enough to quote a date. You record which operations are done on the job's card, and the floor can clock each operation from the traveler's QR code to compare actual hours with quoted ones; it does not move jobs around for you.",
    },
    shot: {
      key: "shopLoad",
      caption:
        "Shop load for a made-up shop: each machine's hours a day, open hours and the day it is booked until (a mill and a lathe, both loaded), and the three won jobs with their due dates and the day their machine work is done. The dates follow the day the screenshot was taken.",
    },
  },
  {
    id: "tolerance-check",
    path: "/drawing-tolerance-check",
    label: "Drawing tolerance check",
    title: "Tolerance check on RFQ drawings before you quote",
    description:
      "Flag the tight tolerances in an RFQ before it is priced: the band, the zone in inches and mm, ISO 2768 and ISO 286 fits read, and what to check.",
    h1: "Catch the tight tolerance before you price the part",
    intro:
      "A ±.0005 bore buried in a drawing note is the line that turns a profitable job into a scrapped one. On the RFQ review and on the quote line, the app reads each part's tolerance text and, when the tightest one is tighter than ±.005 in, says how tight it is and what to check before you put a price on it. It reads only: your estimator still sets the operations and the price.",
    does: [
      "On the RFQ review, the tightest tolerance of each part shown with its band (close, tight, precision) and its full zone in inches and millimetres, when it is tighter than ±.005 in",
      "What to check before pricing for each band: finish passes and gauging, or grinding, honing or a CMM",
      "Reads ±, +/-, +-, one-sided limits (+.002/-.000), inches, mm and µm (comma decimals too), and limit dimensions written as two sizes (.4995/.5000, 12.000-12.010 mm)",
      "ISO 2768 classes read at the size written beside them (Ø80 ISO 2768-f) from ISO 2768-1 table 1, or with no size written at each untoleranced dimension in a metric drawing PDF's text (radii and chamfers on table 2), else at the part's own sizes measured from its CAD file (the box's sides and hole diameters), naming the tightest and loosest, else at the 6-30 mm value, and ISO 286 fits written with their size (Ø40 H7, 20H7) read at that size from ISO 286-1 (IT5 to IT11, up to 500 mm), naming the range used",
      "Skips angles, threads (M6x1) and roughness grades (N7), and follows the estimator's edits to the part's text",
      'The same note on the quote line, under "Operations" where the cycle times are set',
    ],
    limits: [
      "It never changes a price: it is a note for the estimator, not a costing rule",
      "It reads the tolerance text of the RFQ's part, not the drawing's geometry, so a tolerance the text does not carry is not seen",
      "An ISO 286 fit over 500 mm is not read, and an ISO 286 fit with no size is read at the 18-30 mm zone, and the note says so",
    ],
    guides: [
      { label: "Machining tolerances read as zones", path: "/machining-tolerances" },
      { label: "How to quote surface grinding", path: "/how-to-quote-surface-grinding" },
      { label: "How to quote cylindrical grinding", path: "/how-to-quote-cylindrical-grinding" },
      { label: "RFQ review checklist (free CSV)", path: "/rfq-review-checklist" },
      { label: "How to quote a CNC machining job", path: "/how-to-quote-cnc-machining" },
      {
        label: "How to estimate CNC machining time",
        path: "/how-to-estimate-cnc-machining-time",
      },
    ],
    faq: {
      q: "Does the tolerance check add cost to the quote by itself?",
      a: "No. It shows the band, the zone and what to check, and leaves the operations and the price to your estimator. The app never invents a price from a tolerance.",
    },
  },
  {
    id: "rate-card-import",
    path: "/machine-shop-rate-spreadsheet",
    label: "Rate card from your spreadsheet",
    title: "Move your shop rate spreadsheet into quoting software",
    description:
      "Import your machine rates, materials, finishing, cut speeds and feeds from Excel or CSV, preview every change, and download the card as one workbook.",
    h1: "Bring your shop rates over from the spreadsheet you already keep",
    intro:
      "Most shops price from a spreadsheet of machine rates, material prices and vendor minimums, and retyping it into new software is the chore that stops a trial. The app reads that sheet in your browser, shows what each row will add or change, and writes it all or nothing. The whole card downloads again as one Excel file, so the spreadsheet stays yours.",
    does: [
      "Machines, materials and finishing ops imported from an .xlsx, a CSV or rows pasted from Excel or Google Sheets, read in the browser and never uploaded",
      'Columns found by name under a title block ("Shop rate ($/hr)", "Setup (hrs)", "Price per lb", "Lot minimum", "Lead time (weeks)"); rows matched to the card by name, updating only the columns the sheet has',
      "A preview of each row as new, updated (which fields) or made active again, then one write of every row, or nothing, with each bad row named",
      "Refuses what it cannot read for certain: a bare 0.05 for a percentage, $/kg columns, a material price that does not say per lb or per piece, a setup column with no unit",
      'Each finishing step\'s vendor and the customer\'s approval code from "Vendor" and "Supplier code" columns, carried onto the first article\'s Form 2 so nobody retypes them',
      "Cut speeds from your laser or waterjet cut chart, and removal rates and drill feeds per material, from the same kinds of sheet; metric charts converted by exact factors, each conversion shown on the row",
      'Shop settings from the same workbook, the email signature and follow-up email template included, and "Download the whole rate card as one Excel file": a tab per sheet, amounts as numbers, that imports back as "no change"',
    ],
    limits: [
      "Only an admin can import, and nothing is imported until the preview is confirmed",
      "A feed per revolution or per tooth is refused, since it needs a spindle speed the app never assumes",
      "Cut speeds, removal rates and drill feeds match machines and materials already on the card; they never create them",
    ],
    guides: [
      { label: "How to work out a machine shop hourly rate", path: "/machine-shop-hourly-rate" },
      { label: "Machining material cost", path: "/machining-material-cost" },
      { label: "Machine shop markup and margin", path: "/machine-shop-markup" },
      { label: "Machine shop quote template (free CSV)", path: "/machine-shop-quote-template" },
    ],
    faq: {
      q: "Does my spreadsheet have to be in a set layout?",
      a: "No. The import finds the header row under a title block and reads columns by their names, so most shop sheets load as they are; blank CSV templates are there if you are starting from nothing. Anything it cannot read for certain is named, row by row, before anything is saved.",
    },
    shot: {
      key: "rateCard",
      caption:
        "The rate card the import fills: each material with its price, density, scrap, minimum and the date the price was set. Made-up shop.",
    },
  },
];

export const moduleByPath = (path: string): ModuleData | undefined =>
  MODULES.find((m) => m.path === path);
