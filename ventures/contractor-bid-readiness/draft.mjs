// The checklist the visitor is working on, kept in this browser's own storage
// so a refresh, a closed tab or a crashed laptop does not lose every
// requirement typed in from the RFP (quality audit 2026-11-19, defect 4:
// "a refresh or closed tab loses every requirement unless a share link was
// copied"). Nothing here touches the network; the draft lives in
// `localStorage` under one key and is removed by "Start a new checklist".
//
// Pure functions over a storage object passed in, so the tests run with a
// plain Map-backed fake and a blocked store (the getter throws) reads as
// "nothing saved", never a crash.

import { MAX_ROWS, MAX_ROW_TEXT, MAX_TEXT, ROW_STATUSES } from './share.mjs';

export const DRAFT_KEY = 'contractor-bid-readiness-draft';
const VERSION = 1;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ZONE_RE = /^[A-Za-z][A-Za-z0-9_+-]{0,30}(\/[A-Za-z0-9_+-]{1,30}){0,2}$/;

/** `localStorage`, or null when the browser blocks site data (reading the global throws). */
export function draftStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

/**
 * The draft in the shape the page and `share.mjs` already use:
 * { opportunity, due, dueTime, timeZone, items: [{ name, owner, status, note }] }.
 * Field text is kept as typed (not trimmed), so a restored row reads exactly
 * as it was left mid-edit; only lengths and the status are bounded.
 */
export function normalizeDraft(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const items = Array.isArray(raw.items)
    ? raw.items
      .filter((item) => item && typeof item === 'object')
      .slice(0, MAX_ROWS)
      .map((item) => ({
        name: text(item.name, MAX_ROW_TEXT),
        owner: text(item.owner, MAX_ROW_TEXT),
        status: ROW_STATUSES.includes(item.status) ? item.status : 'attention',
        note: text(item.note, MAX_ROW_TEXT),
      }))
    : [];
  return {
    opportunity: text(raw.opportunity, MAX_TEXT),
    due: typeof raw.due === 'string' && DATE_RE.test(raw.due) ? raw.due : '',
    dueTime: typeof raw.dueTime === 'string' && TIME_RE.test(raw.dueTime) ? raw.dueTime : '',
    timeZone: typeof raw.timeZone === 'string' && ZONE_RE.test(raw.timeZone) ? raw.timeZone : '',
    items,
  };
}

/** True when the draft holds nothing a visitor typed: no header field and no row with any text. */
export function isBlankDraft(draft) {
  if (!draft) return true;
  if (draft.opportunity.trim() || draft.due || draft.dueTime || draft.timeZone) return false;
  return !draft.items.some((item) => item.name.trim() || item.owner.trim() || item.note.trim());
}

/** Two drafts that would put the same checklist on screen. */
export function sameDraft(a, b) {
  return JSON.stringify(normalizeDraft(a)) === JSON.stringify(normalizeDraft(b));
}

/** Save the draft; false when storage is missing, blocked or full (the page then says so). */
export function saveDraft(storage, inputs) {
  const draft = normalizeDraft(inputs);
  if (!storage || !draft) return false;
  try {
    storage.setItem(DRAFT_KEY, JSON.stringify({ v: VERSION, ...draft }));
    return true;
  } catch {
    return false;
  }
}

/** The saved draft, or null when there is none, it is unreadable, or it holds nothing typed. */
export function loadDraft(storage) {
  if (!storage) return null;
  try {
    const raw = JSON.parse(storage.getItem(DRAFT_KEY) || 'null');
    if (!raw || raw.v !== VERSION) return null;
    const draft = normalizeDraft(raw);
    return isBlankDraft(draft) ? null : draft;
  } catch {
    return null;
  }
}

export function clearDraft(storage) {
  if (!storage) return false;
  try {
    storage.removeItem(DRAFT_KEY);
    return true;
  } catch {
    return false;
  }
}
