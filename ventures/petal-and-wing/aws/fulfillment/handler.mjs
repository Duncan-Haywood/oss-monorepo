// Lambda-style entry points. All dependencies are injected so this runs in tests and on AWS alike:
//   deps = { store: {getPlan, putPlanIfAbsent, putPlan, listActive}, key: <HMAC key from runtime config>,
//            vendorsFor(chain, step) -> [vendorId], adapters: {vendorId: adapter}, now(): ms, notifyOwner(msg) }
// An adapter implements: sendRfq(job, ctx), sendPo(job, quote, ctx), chase(job, kind, ctx),
//   checkProgress(job, ctx) and poll(ctx) -> { quotes, acks, done, failed } (API vendors), or the runner feeds
//   parsed vendor email replies into the same inbox shape (email vendors).
//
// Security: events must carry a valid HMAC signature (sign.mjs) within 5 minutes; bodies over 256 KB are
// rejected; processing is idempotent on eventId (putPlanIfAbsent); nothing in the event identifies the
// customer beyond the order number, and no secret is ever logged.

import { verify, SIGNATURE_HEADER } from './lib/sign.mjs';
import { planOrder } from './lib/plan.mjs';
import { tick, orderStatus } from './lib/machine.mjs';

const MAX_BODY = 256 * 1024;

export async function receiveEvent(req, deps) {
  const raw = req.body || '';
  if (raw.length > MAX_BODY) return { status: 413, body: 'too large' };
  const header = req.headers?.[SIGNATURE_HEADER] ?? req.headers?.[SIGNATURE_HEADER.toUpperCase()];
  const v = verify(raw, header, deps.key, deps.now() / 1000);
  if (!v.ok) return { status: 401, body: 'unauthorized' };
  let event;
  try { event = JSON.parse(raw); } catch { return { status: 400, body: 'bad json' }; }
  let plan;
  try { plan = planOrder(event); } catch (e) { return { status: 422, body: String(e.message).slice(0, 200) }; }
  const created = await deps.store.putPlanIfAbsent(plan.orderNumber, plan);
  return { status: created ? 202 : 200, body: created ? 'accepted' : 'duplicate' };
}

export async function runTick(deps, vendorRank = {}) {
  const results = [];
  for (const plan of await deps.store.listActive()) {
    const inbox = { quotes: [], acks: [], done: [], failed: [] };
    for (const vendor of new Set(plan.jobs.map((j) => j.vendor).concat(plan.jobs.flatMap((j) => j.candidates || []))))
      if (vendor && deps.adapters[vendor]?.poll) {
        const got = await safe(() => deps.adapters[vendor].poll({ orderNumber: plan.orderNumber }));
        for (const k of Object.keys(inbox)) inbox[k].push(...(got?.[k] || []));
      }
    const { actions } = tick(plan, deps.now(), inbox, deps.vendorsFor, vendorRank);
    for (const a of actions) {
      const job = plan.jobs.find((j) => j.id === a.jobId);
      const ad = deps.adapters[a.vendor];
      if (a.type === 'escalate') { await deps.notifyOwner(`${plan.orderNumber} ${job.chain}/${job.step}: ${a.reason}`); continue; }
      const res = await safe(() => a.type === 'send_rfq' ? ad.sendRfq(job, {})
        : a.type === 'send_po' ? ad.sendPo(job, a.quote, {})
        : a.type === 'chase_rfq' ? ad.chase(job, 'rfq', {})
        : a.type === 'chase_po' ? ad.chase(job, 'po', {})
        : ad.checkProgress(job, {}));
      job.log.push({ at: new Date(deps.now()).toISOString(), msg: `${a.type} -> ${a.vendor}: ${res?.ok === false ? 'error' : 'sent'}` });
    }
    plan.status = orderStatus(plan);
    await deps.store.putPlan(plan.orderNumber, plan);
    results.push({ orderNumber: plan.orderNumber, status: plan.status, actions: actions.length });
  }
  return results;
}

async function safe(fn) {
  try { return await fn(); } catch (e) { return { ok: false, error: String(e?.message || e).slice(0, 200) }; }
}
