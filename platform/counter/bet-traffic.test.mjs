import assert from 'node:assert/strict';
import test from 'node:test';
import { BET_SITES, betTraffic, main, pathMatches, renderText, ventureOf, windowOf } from './bet-traffic.mjs';

const ventures = [
  { venture: 'pay-application-generator', front_door_for: 'payapps' },
  { venture: 'retainage-calculator', front_door_for: 'payapps' },
  { venture: '1099-k-threshold-checker', front_door_for: 'seller-books' },
  { venture: 'secret-santa-draw', front_door_for: null },
];

const visits = {
  '2026-11-28': { 'pay-application-generator': 3, 'secret-santa-draw': 9, 'src:google': 2, 'geo:US': 12, 'botpage:retainage-calculator': 50 },
  '2026-11-30': { 'pay-application-generator/guide': 1, '1099-k-threshold-checker': 4, 'src:bing': 1, 'src:facebook': 3, 'fn:cta_view:_:payapps:x': 1 },
  '2026-11-20': { 'retainage-calculator': 100 }, // outside a 4-day window
};

const rum = {
  '2026-11-29': {
    rum: {
      hosts: {
        'marisstella.app': {
          page_views: 20, visits: 15,
          pages: { '/payapps/': 2, '/payapps/pricing': 1, '/payapps-other/': 5, '/seller-books/ebay-taxes': 3, '/secret-santa-draw/': 9 },
          sources: { google: 1, direct: 14 },
        },
        'payapps.marisstella.app': { page_views: 7, visits: 6, pages: { '/': 7 }, sources: { bing: 2, direct: 4 } },
      },
    },
  },
  '2026-11-30': { workers: {} }, // a day with no rum section
};

test('pathMatches takes the prefix and its children, not a longer sibling', () => {
  assert.ok(pathMatches('/payapps', '/payapps/'));
  assert.ok(pathMatches('/payapps/', '/payapps/'));
  assert.ok(pathMatches('/payapps/pricing', '/payapps/'));
  assert.ok(!pathMatches('/payapps-other/', '/payapps/'));
  assert.equal(ventureOf('pay-application-generator/guide'), 'pay-application-generator');
  assert.deepEqual(windowOf('2026-12-01', 3), ['2026-11-29', '2026-11-30', '2026-12-01']);
});

test('betTraffic credits free tools, marketing paths and app hosts to each bet, inside the window', () => {
  const r = betTraffic({ visits, rum, ventures, days: 4 });
  assert.equal(r.to, '2026-11-30');
  assert.equal(r.from, '2026-11-27');
  assert.equal(r.visitDays, 2);
  assert.equal(r.rumDays, 1);
  const pay = r.bets.find((b) => b.bet === 'payapps');
  assert.equal(pay.tools, 2);
  assert.equal(pay.toolLoads, 4, 'the subpage counts toward its tool; the bot beacon and the day outside the window do not');
  assert.equal(pay.toolsLoaded, 1);
  assert.deepEqual(pay.topTools, [['pay-application-generator', 4]]);
  assert.equal(pay.siteViews, 3);
  assert.deepEqual(pay.sitePages, [['/payapps/', 2], ['/payapps/pricing', 1]]);
  assert.equal(pay.appViews, 7);
  assert.equal(pay.appVisits, 6);
  assert.equal(pay.appSearch, 2);
  const sb = r.bets.find((b) => b.bet === 'seller-books');
  assert.equal(sb.toolLoads, 4);
  assert.equal(sb.siteViews, 3);
  assert.equal(sb.appViews, 0);
  assert.equal(r.sitewide.loads, 17);
  assert.equal(r.sitewide.search, 3, 'google and bing count, facebook does not');
  assert.equal(r.sitewide.searchFirstHalf, 2);
  assert.equal(r.sitewide.searchSecondHalf, 1);
  assert.equal(r.sitewide.rumViews, 27);
  assert.equal(r.sitewide.rumSearch, 3);
  assert.equal(r.sitewide.rumMainSearch, 1);
  assert.equal(r.bets.length, Object.keys(BET_SITES).length);
});

test('betTraffic with no data says so; renderText prints every bet', () => {
  assert.equal(betTraffic({}).to, null);
  assert.equal(renderText(betTraffic({})), 'No usage days to read.');
  const text = renderText(betTraffic({ visits, rum, ventures, days: 4 }));
  for (const s of Object.values(BET_SITES)) assert.ok(text.includes(s.label), s.label);
  assert.match(text, /#1 PayApps: tools pay-application-generator 4; site \/payapps\/ 2, \/payapps\/pricing 1/);
  assert.match(text, /do not add them/);
});

test('main reads both files, prints JSON on --json and exits 2 on a bad flag', () => {
  const out = [];
  const read = (name) => (name === 'site-visits.json' ? { days: visits } : { days: rum });
  assert.equal(main(['--days', '4', '--json'], { log: (s) => out.push(s), err: () => {}, fetch: () => true, read }), 0);
  assert.equal(JSON.parse(out[0]).to, '2026-11-30');
  assert.equal(main(['--days', 'x'], { log: () => {}, err: () => {}, fetch: () => true, read }), 2);
  assert.equal(main([], { log: () => {}, err: () => {}, fetch: () => false, read: () => null }), 1);
});

test('pullWarning names a pull that got nothing and where Web Analytics stops', async () => {
  const { pullWarning } = await import('./bet-traffic.mjs');
  assert.equal(pullWarning(null), null);
  assert.equal(pullWarning({ last_pull: { on: '2026-12-01', days_pulled: 14, errors: ['httpRequests1dGroups: not authorized'] } }), null);
  const doc = {
    last_pull: { on: '2026-12-02', days_pulled: 0, errors: ['zone: 403', 'workersInvocationsAdaptive: GraphQL answered 401: Authentication error'] },
    days: { '2026-11-29': { rum: {} }, '2026-11-30': { rum: {} }, '2026-12-01': { workers: {} } },
  };
  const w = pullWarning(doc);
  assert.match(w, /2026-12-02 got 0 days/);
  assert.match(w, /token was refused/);
  assert.match(w, /stops at 2026-11-30/);
  assert.match(pullWarning({ last_pull: { on: 'x', days_pulled: 0, errors: ['a', 'b'] } }), /2 dataset error\(s\).*stops at never/);
});
