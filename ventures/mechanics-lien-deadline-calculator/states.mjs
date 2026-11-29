// One page per state (and the District of Columbia) for the mechanics lien deadline: the lien step
// and how its date counts, the earlier notice, a worked example, the statute links, the notes the
// calculator shows, and the calculator itself fixed to that state.
//
// Why: people search "kentucky mechanics lien deadline", "how long to file a lien in ohio",
// "maryland notice of intent to lien". The calculator (index.html) answers all thirty-three places
// behind one dropdown, which a search engine reads as one page about lien deadlines in general; a
// page per state can answer that search in full. Every date and sentence here comes from STATE_RULES
// and lienDeadlines in calc.mjs, the same rules PayApps carries (payapps' lien-deadline-parity test
// holds the two equal), so the pages cannot drift from the tool: `node states.mjs --check` fails when
// a page is stale, and states.test.mjs runs that check.
//
// Run: node states.mjs (writes the pages, the hub and sitemap.xml). A state added to STATE_RULES gets
// its page on the next run.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { STATE_RULES, lienDeadlines, formatDate } from "./calc.mjs";

const here = (name) => new URL(`./${name}`, import.meta.url);
export const HUB = "mechanics-lien-deadlines-by-state.html";
const PUBLISHED = "2026-11-28";
// Pages in ventures/pay-app-guides (served at ../pay-app-guides/) worth a link from a state's page.
const GUIDES = new URL("../pay-app-guides/", import.meta.url);

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const Cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const kebab = (name) => name.toLowerCase().replace(/ /g, "-");
export const slugOf = (code) => `${kebab(STATE_RULES[code].name)}-mechanics-lien-deadline.html`;
const theName = (name) => (name === "District of Columbia" ? "the District of Columbia" : name);
export const codes = () => Object.keys(STATE_RULES).sort((a, b) => STATE_RULES[a].name.localeCompare(STATE_RULES[b].name));

const days = (n) => `${n} day${n === 1 ? "" : "s"}`;
const ordinal = (n) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
const YOUR_LAST = "your last day furnishing labor or materials";
/** "within 90 days after ..." but "by the 15th day of ..." */
export const by = (text) => (text.startsWith("the ") ? `by ${text}` : `within ${text}`);

/** The lien rule in words, from the rule object (not from a computed example). */
export function lienRuleText(rule) {
  switch (rule.type) {
    case "days_after_last": return `${days(rule.days)} after ${YOUR_LAST}`;
    case "months_after_last": return `${rule.months} months after ${YOUR_LAST}`;
    case "month_day15_from_last": return `the 15th day of the ${ordinal(rule.monthsAfter)} month after the month of ${YOUR_LAST}`;
    case "earlier_of_completion": {
      const what = rule.completionWhat ?? "completion of the project";
      const base = rule.latestOfOwn
        ? `${days(rule.completionDays)} after the later of ${what} and ${YOUR_LAST}`
        : `${days(rule.completionDays)} after ${what}`;
      return rule.noticeOfCompletionDays ? `${base}, or ${days(rule.noticeOfCompletionDays)} after the owner records a notice of completion, whichever comes first` : base;
    }
    case "earlier_of_own_and_completion": {
      const own = rule.monthEnd ? `${days(rule.days)} from the last day of the month of ${YOUR_LAST}` : `${days(rule.days)} after ${YOUR_LAST}`;
      return `${own}, or ${days(rule.completionDays)} after ${rule.completionWhat}, whichever comes first`;
    }
    default: throw new Error(`lien rule type ${rule.type}: add it to states.mjs`);
  }
}

/** The earlier notice in words, or null when the state's rule has no date here. */
export function prelimRuleText(rule) {
  switch (rule.type) {
    case "days_after_first": return `within ${days(rule.days)} after your first day furnishing labor or materials`;
    case "days_after_last": return `within ${days(rule.days)} after ${YOUR_LAST}`;
    case "days_before_lien": return `by ${days(rule.days)} before the lien deadline`;
    case "month_day15": return `by the 15th day of the ${ordinal(rule.monthsAfter)} month after each month of unpaid work`;
    case "not_required":
    case "not_modeled": return null;
    default: throw new Error(`notice rule type ${rule.type}: add it to states.mjs`);
  }
}

const TIER_WORDS = { first: "hired by the general contractor", second: "hired by a subcontractor, or supplying one" };
const lienRules = (info) => (info.lienByProject ? Object.entries(info.lienByProject) : [["any", info.lien]]);
function prelimRules(info) {
  if (info.prelimByTierProject) return Object.entries(info.prelimByTierProject).flatMap(([t, by]) => Object.entries(by).map(([p, r]) => [`${TIER_WORDS[t]}, ${p}`, r]));
  if (info.prelimByTier) return Object.entries(info.prelimByTier).map(([t, r]) => [TIER_WORDS[t], r]);
  if (info.prelimByProject) return Object.entries(info.prelimByProject).map(([p, r]) => [p, r]);
  return [["any", info.prelim]];
}

/** What the page's calculator asks for in this state. */
export function fieldsOf(code) {
  const info = STATE_RULES[code];
  const types = lienRules(info).map(([, r]) => r.type);
  return {
    projectType: Boolean(info.lienByProject || info.prelimByProject || info.prelimByTierProject),
    tier: Boolean(info.prelimByTier || info.prelimByTierProject),
    completion: types.some((t) => t === "earlier_of_completion" || t === "earlier_of_own_and_completion"),
    noc: lienRules(info).some(([, r]) => r.type === "earlier_of_completion" && r.noticeOfCompletionDays),
  };
}

// The worked example every page computes at build time: a subcontractor hired by the general
// contractor on a commercial job, first on site 2 March 2026, last on 12 June 2026.
export const EXAMPLE = { firstFurnishing: "2026-03-02", lastFurnishing: "2026-06-12", projectType: "commercial", tier: "first" };

function exampleText(code) {
  const info = STATE_RULES[code];
  const r = lienDeadlines({ state: code, ...EXAMPLE });
  const lien = r.lien;
  const parts = [];
  parts.push(`A subcontractor hired by the general contractor on a commercial job in ${theName(info.name)} first furnished labor on ${formatDate(new Date("2026-03-02T00:00:00Z"))} and last on ${formatDate(new Date("2026-06-12T00:00:00Z"))}.`);
  if (r.noticeSchedule && r.noticeSchedule.length > 1) {
    parts.push(`Each month of unpaid work has its own ${info.prelimLabel}: the first, for ${r.noticeSchedule[0].workMonth}, by ${formatDate(r.noticeSchedule[0].safeDate)}, and the last, for ${r.noticeSchedule.at(-1).workMonth}, by ${formatDate(r.noticeSchedule.at(-1).safeDate)}.`);
  } else if (r.prelim) {
    parts.push(`The ${info.prelimLabel} is due by ${formatDate(r.prelim.safeDate)}${r.prelim.safeDate.getTime() !== r.prelim.date.getTime() ? ` (the statute's date, ${formatDate(r.prelim.date)}, falls on a weekend or federal holiday)` : ""}.`);
  }
  const usedLast = lien.usedLastFurnishingAsCompletion ? ", counting from the last day on site because no completion date is entered (the cautious reading)" : "";
  parts.push(`The deadline to ${info.lienLabel} is ${formatDate(lien.safeDate)}${lien.safeDate.getTime() !== lien.date.getTime() ? ` (the statute's date, ${formatDate(lien.date)}, falls on a weekend or federal holiday, so the business day before is shown)` : ""}${usedLast}.`);
  return { text: parts.join(" "), lienOn: formatDate(lien.safeDate) };
}

function guideLinks(code) {
  const name = kebab(STATE_RULES[code].name);
  const out = [];
  for (const [file, label] of [
    [`${name}-preliminary-notice.html`, `${STATE_RULES[code].name} preliminary notice guide`],
    [`${name}-lien-waiver-forms.html`, `${STATE_RULES[code].name} lien waiver forms`],
    [`${name}-payment-bond-claims.html`, `${STATE_RULES[code].name} bond claims on public jobs`],
    [`${name}-public-job-lien-on-funds.html`, `${STATE_RULES[code].name} public job lien on funds`],
  ]) {
    if (existsSync(new URL(file, GUIDES))) out.push(`<a href="../pay-app-guides/${file}">${esc(label)}</a>`);
  }
  return out;
}

function faqOf(code) {
  const info = STATE_RULES[code];
  const where = theName(info.name);
  const lien = lienRules(info);
  const lienAnswer = lien.length > 1
    ? lien.map(([p, r]) => `${p === lien[0][0] ? "On" : "on"} ${p} work, ${info.lienLabel} ${by(lienRuleText(r))}`).join("; ")
    : `As a subcontractor or supplier, you have to ${info.lienLabel} ${by(lienRuleText(lien[0][1]))}`;
  const pre = prelimRules(info);
  const preTexts = pre.map(([who, r]) => [who, r, prelimRuleText(r)]);
  let preAnswer;
  if (preTexts.every(([, , t]) => t === null)) {
    preAnswer = pre[0][1].reason;
  } else if (preTexts.length === 1) {
    preAnswer = `Yes: the ${info.prelimLabel}, ${preTexts[0][2]}.${info.prelimExtra ? ` ${info.prelimExtra}` : ""}`;
  } else {
    preAnswer = preTexts.map(([who, r, t]) => `${Cap(who)}: ${t ? `the ${info.prelimLabel}, ${t}.` : r.reason}`).join(" ");
    if (info.prelimExtra) preAnswer += ` ${info.prelimExtra}`;
  }
  return [
    [`How long do I have to file a mechanics lien in ${where}?`, `${lienAnswer} (${info.citation}). ${info.lienExtra ?? ""}`.trim()],
    [`Do I need to send a notice before filing a lien in ${where}?`, preAnswer],
  ];
}

const STYLE = `  <style>
    :root { font: 16px system-ui, sans-serif; color: #1b1f2a; background: #f2f4f7; }
    body { max-width: 1000px; margin: auto; padding: 28px 16px; }
    a { color: #2a6b8e; }
    h1 { font-size: clamp(1.7rem, 4.6vw, 2.6rem); line-height: 1.1; margin: 0 0 14px; color: #1f4a5d; }
    h2 { font-size: 1.15rem; margin: 0 0 10px; color: #1f4a5d; }
    h3 { font-size: 1rem; margin: 18px 0 4px; }
    p, li { line-height: 1.55; }
    .note, footer { font-size: .86rem; color: #4c5a68; }
    .card { background: #fff; border: 1px solid #d9dfe6; border-radius: 14px; padding: 22px; box-shadow: 0 8px 24px #1f4a5d10; margin: 18px 0; }
    label { display: block; font-weight: 600; margin: 12px 0 4px; }
    input, select { width: 100%; box-sizing: border-box; padding: 9px 10px; border: 1px solid #adc3cc; border-radius: 7px; font: 16px system-ui, sans-serif; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
    button { border: 0; border-radius: 8px; padding: 11px 15px; background: #2a6b8e; color: #fff; font-weight: 700; cursor: pointer; margin: 14px 8px 0 0; }
    button.secondary { background: #e4edf1; color: #1f4a5d; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #ece7f2; vertical-align: top; }
    th { font-size: .8rem; text-transform: uppercase; letter-spacing: .03em; color: #4c5a68; }
    .finding { border-bottom: 1px solid #ece7f2; padding: 12px 0; }
    .finding:last-child { border-bottom: 0; }
    .finding h3 { margin: 0 0 4px; font-size: .98rem; }
    .pill { display: inline-block; font-size: .68rem; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; margin-right: 8px; }
    .pill.high { background: #fde8e8; color: #9a3412; }
    .pill.medium { background: #fdf0d5; color: #7c5e10; }
    .pill.info { background: #e3e9ef; color: #1f4a5d; }
    .states { columns: 3 12em; padding-left: 1.1em; }
    footer { margin-top: 28px; border-top: 1px solid #d9dfe6; padding-top: 16px; }
    [hidden] { display: none !important; }
  </style>`;

const ICON = `<link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2032%2032'%3E%3Crect%20width='32'%20height='32'%20rx='7'%20fill='%231b687e'/%3E%3Ctext%20x='16'%20y='23'%20font-size='20'%20font-family='system-ui,sans-serif'%20font-weight='700'%20text-anchor='middle'%20fill='%23fff'%3EM%3C/text%3E%3C/svg%3E">`;

const ld = (blocks) => blocks.map((d) => `  <script type="application/ld+json">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>`).join("\n");

function footer(counter, where) {
  return `<footer>
  <p><strong>No warranty.</strong> These dates, rules and notes are provided free and as-is, without warranty of any kind, express or implied. They are not legal, tax, or financial advice and do not replace a construction attorney licensed in ${esc(where)}. Lien rights are lost by missing a deadline, so confirm every date against the current statute before relying on it. To the maximum extent permitted by law, the authors accept no liability for any loss or damage arising from their use.</p>
  <p><strong>Privacy.</strong> Everything runs in your browser; your dates are never uploaded, and there are no accounts, cookies or analytics vendors. One anonymous counter (<code>${counter}</code>) is kept in local storage on your device only, and Do Not Track switches it off. <button type="button" class="secondary" id="optout">Turn usage counting off</button></p>
  <p>Free to use and source available under the <a href="LICENSE">FSL-1.1-MIT licence</a>. Statutes are public law. <a href="https://github.com/sponsors/Duncan-Haywood" rel="noopener">Support</a> is optional.</p>
</footer>`;
}

const CTA = (where) => `<section class="card" id="payapps">
  <h2>Keep this date on every ${esc(where)} job</h2>
  <p>PayApps is our hosted pay-app billing for specialty subcontractors. Save a job's state and your last day on site and it keeps this same lien deadline on the job, and the cash page and weekly email warn you 45 days before it on any job that still owes you money; the unpaid balance is already there from your pay applications. It is open now and free on one job, no card; lien waivers and the other paid modules are not on sale yet. <a href="https://payapps.marisstella.app/?signup&amp;from=mechanics-lien-deadline-calculator/STATE">Start free in PayApps</a>.</p>
</section>`;

export function renderPage(code) {
  const info = STATE_RULES[code];
  const file = slugOf(code);
  const where = theName(info.name);
  const fields = fieldsOf(code);
  const lien = lienRules(info);
  const lienMain = lienRuleText(lien[0][1]);
  const title = `${info.name} Mechanics Lien Deadline Calculator`;
  const shortRule = lien.length > 1 ? lien.map(([p, r]) => `${lienRuleText(r)} (${p})`).join("; ") : lienMain;
  const longDesc = `${Cap(where)} lien deadline for subcontractors and suppliers: ${shortRule}. The statute, the notice before it, and a free calculator.`;
  const desc = longDesc.length <= 160 ? longDesc : `${Cap(where)} mechanics lien deadline for subcontractors and suppliers, the notice before it, the statute, and a free calculator for your dates.`;
  const faq = faqOf(code);
  const counter = `state_page_${code.toLowerCase()}_viewed`;
  const ex = exampleText(code);
  const lienRows = lien.map(([p, r]) => `      <tr><th scope="row">${esc(Cap(info.lienLabel))}${lien.length > 1 ? ` (${esc(p)})` : ""}</th><td>${esc(Cap(lienRuleText(r)))}</td></tr>`).join("\n");
  const preRows = prelimRules(info).map(([who, r]) => {
    const t = prelimRuleText(r);
    const label = `${Cap(info.prelimLabel)}${who === "any" ? "" : ` (${who})`}`;
    return `      <tr><th scope="row">${esc(label)}</th><td>${esc(t ? Cap(t) : r.type === "not_required" ? `Not required. ${r.reason}` : `Not dated here. ${r.reason}`)}</td></tr>`;
  }).join("\n");
  const notes = [info.lienExtra, info.prelimExtra, info.prelimHow, info.residentialNote].filter(Boolean);
  const guides = guideLinks(code);
  const sources = info.sources.map((s) => `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.label)}</a></li>`).join("");
  const others = codes().filter((c) => c !== code).map((c) => `<a href="${slugOf(c)}">${esc(STATE_RULES[c].name)}</a>`).join(" · ");
  const blocks = [
    { "@context": "https://schema.org", "@type": "Article", headline: title, datePublished: PUBLISHED, dateModified: PUBLISHED },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Mechanics lien deadline calculator", item: "./index.html" },
      { "@type": "ListItem", position: 2, name: "By state", item: `./${HUB}` },
      { "@type": "ListItem", position: 3, name: info.name, item: `./${file}` },
    ] },
  ];
  const opt = (on, html) => (on ? html : "");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">${ICON}
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <link rel="canonical" href="./${file}">
${ld(blocks)}
${STYLE}
</head>
<body>
<!-- generated by states.mjs from STATE_RULES in calc.mjs; do not edit by hand -->
<header>
  <p class="note"><a href="./index.html">MECHANICS LIEN DEADLINE CALCULATOR</a> · <a href="${HUB}">BY STATE</a> · ${esc(info.name.toUpperCase())}</p>
  <h1>${esc(Cap(where))} mechanics lien deadline</h1>
  <p>For a subcontractor or supplier on a private job in ${esc(where)}: you have to <strong>${esc(info.lienLabel)}</strong> <strong>${esc(by(lienMain))}</strong>${lien.length > 1 ? ` on ${esc(lien[0][0])} work (${esc(lienRuleText(lien[1][1]))} on ${esc(lien[1][0])} work)` : ""} (${esc(info.citation)}). Below: the earlier notice, a worked example, the statute, and a calculator for your own dates. It runs in your browser; nothing is uploaded.</p>
</header>
<main>
<section class="card">
  <h2>The rules at a glance</h2>
  <table><tbody>
${lienRows}
${preRows}
      <tr><th scope="row">Statute</th><td><ul>${sources}</ul></td></tr>
  </tbody></table>
  <p class="note">Rules for a subcontractor or supplier hired by the general contractor or by a subcontractor. Third-tier claimants, laborers' special rules, public jobs and the suit deadline after the lien are not covered. A date that falls on a weekend or an observed federal holiday is shown as the business day before, the safe side; some statutes allow the next business day, and state-only holidays are not modeled.</p>
</section>

<section class="card">
  <h2>Worked example</h2>
  <p>${esc(ex.text)}</p>
</section>

<section class="card" id="calculator">
  <h2>Your dates</h2>
  <input type="hidden" id="state" value="${code}">
  <div class="grid">
${opt(fields.projectType, `    <div><label for="project-type">Project type</label><select id="project-type"><option value="commercial" selected>Commercial / other</option><option value="residential">Residential</option></select></div>\n`)}${opt(fields.tier, `    <div><label for="tier">Who hired you</label><select id="tier"><option value="first" selected>The general contractor (first tier)</option><option value="second">A subcontractor, or I supply one (second tier)</option></select></div>\n`)}    <div><label for="first-date">First day you furnished labor or materials</label><input type="date" id="first-date"></div>
    <div><label for="last-date">Last day you furnished labor or materials</label><input type="date" id="last-date"></div>
${opt(fields.completion, `    <div><label for="completion-date">Completion date (optional)</label><input type="date" id="completion-date"></div>\n`)}${opt(fields.noc, `    <div><label for="noc-date">Notice of completion recorded on (optional)</label><input type="date" id="noc-date"></div>\n`)}    <div><label for="today-date">Today</label><input type="date" id="today-date"></div>
  </div>
  <p><button type="button" id="calculate">Check ${esc(info.name)} deadlines</button></p>
  <div id="report" aria-live="polite" hidden>
    <table><tbody id="result-table"></tbody></table>
    <div id="schedule" hidden><h3>Monthly notice schedule</h3><table><tbody id="schedule-table"></tbody></table></div>
    <div id="report-findings"></div>
  </div>
</section>
${notes.length ? `
<section class="card">
  <h2>What else ${esc(where)}'s statute says</h2>
  <ul>
${notes.map((n) => `    <li>${esc(n)}</li>`).join("\n")}
  </ul>
</section>
` : ""}
<section class="card" id="faq">
  <h2>Common questions</h2>
${faq.map(([q, a]) => `  <h3>${esc(q)}</h3>\n  <p>${esc(a)}</p>`).join("\n")}
</section>

${CTA(where).replace("/STATE", `/${code.toLowerCase()}`)}

<section class="card">
  <h2>Related</h2>
  <p>${[`<a href="./index.html">The calculator for all ${codes().length} places</a>`, `<a href="${HUB}">Lien deadlines by state</a>`, ...guides, `<a href="../pay-app-guides/notice-of-intent-to-lien.html">Notice of intent to lien</a>`, `<a href="../pay-app-guides/prompt-payment-laws.html">Prompt payment laws by state</a>`].join(" · ")}</p>
  <p class="note">Other states: ${others}.</p>
</section>
</main>
${footer(counter, where)}
<script type="module">
  import { lienDeadlines, formatDate } from "./calc.mjs";
  import { record, setUsageOptOut, usageOptedOut } from "./usage.mjs";
  record("${counter}");
  const $ = (id) => document.getElementById(id);
  const val = (id) => ($(id) ? $(id).value : "");
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const p = (n) => String(n).padStart(2, "0");
  const d = new Date();
  $("today-date").value = d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  const cell = (x) => {
    if (!x) return "enter the date above";
    const left = x.daysLeft === null ? "" : x.status === "passed" ? " — passed " + Math.abs(x.daysLeft) + " day(s) ago" : x.status === "today" ? " — due today" : " — " + x.daysLeft + " day(s) left";
    return "<strong>" + formatDate(x.safeDate) + "</strong>" + left + (x.safeDate.getTime() !== x.date.getTime() ? " (the statute's date, " + formatDate(x.date) + ", is a weekend or federal holiday)" : "");
  };
  $("calculate").addEventListener("click", () => {
    const r = lienDeadlines({ state: "${code}", projectType: val("project-type") || "commercial", tier: val("tier") || "first", firstFurnishing: val("first-date"), lastFurnishing: val("last-date"), completionDate: val("completion-date"), noticeOfCompletionDate: val("noc-date"), today: val("today-date") });
    $("result-table").innerHTML =
      "<tr><th scope='row'>" + esc(r.prelimLabel) + "</th><td>" + (r.prelimNotRequired ? "not required of you" : r.prelimNotModeled ? "not dated by this tool" : cell(r.prelim)) + "</td></tr>" +
      "<tr><th scope='row'>To " + esc(r.lienLabel) + "</th><td>" + cell(r.lien) + (r.lien ? "<br><span class='note'>" + esc(r.lien.description) + "</span>" : "") + "</td></tr>" +
      (r.lateNoticeReach ? "<tr><th scope='row'>A notice served today covers</th><td>work from <strong>" + formatDate(r.lateNoticeReach) + "</strong> on</td></tr>" : "");
    const rows = r.noticeSchedule || [];
    $("schedule").hidden = rows.length < 2;
    $("schedule-table").innerHTML = rows.map((row) => "<tr><th scope='row'>" + esc(row.workMonth) + "</th><td>" + cell(row) + "</td></tr>").join("");
    $("report-findings").innerHTML = r.findings.map((f) => "<div class='finding'><h3><span class='pill " + f.severity + "'>" + f.severity + "</span>" + esc(f.title) + "</h3><p>" + esc(f.detail) + "</p></div>").join("");
    $("report").hidden = false;
    record("deadlines_checked");
  });
  const b = $("optout");
  b.addEventListener("click", () => { setUsageOptOut(true); b.textContent = "Usage counting is off"; b.disabled = true; });
  if (usageOptedOut()) { b.textContent = "Usage counting is off"; b.disabled = true; }
</script>
</body>
</html>
`;
}

export function renderHub() {
  const all = codes();
  const rows = all.map((c) => {
    const info = STATE_RULES[c];
    const lien = lienRules(info).map(([p, r]) => `${lienRuleText(r)}${p === "any" ? "" : ` (${p})`}`).join("; ");
    // A state whose notice differs by project type or tier names which rule is which, the way its
    // own page does; an unlabelled "within 120 days; within 75 days" left the reader to guess.
    const pre = prelimRules(info).map(([who, r]) => {
      const t = prelimRuleText(r);
      if (who === "any") return t;
      if (t) return `${t} (${who})`;
      return r.type === "not_required" ? `not required (${who})` : null;
    }).filter(Boolean);
    const dated = prelimRules(info).some(([, r]) => prelimRuleText(r));
    const preText = dated ? `${info.prelimLabel}: ${[...new Set(pre)].join("; ")}` : "not dated here";
    return `      <tr><td><a href="${slugOf(c)}">${esc(info.name)}</a></td><td>${esc(Cap(info.lienLabel))}: ${esc(lien)}</td><td>${esc(Cap(preText))}</td><td>${esc(info.citation)}</td></tr>`;
  }).join("\n");
  const title = "Mechanics Lien Deadlines by State";
  const desc = `Mechanics lien filing deadlines for subcontractors and suppliers in ${all.length - 1} states and DC, the notice before each, the statute, and a free calculator per state.`;
  const counter = "state_hub_viewed";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">${ICON}
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${esc(desc)}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${esc(desc)}">
  <link rel="canonical" href="./${HUB}">
${ld([{ "@context": "https://schema.org", "@type": "Article", headline: title, datePublished: PUBLISHED, dateModified: PUBLISHED }])}
${STYLE}
</head>
<body>
<!-- generated by states.mjs from STATE_RULES in calc.mjs; do not edit by hand -->
<header>
  <p class="note"><a href="./index.html">MECHANICS LIEN DEADLINE CALCULATOR</a> · BY STATE</p>
  <h1>Mechanics lien deadlines by state</h1>
  <p>The last day a subcontractor or supplier on a private job can file (or record) a mechanics lien, and the notice that comes before it, in the ${all.length} places this calculator covers: ${all.length - 1} states and the District of Columbia. Each rule was read in the statute text on the state's own code site; each state's page has a worked example and a calculator for your own dates. Other states are not covered, and none are guessed.</p>
</header>
<main>
<section class="card">
  <h2>The deadlines</h2>
  <div style="overflow-x:auto"><table>
    <thead><tr><th scope="col">State</th><th scope="col">Lien deadline</th><th scope="col">Notice before it</th><th scope="col">Statute</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table></div>
  <p class="note">"Your last day" means the last day you furnished labor or materials on the job. Where a rule counts from completion and you do not know it, the calculator uses your last day, which can only give the same or an earlier date. A date on a weekend or federal holiday is shown as the business day before.</p>
</section>
<section class="card">
  <h2>One page per state</h2>
  <ul class="states">
${all.map((c) => `    <li><a href="${slugOf(c)}">${esc(STATE_RULES[c].name)} mechanics lien deadline</a></li>`).join("\n")}
  </ul>
</section>
${CTA("").replace("Keep this date on every  job", "Keep the lien deadline on every job").replace("/STATE", "/by-state")}
</main>
${footer(counter, "your state")}
<script type="module">
  import { record, setUsageOptOut, usageOptedOut } from "./usage.mjs";
  record("${counter}");
  const b = document.getElementById("optout");
  b.addEventListener("click", () => { setUsageOptOut(true); b.textContent = "Usage counting is off"; b.disabled = true; });
  if (usageOptedOut()) { b.textContent = "Usage counting is off"; b.disabled = true; }
</script>
</body>
</html>
`;
}

export function renderSitemap() {
  const urls = ["index.html", HUB, ...codes().map(slugOf)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>./${u}</loc></url>`).join("\n")}
</urlset>
`;
}

export function build() {
  const files = { [HUB]: renderHub(), "sitemap.xml": renderSitemap() };
  for (const code of codes()) files[slugOf(code)] = renderPage(code);
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const [name, text] of Object.entries(build())) {
    const now = existsSync(here(name)) ? readFileSync(here(name), "utf8") : null;
    if (now === text) continue;
    stale++;
    if (check) console.log(`out of date: ${name}`);
    else { writeFileSync(here(name), text); console.log(`wrote ${name}`); }
  }
  if (check && stale) process.exit(1);
}
