// Petal & Wing: local-only, anonymous usage counts.
//
// Pattern: ventures/fifo-pick-evidence/usage.js. Counts events, never people:
// an event name and a day, kept in this browser's own localStorage. Nothing is
// sent anywhere; there is no server for it to go to. No order contents,
// measurements, piece IDs, prices or anything typed by the visitor goes in an
// event name (names are restricted to a short, fixed character set).
// Off-switchable, and honours Do Not Track / Global Privacy Control.
//
// Works in the browser and in Node (tests pass a storage and nav explicitly).

export const STORAGE_KEY = 'pw.usage.v1';
export const OPT_OUT_KEY = 'pw.usage.off';
export const KEEP_DAYS = 90;
export const NAME_RE = /^[a-z0-9][a-z0-9_.:-]{0,63}$/;

function defaultStorage() {
  try {
    const ls = globalThis.localStorage;
    if (ls && typeof ls.getItem === 'function') return ls;
  } catch { /* access throws when site data is blocked */ }
  return null;
}

function defaultNav() {
  try { return globalThis.navigator || null; } catch { return null; }
}

/** True when the browser signals Do Not Track or Global Privacy Control. */
export function browserOptedOut(nav = defaultNav()) {
  try {
    if (!nav) return false;
    const dnt = nav.doNotTrack ?? globalThis.window?.doNotTrack ?? nav.msDoNotTrack;
    return dnt === '1' || dnt === 'yes' || nav.globalPrivacyControl === true;
  } catch {
    return false;
  }
}

/** True when the visitor turned counting off on this site. */
export function userOptedOut(storage = defaultStorage()) {
  try { return !!storage && storage.getItem(OPT_OUT_KEY) === '1'; } catch { return false; }
}

/** Counting runs only with working storage, no DNT/GPC and no opt-out. */
export function isEnabled({ storage = defaultStorage(), nav = defaultNav() } = {}) {
  if (!storage || browserOptedOut(nav)) return false;
  try { return storage.getItem(OPT_OUT_KEY) !== '1'; } catch { return false; }
}

/**
 * Turn counting on or off for this browser. Turning it off also deletes the
 * counts already kept. Returns true when the setting was stored.
 */
export function setEnabled(enabled, { storage = defaultStorage() } = {}) {
  if (!storage) return false;
  try {
    if (enabled) {
      storage.removeItem(OPT_OUT_KEY);
    } else {
      storage.setItem(OPT_OUT_KEY, '1');
      storage.removeItem(STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

/** Normalise an event name, or return '' when it is not allowed. */
export function eventName(name) {
  if (typeof name !== 'string') return '';
  const n = name.trim().toLowerCase();
  return NAME_RE.test(n) ? n : '';
}

const dayOf = (now) => new Date(now).toISOString().slice(0, 10);

function read(storage) {
  try {
    const data = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

function prune(events, now) {
  const cutoff = dayOf(new Date(now).getTime() - KEEP_DAYS * 86400000);
  for (const key of Object.keys(events)) {
    const day = key.slice(key.lastIndexOf('@') + 1);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < cutoff) delete events[key];
    else if (!Number.isFinite(events[key]) || events[key] < 0) delete events[key];
  }
  return events;
}

/**
 * Count one occurrence of `name` today. Returns true when counted. Never
 * throws: usage must never affect the store.
 */
export function count(name, { storage = defaultStorage(), nav = defaultNav(), now = Date.now() } = {}) {
  const ev = eventName(name);
  if (!ev || !isEnabled({ storage, nav })) return false;
  try {
    const events = prune(read(storage), now);
    const key = `${ev}@${dayOf(now)}`;
    events[key] = (events[key] || 0) + 1;
    storage.setItem(STORAGE_KEY, JSON.stringify(events));
    return true;
  } catch {
    return false; // private browsing and full storage are expected
  }
}

/** The kept counts as [{event, day, n}], sorted by day then event. */
export function summary({ storage = defaultStorage() } = {}) {
  if (!storage) return [];
  const events = read(storage);
  return Object.keys(events)
    .map((key) => {
      const at = key.lastIndexOf('@');
      return { event: key.slice(0, at), day: key.slice(at + 1), n: events[key] };
    })
    .filter((r) => r.event && Number.isFinite(r.n))
    .sort((a, b) => (a.day === b.day ? a.event.localeCompare(b.event) : a.day.localeCompare(b.day)));
}

/** Delete all kept counts (the opt-out setting is left as it is). */
export function clear({ storage = defaultStorage() } = {}) {
  try { if (storage) storage.removeItem(STORAGE_KEY); return true; } catch { return false; }
}
