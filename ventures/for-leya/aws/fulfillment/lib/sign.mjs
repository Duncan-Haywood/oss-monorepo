// HMAC-SHA256 signing for store -> fulfilment events (and vendor webhooks back in).
// Header: `x-pw-signature: t=<unix seconds>,v1=<hex hmac of "<t>.<raw body>">`.
// The key comes from the owner's runtime config (env / secret store), never from the repo.
// Verification is constant-time and rejects stale timestamps (replay window, default 300 s).

import { createHmac, timingSafeEqual } from 'node:crypto';

export const SIGNATURE_HEADER = 'x-pw-signature';
export const DEFAULT_TOLERANCE_S = 300;

export function sign(rawBody, key, nowSeconds) {
  if (!key || key.length < 32) throw new Error('signing key missing or shorter than 32 characters');
  const t = Math.floor(nowSeconds);
  const mac = createHmac('sha256', key).update(`${t}.${rawBody}`).digest('hex');
  return `t=${t},v1=${mac}`;
}

export function verify(rawBody, header, key, nowSeconds, toleranceS = DEFAULT_TOLERANCE_S) {
  if (!key || key.length < 32) return { ok: false, reason: 'server key not configured' };
  if (typeof header !== 'string') return { ok: false, reason: 'missing signature' };
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=', 2)).filter((p) => p.length === 2));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || !/^[0-9a-f]{64}$/.test(parts.v1 || '')) return { ok: false, reason: 'malformed signature' };
  if (Math.abs(nowSeconds - t) > toleranceS) return { ok: false, reason: 'stale or future timestamp' };
  const expected = createHmac('sha256', key).update(`${t}.${rawBody}`).digest();
  const given = Buffer.from(parts.v1, 'hex');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: 'bad signature' };
  return { ok: true, t };
}
