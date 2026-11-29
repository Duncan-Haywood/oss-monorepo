// Work written on the job site with no signal: the drafts of a new daily report or T&M ticket are
// kept on this device while they are typed, and a report or ticket saved while offline waits in a
// device outbox until the connection is back, then goes to the server by itself (the layout's
// OutboxPanel). Both live in this browser's local storage, under one signed-in user's id, and are
// cleared on sign-out; the service worker still never caches company data (pwa/service-worker.ts).
//
// What is sent is the same request body the online save sends, checked by the same form rules
// before it is queued, so a queued item fails later only on what the server alone knows: a daily
// report already there for that day, a ticket number someone else took meanwhile, a job deleted.
// Those stay in the outbox with the server's message and an "Edit" that puts the form back as the
// page's draft; nothing typed is dropped without the user's say. A replayed POST whose first try
// did land answers the same 409 (one report per day, one ticket per number), never a duplicate.
import { useSyncExternalStore } from "react";
import { ApiError } from "./api";

export type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const OUTBOX_KEY = "payapps.outbox.v1";
export const DRAFT_PREFIX = "payapps.draft.v1:";

export type OutboxKind = "daily-report" | "tm-ticket";

export interface OutboxItem {
  id: string;
  /** The signed-in user who wrote it: only that user's session sends it. */
  userId: string;
  kind: OutboxKind;
  /** The API path it is POSTed to. */
  path: string;
  body: unknown;
  /** "Daily report, Tue Dec 1" or "T&M ticket 14", shown in the outbox. */
  label: string;
  /** The page the form is on, for the "Edit" link. */
  page: string;
  /** The page's device draft key, where "Edit" puts the form back. */
  draftKey: string;
  /** The form as typed, restored by "Edit". */
  form: unknown;
  queuedAt: number;
  /** The server's answer when it refused the item; it then waits for the user. */
  error?: string;
}

/** Local storage, or null where it is blocked (private windows, strict settings). */
export function browserStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

// --- change notification (this tab, and other tabs through the storage event) -----------------

const listeners = new Set<() => void>();
const notify = () => {
  for (const l of listeners) l();
};

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key === OUTBOX_KEY || e.key === null) onChange();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

// --- the outbox ---------------------------------------------------------------------------------

function isItem(v: unknown): v is OutboxItem {
  const o = v as Partial<OutboxItem> | null;
  return (
    !!o &&
    typeof o.id === "string" &&
    typeof o.userId === "string" &&
    (o.kind === "daily-report" || o.kind === "tm-ticket") &&
    typeof o.path === "string" &&
    o.path.startsWith("/api/") &&
    typeof o.label === "string" &&
    typeof o.page === "string" &&
    typeof o.draftKey === "string" &&
    o.draftKey.startsWith(DRAFT_PREFIX) &&
    typeof o.queuedAt === "number"
  );
}

/** Every queued item on this device, oldest first; an unreadable entry reads as empty. */
export function readOutbox(store: Store | null): OutboxItem[] {
  if (!store) return [];
  try {
    const raw = store.getItem(OUTBOX_KEY);
    if (!raw) return [];
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter(isItem) : [];
  } catch {
    return [];
  }
}

/** Write the list; false when storage is full or blocked (the caller then keeps the form open). */
function writeOutbox(store: Store | null, items: OutboxItem[]): boolean {
  if (!store) return false;
  try {
    if (items.length === 0) store.removeItem(OUTBOX_KEY);
    else store.setItem(OUTBOX_KEY, JSON.stringify(items));
  } catch {
    return false;
  }
  cached = null;
  notify();
  return true;
}

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Add an item; false when it could not be kept (storage full or blocked). */
export function enqueue(
  store: Store | null,
  item: Omit<OutboxItem, "id" | "queuedAt"> & { id?: string; queuedAt?: number },
  now = Date.now(),
): boolean {
  const full: OutboxItem = { ...item, id: item.id ?? newId(), queuedAt: item.queuedAt ?? now };
  return writeOutbox(store, [...readOutbox(store), full]);
}

export function removeFromOutbox(store: Store | null, id: string): void {
  writeOutbox(
    store,
    readOutbox(store).filter((i) => i.id !== id),
  );
}

/** Take an item out and put its form back as the page's draft, so "Edit" loses nothing. */
export function editFromOutbox(store: Store | null, id: string): OutboxItem | null {
  const item = readOutbox(store).find((i) => i.id === id);
  if (!item || !store) return null;
  if (!saveDraft(store, item.draftKey, item.form)) return null;
  removeFromOutbox(store, id);
  return item;
}

/** Clear the server's refusal so the next send tries it again. */
export function retryOutboxItem(store: Store | null, id: string): void {
  writeOutbox(
    store,
    readOutbox(store).map((i) => (i.id === id ? { ...i, error: undefined } : i)),
  );
}

/**
 * The request never reached the server (no signal, DNS, a dropped connection): fetch rejects with
 * a TypeError, and our own api() throws ApiError for every answer it got.
 */
export function isNetworkFailure(e: unknown): boolean {
  return !(e instanceof ApiError) && e instanceof TypeError;
}

/** An answer worth trying again later rather than showing as final: signed out, rate limited, down. */
export function isTransient(e: unknown): boolean {
  if (isNetworkFailure(e)) return true;
  return (
    e instanceof ApiError &&
    (e.status === 401 || e.status === 408 || e.status === 429 || e.status >= 500)
  );
}

export interface FlushResult {
  sent: OutboxItem[];
  refused: OutboxItem[];
  /** Stopped early on a network or transient failure; the rest wait for the next try. */
  stopped: boolean;
}

let flushing: Promise<FlushResult> | null = null;

/**
 * Send this user's waiting items in the order they were written. A refused item keeps the server's
 * message and is skipped until the user retries or edits it; a network or transient failure stops
 * the run, since the next item would fail the same way. One flush runs at a time per tab.
 */
export function flushOutbox(
  store: Store | null,
  userId: string,
  send: (item: OutboxItem) => Promise<unknown>,
): Promise<FlushResult> {
  if (flushing) return flushing;
  const run = async (): Promise<FlushResult> => {
    const result: FlushResult = { sent: [], refused: [], stopped: false };
    for (const item of readOutbox(store)) {
      if (item.userId !== userId || item.error) continue;
      try {
        await send(item);
        removeFromOutbox(store, item.id);
        result.sent.push(item);
      } catch (e) {
        if (isTransient(e)) {
          result.stopped = true;
          break;
        }
        const message = e instanceof Error && e.message ? e.message : "The server refused it";
        const refused = { ...item, error: message };
        writeOutbox(
          store,
          readOutbox(store).map((i) => (i.id === item.id ? refused : i)),
        );
        result.refused.push(refused);
      }
    }
    return result;
  };
  flushing = run().finally(() => {
    flushing = null;
  });
  return flushing;
}

// useSyncExternalStore needs the same array back while nothing changed.
let cached: { raw: string | null; items: OutboxItem[] } | null = null;
function snapshot(): OutboxItem[] {
  const store = browserStore();
  let raw: string | null = null;
  try {
    raw = store?.getItem(OUTBOX_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (!cached || cached.raw !== raw) cached = { raw, items: readOutbox(store) };
  return cached.items;
}
const EMPTY: OutboxItem[] = [];

/** This device's outbox, re-read whenever it changes here or in another tab. */
export function useOutbox(): OutboxItem[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

// --- device drafts of a form being typed ---------------------------------------------------------

export function draftKey(kind: OutboxKind, userId: string, orgId: string, projectId: string) {
  return `${DRAFT_PREFIX}${kind}:${userId}:${orgId}:${projectId}`;
}

export interface Draft<T> {
  form: T;
  savedAt: number;
}

export function saveDraft(store: Store | null, key: string, form: unknown, now = Date.now()) {
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify({ form, savedAt: now }));
    return true;
  } catch {
    return false;
  }
}

/** The kept draft, or null; `valid` checks its shape so an old or foreign entry is ignored. */
export function readDraft<T>(
  store: Store | null,
  key: string,
  valid: (form: unknown) => form is T,
): Draft<T> | null {
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const v = JSON.parse(raw) as { form?: unknown; savedAt?: unknown };
    return typeof v.savedAt === "number" && valid(v.form)
      ? { form: v.form, savedAt: v.savedAt }
      : null;
  } catch {
    return null;
  }
}

export function clearDraft(store: Store | null, key: string): void {
  try {
    store?.removeItem(key);
  } catch {
    // blocked storage: nothing was kept
  }
}

/** Sign-out: forget every draft and queued item on this device. */
export function clearDeviceWork(store: Store | null): void {
  if (!store) return;
  try {
    const keys: string[] = [];
    const s = store as Store & Partial<Pick<Storage, "length" | "key">>;
    if (typeof s.length === "number" && typeof s.key === "function") {
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k?.startsWith(DRAFT_PREFIX)) keys.push(k);
      }
    }
    for (const k of keys) store.removeItem(k);
  } catch {
    // blocked storage
  }
  writeOutbox(store, []);
}

/**
 * The number a new T&M ticket starts with: the server's next number, or one past the highest
 * ticket already waiting in this device's outbox for the same job, so two tickets written offline
 * do not both take the server's next number and the second one get refused.
 */
export function nextTicketNumber(items: OutboxItem[], path: string, serverNext: number): number {
  let n = serverNext;
  for (const i of items) {
    if (i.kind !== "tm-ticket" || i.path !== path) continue;
    const queued = (i.body as { number?: unknown } | null)?.number;
    if (typeof queued === "number" && Number.isInteger(queued) && queued >= n) n = queued + 1;
  }
  return n;
}
