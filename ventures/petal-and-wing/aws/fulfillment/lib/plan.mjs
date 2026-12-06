// Order event -> fulfilment plan: one CHAIN per manufacturing line (jewelry, apparel), each a list of
// STEPS (jobs) with a cost budget taken from the line's transparent breakdown. Pure, no I/O.
//
// Order event (schema 1), emitted by the store when an order is paid (see FULFILLMENT.md):
// { schema: 1, event: 'order.paid', eventId, orderNumber, paidAt, currency: 'USD',
//   amountPaid,                 // what the customer paid, in currency units
//   cardFees,                   // processor fees on that payment
//   ship: { country, region },  // no street address here: the shipping step fetches it at label time
//   lines: [{ lineId, kind: 'jewelry'|'apparel', category?: dress|shoes|coat|hat|gloves|socks, id, qty, metal?, stones?, size?, cast_qty?,
//             breakdown: { metal_cost, casting, finishing, setting, stones_cost, plating, findings,
//                          packaging, shipping, subtotal } }] }
//
// A step's budget is what our cost model allowed for it; the router never commits a vendor
// quote that would push the chain over budget beyond `tolerancePct`, and the order as a whole
// must keep `minMarginPct` after fees (see route.mjs).

export const JEWELRY_STEPS = ['cast', 'set', 'plate', 'finish', 'ship'];
export const APPAREL_STEPS = ['make', 'ship'];
// apparel line.category -> production chain (one maker type each)
export const APPAREL_CHAIN = { dress: 'dress', shoes: 'shoes', coat: 'coat', hat: 'knitwear', gloves: 'knitwear', socks: 'knitwear' };

const PLATED = (metal) => /vermeil|plated/.test(metal || '');

export function planOrder(event) {
  if (!event || event.schema !== 1 || event.event !== 'order.paid') throw new Error('unsupported event');
  if (!Array.isArray(event.lines) || event.lines.length === 0) throw new Error('order has no lines');
  const chains = {};
  for (const line of event.lines) {
    const b = line.breakdown || {};
    if (line.kind === 'jewelry') {
      const c = (chains.jewelry ||= { kind: 'jewelry', lines: [], budget: {} });
      c.lines.push(line.lineId);
      add(c.budget, 'cast', (b.metal_cost || 0) + (b.casting || 0));
      if (line.stones) add(c.budget, 'set', (b.setting || 0) + (b.stones_cost || 0));
      if (PLATED(line.metal)) add(c.budget, 'plate', b.plating || 0);
      add(c.budget, 'finish', (b.finishing || 0) + (b.findings || 0) + (b.packaging || 0));
      add(c.budget, 'ship', b.shipping || 0);
    } else if (line.kind === 'apparel') {
      // each garment category usually has its own maker: dress, shoes, coat, knitwear (hat/gloves/socks)
      const key = Object.hasOwn(APPAREL_CHAIN, line.category) ? APPAREL_CHAIN[line.category] : 'dress';
      const c = (chains[key] ||= { kind: key, lines: [], budget: {} });
      c.lines.push(line.lineId);
      add(c.budget, 'make', (b.subtotal || 0) - (b.shipping || 0));
      add(c.budget, 'ship', b.shipping || 0);
    } else {
      throw new Error(`unknown line kind ${line.kind}`);
    }
  }
  const jobs = [];
  for (const [kind, c] of Object.entries(chains)) {
    const order = kind === 'jewelry' ? JEWELRY_STEPS : APPAREL_STEPS;  // dress/shoes/coat/knitwear all make -> ship
    let prev = null;
    for (const step of order) {
      if (!(step in c.budget)) continue;
      const id = `${event.orderNumber}:${kind}:${step}`;
      jobs.push({ id, orderNumber: event.orderNumber, chain: kind, step, lines: c.lines,
                  budget: round2(c.budget[step]), after: prev, state: 'waiting', attempts: 0,
                  vendorsTried: [], quotes: [], vendor: null, nextActionAt: null, log: [] });
      prev = id;
    }
  }
  const costBudget = round2(jobs.reduce((s, j) => s + j.budget, 0));
  return { orderNumber: event.orderNumber, eventId: event.eventId, currency: event.currency || 'USD',
           amountPaid: event.amountPaid, cardFees: event.cardFees || 0, costBudget, jobs };
}

function add(o, k, v) { o[k] = (o[k] || 0) + v; }
export function round2(x) { return Math.round(x * 100) / 100; }
