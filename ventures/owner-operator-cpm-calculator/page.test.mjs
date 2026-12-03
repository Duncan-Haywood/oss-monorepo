// Structural tests for the calculator page. calc.test.mjs never looks at the
// HTML, so it stays green when the page advertises a figure it does not
// render, or when a required control is renamed and the script silently
// stops updating.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const article = readFileSync(new URL('./deadhead-miles.html', import.meta.url), 'utf8');
const detention = readFileSync(new URL('./does-detention-pay-cover-the-wait.html', import.meta.url), 'utf8');
const vsAtbs = readFileSync(new URL('./vs-atbs.html', import.meta.url), 'utf8');
const vsDatRateview = readFileSync(new URL('./vs-dat-rateview.html', import.meta.url), 'utf8');
const sitemap = readFileSync(new URL('./sitemap.xml', import.meta.url), 'utf8');

function parse(source) {
  const RAW = /<(textarea|script|style)\b[^>]*>/i;
  let rest = source;
  let markup = '';
  const scripts = [];
  for (;;) {
    const open = rest.match(RAW);
    if (!open) return { markup: markup + rest, scripts, unclosed: null };
    const tag = open[1].toLowerCase();
    const contentStart = open.index + open[0].length;
    markup += rest.slice(0, contentStart);
    const closer = new RegExp(`</${tag}\\s*>`, 'i').exec(rest.slice(contentStart));
    if (!closer) return { markup, scripts, unclosed: tag };
    if (tag === 'script') scripts.push(rest.slice(contentStart, contentStart + closer.index));
    markup += closer[0];
    rest = rest.slice(contentStart + closer.index + closer[0].length);
  }
}

const { markup, scripts, unclosed } = parse(html);
const scriptSource = scripts.join('\n');

test('every raw-text element is closed', () => {
  assert.equal(unclosed, null, `<${unclosed}> is never closed`);
});

test('required inputs and result sinks exist in the markup', () => {
  const requiredIds = [
    'loadedMiles', 'emptyMiles', 'mpg', 'dieselPrice',
    'truckPayment', 'insurance', 'permits', 'otherFixed',
    'maintenancePerMile', 'tiresPerMile', 'otherVariablePerMile',
    'factoringRate', 'offeredLoadedRate', 'targetWeeklyTakeHome',
    'hero', 'heroLabel', 'allInCpm',
    'deadheadShare', 'weeklyCost', 'loadedMilesToBreakEven', 'verdict', 'copySummary', 'usageOptOut',
    'detentionHours', 'detentionPayPerHour', 'layoverPay', 'lumperPaid', 'lumperReimbursed',
    'factorAccessorials', 'accessorialTable', 'milesOnlyProfit', 'withAccessorialsProfit',
    'accessorialDelta', 'detentionHoursToCover',
  ];
  for (const id of requiredIds) {
    assert.match(markup, new RegExp(`id="${id}"`), `missing #${id}`);
  }
});

test('the page script reads every input the calculator accepts', () => {
  const fields = [
    'loadedMiles', 'emptyMiles', 'mpg', 'dieselPrice',
    'truckPayment', 'insurance', 'permits', 'otherFixed',
    'maintenancePerMile', 'tiresPerMile', 'otherVariablePerMile',
    'factoringRate', 'offeredLoadedRate', 'targetWeeklyTakeHome',
    'detentionHours', 'detentionPayPerHour', 'layoverPay', 'lumperPaid', 'lumperReimbursed',
  ];
  for (const field of fields) {
    assert.match(scriptSource, new RegExp(`'${field}'`), `script no longer lists ${field}`);
  }
  assert.match(scriptSource, /calculateWeek\(/);
  assert.match(scriptSource, /result\.breakEvenLoadedRate/);
  assert.match(scriptSource, /result\.allInCpm/);
  assert.match(scriptSource, /result\.offered/);
  assert.match(scriptSource, /result\.rateForTarget/);
  assert.match(scriptSource, /result\.loadedMilesToBreakEven/);
});

test('figures named in schema.org featureList are actually rendered', () => {
  const featureList = html.match(/"featureList":\s*"([^"]+)"/);
  assert.ok(featureList, 'no schema.org featureList found');
  const claims = [
    ['All-in cost per mile', /result\.allInCpm/],
    ['break-even loaded rate', /result\.breakEvenLoadedRate/],
    ['factoring', /result\.offered\.effectiveLoadedRate/],
    ['weekly and annual profit', /result\.offered\.weeklyProfit/],
    ['target take-home', /result\.rateForTarget/],
    ['copyable load summary', /copySummary/],
    ['detention layover and lumper comparison', /compareAccessorials/],
  ];
  for (const [claim, rendered] of claims) {
    assert.ok(
      featureList[1].toLowerCase().includes(claim.toLowerCase()),
      `featureList no longer advertises "${claim}"`,
    );
    assert.match(scriptSource, rendered, `featureList advertises "${claim}" but the page never uses ${rendered}`);
  }
});

test('null per-mile figures are rendered as a placeholder, not formatted', () => {
  assert.match(scriptSource, /value === null \? 'n\/a'/);
  assert.match(scriptSource, /result\.rateForTarget === null/);
  assert.match(scriptSource, /result\.breakEvenLoadedRate === null/);
});

test('the page carries a visible disclaimer and an off-switchable usage counter', () => {
  assert.match(markup, /No warranty/);
  assert.match(markup, /not legal, tax, financial, or business advice/i);
  assert.match(markup, /usageOptOut/);
  assert.match(markup, /Nothing leaves your browser/);
  assert.match(markup, /github\.com\/sponsors\/Duncan-Haywood/);
});

test('the deadhead explainer exists and points back at the calculator', () => {
  assert.match(markup, /deadhead-miles\.html/);
  assert.match(article, /href="\.\/"/);
  assert.match(article, /No warranty/);
  assert.match(article, /1,800 loaded miles and 450 empty miles/);
});

test('the detention explainer uses the same locked week as the calculator', () => {
  assert.match(markup, /does-detention-pay-cover-the-wait\.html/);
  assert.match(detention, /href="\.\/"/);
  assert.match(detention, /No warranty/);
  assert.match(detention, /loses \$32\.96/);
  assert.match(detention, /keeps \$183\.04/);
  assert.match(detention, /0\.68 hours/);
  assert.match(scriptSource, /accessorials_compared/);
});

test('index links the ATBS incumbent-comparison page and the sitemap lists it too', () => {
  assert.match(markup, /vs-atbs\.html/);
  assert.match(sitemap, /vs-atbs\.html/);
});

test('the ATBS incumbent-comparison page links back, names the incumbent honestly, and cites a checkable source instead of a number only ATBS could confirm', () => {
  assert.match(vsAtbs, /<a href="\.\/">/);
  // Names ATBS's own pricing page so a reader can check the source directly
  // -- this page must never state a dollar figure for ATBS's service that
  // only ATBS's own current pricing page could confirm.
  assert.match(vsAtbs, /atbs\.com\/pricing/);
  // Blanket, not scoped to a sentence or a month/year suffix: this page has
  // no legitimate reason to print a dollar figure at all, so the earlier,
  // narrower regexes here missed a plain "$20/week" (they only matched a
  // dollar immediately followed by month/year, or one in the same sentence
  // as the literal string "ATBS"). Same pattern cloud-egress-calculator's
  // own comparison-page test already uses.
  assert.doesNotMatch(vsAtbs, /\$\d/);
  assert.match(vsAtbs, /not affiliated with, endorsed by, or sponsored by ATBS/i);
  assert.match(vsAtbs, /No warranty/);
  assert.match(vsAtbs, /Best-effort hosting, no SLA/);
  assert.match(vsAtbs, /github\.com\/sponsors\/Duncan-Haywood/);
});

test('index links the DAT RateView comparison page and the sitemap lists it too', () => {
  assert.match(markup, /vs-dat-rateview\.html/);
  assert.match(sitemap, /vs-dat-rateview\.html/);
});

test('the DAT RateView comparison page links back, names the incumbent honestly, and cites a checkable source', () => {
  assert.match(vsDatRateview, /<a href="\.\/">/);
  // Names DAT's own RateView page so a reader can check the source directly.
  assert.match(vsDatRateview, /dat\.com\/rateview/);
  // This page has no legitimate reason to state a dollar figure for a
  // market rate or a DAT subscription price -- only DAT's own current data
  // and pricing could confirm either.
  assert.doesNotMatch(vsDatRateview, /\$\d/);
  assert.match(vsDatRateview, /not affiliated with, endorsed by, or sponsored by DAT/i);
  assert.match(vsDatRateview, /No warranty/);
  assert.match(vsDatRateview, /Best-effort hosting, no SLA/);
  assert.match(vsDatRateview, /github\.com\/sponsors\/Duncan-Haywood/);
});

test('the tax reserve is wired end to end and disclaims what it is not', () => {
  // Every one of these is a place the field has to appear for the reserve to
  // work: the input, the read loop, the two output rows, and the clear path
  // that blanks them on an invalid input. Missing the last one leaves a stale
  // take-home on screen next to an error message.
  assert.match(markup, /id="taxReservePercent"/);
  assert.match(scriptSource, /'taxReservePercent'/);
  assert.match(markup, /id="taxReserve"/);
  assert.match(markup, /id="weeklyTakeHome"/);
  assert.match(scriptSource, /'taxReserve', 'weeklyTakeHome'/);

  // The page must not appear to know the operator's rate. It asks for a
  // percentage and says whose job it is to supply it.
  assert.match(markup, /Nothing withholds tax for you/);
  assert.match(markup, /Ask your tax preparer/i);
});

test('the reserve input defaults to zero so the page opens on its old behaviour', () => {
  // A non-zero default would be a claim about what the operator owes, and it
  // would silently change every figure for a returning visitor.
  assert.match(markup, /id="taxReservePercent"[^>]*value="0"/);
});

test('"you keep" in the verdict means take-home once a reserve is set', () => {
  // The bug this feature fixes was a pre-tax number labelled as kept money.
  // Reintroducing it in the verdict line would undo the fix in the one place
  // the operator actually reads.
  assert.match(scriptSource, /weeklyTakeHome\)\}<\/strong> this week after setting aside/);
});

// Both are self-employed driver economics tools this calculator's own
// visitors ask about, and neither linked the other before this: a
// commercial-truck owner-operator and a personal-vehicle gig delivery /
// rideshare driver. Without a crawlable link here, a crawler entering on the
// owner-operator page never reaches the gig-driver page in one hop.
test('index links one hop to the gig-driver-net-pay-calculator sibling', () => {
  assert.match(
    markup,
    /href="\.\.\/gig-driver-net-pay-calculator\/"/,
    'index must link ../gig-driver-net-pay-calculator/ so crawlers reach the gig driver net pay calculator in one hop',
  );
});

// Both cost a route's economics per vehicle-hour or per mile for a
// self-employed driver -- a long-haul owner-operator and a medical courier.
// Without a crawlable link here, a crawler entering on this page never
// reaches the medical-courier page in one hop.
test('index links one hop to the medical-courier-route-margin sibling', () => {
  assert.match(
    markup,
    /href="\.\.\/medical-courier-route-margin\/"/,
    'index must link ../medical-courier-route-margin/ so crawlers reach the medical courier route margin calculator in one hop',
  );
});

// Quality audit 2026-12-03 (round 131): breakEvenLoadedRate is weekly cost
// over loaded miles and does not move with factoring, but the page said it
// was "after any factoring percent you set". Pin both the model and the words.
test('break-even loaded rate is before factoring, and the page says so', async () => {
  const { calculateWeek } = await import('./calc.mjs');
  const week = { loadedMiles: 1800, emptyMiles: 450, mpg: 6.2, dieselPrice: 4.2, truckPayment: 5550 };
  const none = calculateWeek({ ...week, factoringRate: 0 }).breakEvenLoadedRate;
  const ten = calculateWeek({ ...week, factoringRate: 10 }).breakEvenLoadedRate;
  assert.equal(ten, none, 'if break-even starts including factoring, update the page wording');
  assert.doesNotMatch(markup, /after any factoring percent/);
  assert.doesNotMatch(markup, /break-even loaded rate after deadhead and factoring/);
  assert.match(markup, /after deadhead, before factoring/);
});

// Quality audit 2026-12-03: the detention page said hours past 0.68 were
// profit while the $75 lumper still left the week $75 short.
test('detention page counts the lumper before calling hours profit', () => {
  const html = readFileSync(new URL('./does-detention-pay-cover-the-wait.html', import.meta.url), 'utf8');
  assert.match(html, /2\.23 hours<\/strong>\. Past that, extra hours are profit/);
});
