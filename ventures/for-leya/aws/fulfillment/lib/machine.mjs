// Job state machine with follow-ups, retries and fallback vendors. Pure: `tick` takes the plan,
// the time and the adapters' latest answers, and returns the plan's next state plus the ACTIONS
// for the runner to perform (send an RFQ, send a PO, chase a vendor, escalate to the owner).
//
// States: waiting (previous step not done) -> rfq (quotes requested from candidate vendors)
//   -> ordered (PO sent to the chosen vendor) -> accepted -> done
//   any -> escalated (owner must act: no usable quote, all vendors failed, margin guard, vendor dispute)
// Follow-ups: a vendor that has not answered by nextActionAt is chased (email adapters) or polled
// (API adapters) with backoff; after `maxChases` it is dropped and the next vendor on the list is
// tried (fallback). Every transition appends to job.log (who, what, when) for the admin portal.

import { chooseQuote } from './route.mjs';

export const POLICY = {
  quoteWaitH: [24, 48, 72],        // chase an RFQ after these delays, then fall back
  orderAckWaitH: [24, 48],         // chase a PO acknowledgement
  progressCheckH: 72,              // poll/chase an accepted job for progress this often
  maxVendorsPerStep: 4,
};

const H = 3600 * 1000;

export function tick(plan, nowMs, inbox, vendorsFor, vendorRank = {}, policy = POLICY) {
  // inbox: { quotes: [...], acks: [{jobId, vendor}], done: [{jobId, vendor, tracking?}], failed: [{jobId, vendor, reason}] }
  const actions = [];
  const byId = Object.fromEntries(plan.jobs.map((j) => [j.id, j]));
  const now = new Date(nowMs).toISOString();
  const log = (j, msg) => j.log.push({ at: now, msg });

  for (const q of inbox.quotes || []) if (byId[q.jobId]) byId[q.jobId].quotes.push(q);
  for (const a of inbox.acks || []) {
    const j = byId[a.jobId];
    if (j && j.state === 'ordered' && j.vendor === a.vendor) { j.state = 'accepted'; j.attempts = 0; j.nextActionAt = nowMs + policy.progressCheckH * H; log(j, `accepted by ${a.vendor}`); }
  }
  for (const d of inbox.done || []) {
    const j = byId[d.jobId];
    if (j && ['ordered', 'accepted'].includes(j.state) && j.vendor === d.vendor) { j.state = 'done'; j.tracking = d.tracking || null; log(j, `done by ${d.vendor}`); }
  }
  for (const f of inbox.failed || []) {
    const j = byId[f.jobId];
    if (j && j.vendor === f.vendor && j.state !== 'done') { log(j, `failed at ${f.vendor}: ${f.reason}`); fallBack(j); }
  }

  for (const j of plan.jobs) {
    if (j.state === 'waiting' && (!j.after || byId[j.after].state === 'done')) {
      startRfq(j);
    } else if (j.state === 'rfq') {
      const pick = chooseQuote(plan, j, j.quotes, nowMs, vendorRank);
      if (pick) {
        j.state = 'ordered'; j.vendor = pick.vendor; j.committedCost = pick.total; j.attempts = 0;
        j.nextActionAt = nowMs + policy.orderAckWaitH[0] * H;
        actions.push({ type: 'send_po', jobId: j.id, vendor: pick.vendor, quote: pick });
        log(j, `ordered from ${pick.vendor} at ${pick.total}`);
      } else if (nowMs >= j.nextActionAt) {
        if (j.attempts < policy.quoteWaitH.length) {
          j.attempts += 1; j.nextActionAt = nowMs + (policy.quoteWaitH[j.attempts] ?? policy.quoteWaitH.at(-1)) * H;
          for (const v of j.candidates) actions.push({ type: 'chase_rfq', jobId: j.id, vendor: v });
          log(j, `chased RFQ (${j.attempts})`);
        } else if (j.quotes.length) {
          escalate(j, 'all quotes over budget or would break the margin guard');
        } else {
          log(j, 'no quotes from ' + j.candidates.join(', ') + '; trying fallback vendors');
          fallBack(j);
        }
      }
    } else if (j.state === 'ordered' && nowMs >= j.nextActionAt) {
      if (j.attempts < policy.orderAckWaitH.length) {
        j.attempts += 1; j.nextActionAt = nowMs + (policy.orderAckWaitH[j.attempts] ?? policy.orderAckWaitH.at(-1)) * H;
        actions.push({ type: 'chase_po', jobId: j.id, vendor: j.vendor });
        log(j, `chased PO (${j.attempts})`);
      } else { log(j, `${j.vendor} never acknowledged`); fallBack(j); }
    } else if (j.state === 'accepted' && nowMs >= j.nextActionAt) {
      j.nextActionAt = nowMs + policy.progressCheckH * H;
      actions.push({ type: 'check_progress', jobId: j.id, vendor: j.vendor });
    }
  }
  return { plan, actions };

  function startRfq(j) {
    const all = vendorsFor(j.chain, j.step).filter((v) => !j.vendorsTried.includes(v));
    const cands = all.slice(0, policy.maxVendorsPerStep);
    if (!cands.length) return escalate(j, 'no vendors left for this step');
    j.candidates = cands; j.vendorsTried.push(...cands); j.quotes = []; j.state = 'rfq'; j.attempts = 0;
    j.nextActionAt = nowMs + policy.quoteWaitH[0] * H;
    for (const v of cands) actions.push({ type: 'send_rfq', jobId: j.id, vendor: v });
    log(j, `RFQ to ${cands.join(', ')}`);
  }
  function fallBack(j) {
    j.vendor = null; j.committedCost = null; j.state = 'waiting'; j.after = null; startRfq(j);
  }
  function escalate(j, reason) {
    j.state = 'escalated'; j.nextActionAt = null;
    actions.push({ type: 'escalate', jobId: j.id, reason });
    log(j, `escalated: ${reason}`);
  }
}

export function orderStatus(plan) {
  const s = plan.jobs.map((j) => j.state);
  if (s.includes('escalated')) return 'needs_owner';
  if (s.every((x) => x === 'done')) return 'fulfilled';
  return 'in_progress';
}
