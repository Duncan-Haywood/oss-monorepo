// The device outbox and drafts (lib/outbox.ts): what is kept, what is sent and in what order, what
// a refusal or a lost connection does, and that sign-out leaves nothing behind.
import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import {
  clearDeviceWork,
  DRAFT_PREFIX,
  draftKey,
  editFromOutbox,
  enqueue,
  flushOutbox,
  isNetworkFailure,
  isTransient,
  nextTicketNumber,
  OUTBOX_KEY,
  type OutboxItem,
  readDraft,
  readOutbox,
  retryOutboxItem,
  type Store,
  saveDraft,
} from "./outbox";

function memoryStore(): Store & {
  length: number;
  key(i: number): string | null;
  map: Map<string, string>;
} {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
  };
}

const base = "/api/orgs/org_1/projects/prj_1/daily-reports";
const dk = draftKey("daily-report", "usr_1", "org_1", "prj_1");

function item(
  over: Partial<OutboxItem> = {},
): Omit<OutboxItem, "id" | "queuedAt"> & { id: string } {
  return {
    id: over.id ?? "a",
    userId: "usr_1",
    kind: "daily-report",
    path: base,
    body: { reportDate: "2026-11-30" },
    label: "Daily report, Mon Nov 30",
    page: "/orgs/org_1/projects/prj_1/daily-reports",
    draftKey: dk,
    form: { reportDate: "2026-11-30" },
    ...over,
  };
}

describe("outbox", () => {
  it("keeps items in the order they were written and ignores entries it cannot read", () => {
    const s = memoryStore();
    expect(enqueue(s, item({ id: "a" }), 1)).toBe(true);
    expect(enqueue(s, item({ id: "b" }), 2)).toBe(true);
    expect(readOutbox(s).map((i) => i.id)).toEqual(["a", "b"]);
    s.setItem(OUTBOX_KEY, "{not json");
    expect(readOutbox(s)).toEqual([]);
    // A path that is not our API is never sent anywhere.
    s.setItem(
      OUTBOX_KEY,
      JSON.stringify([{ ...item(), queuedAt: 1, path: "https://evil.example/x" }]),
    );
    expect(readOutbox(s)).toEqual([]);
  });

  it("says when storage is blocked or full, so the form stays open", () => {
    const full: Store = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
      removeItem: () => {},
    };
    expect(enqueue(full, item())).toBe(false);
    expect(enqueue(null, item())).toBe(false);
  });

  it("sends this user's items in order and removes each one sent", async () => {
    const s = memoryStore();
    enqueue(s, item({ id: "a" }), 1);
    enqueue(s, item({ id: "other", userId: "usr_2" }), 2);
    enqueue(s, item({ id: "b" }), 3);
    const sent: string[] = [];
    const r = await flushOutbox(s, "usr_1", async (i) => {
      sent.push(i.id);
    });
    expect(sent).toEqual(["a", "b"]);
    expect(r.sent.map((i) => i.id)).toEqual(["a", "b"]);
    expect(r.stopped).toBe(false);
    // Another user's work on a shared device is neither sent nor dropped.
    expect(readOutbox(s).map((i) => i.id)).toEqual(["other"]);
  });

  it("stops on a lost connection and keeps the rest for the next try", async () => {
    const s = memoryStore();
    enqueue(s, item({ id: "a" }), 1);
    enqueue(s, item({ id: "b" }), 2);
    const r = await flushOutbox(s, "usr_1", async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(r.stopped).toBe(true);
    expect(readOutbox(s).map((i) => [i.id, i.error])).toEqual([
      ["a", undefined],
      ["b", undefined],
    ]);
  });

  it("keeps a refused item with the server's message, skips it, and sends the next", async () => {
    const s = memoryStore();
    enqueue(s, item({ id: "a" }), 1);
    enqueue(s, item({ id: "b" }), 2);
    const r = await flushOutbox(s, "usr_1", async (i) => {
      if (i.id === "a")
        throw new ApiError(
          409,
          "conflict",
          "There is already a daily report for 2026-11-30 on this job: open it to add to it",
        );
    });
    expect(r.refused.map((i) => i.id)).toEqual(["a"]);
    expect(readOutbox(s)).toHaveLength(1);
    expect(readOutbox(s)[0]?.error).toMatch(/already a daily report/);
    // The next run leaves it alone until the user retries it.
    const calls: string[] = [];
    await flushOutbox(s, "usr_1", async (i) => void calls.push(i.id));
    expect(calls).toEqual([]);
    retryOutboxItem(s, "a");
    await flushOutbox(s, "usr_1", async (i) => void calls.push(i.id));
    expect(calls).toEqual(["a"]);
    expect(readOutbox(s)).toEqual([]);
  });

  it("treats sign-in, rate limits and server errors as worth retrying, not as refusals", async () => {
    expect(isNetworkFailure(new TypeError("Failed to fetch"))).toBe(true);
    expect(isNetworkFailure(new ApiError(500, "x", "y"))).toBe(false);
    expect(isNetworkFailure(new Error("Crew line 1: enter the trade"))).toBe(false);
    for (const status of [401, 408, 429, 500, 503]) {
      expect(isTransient(new ApiError(status, "x", "y"))).toBe(true);
    }
    for (const status of [400, 403, 404, 409, 422]) {
      expect(isTransient(new ApiError(status, "x", "y"))).toBe(false);
    }
    const s = memoryStore();
    enqueue(s, item({ id: "a" }), 1);
    const r = await flushOutbox(s, "usr_1", async () => {
      throw new ApiError(401, "unauthorized", "Sign in");
    });
    expect(r.stopped).toBe(true);
    expect(readOutbox(s)[0]?.error).toBeUndefined();
  });

  it("runs one flush at a time, so a reconnect and the timer do not send an item twice", async () => {
    const s = memoryStore();
    enqueue(s, item({ id: "a" }), 1);
    let calls = 0;
    let release: () => void = () => {};
    const send = () => {
      calls++;
      return new Promise<void>((r) => {
        release = r;
      });
    };
    const one = flushOutbox(s, "usr_1", send);
    const two = flushOutbox(s, "usr_1", send);
    expect(two).toBe(one);
    release();
    await one;
    expect(calls).toBe(1);
  });

  it("Edit takes a refused item out and puts its form back as the page's draft", () => {
    const s = memoryStore();
    enqueue(s, item({ id: "a", form: { reportDate: "2026-11-30", notes: "typed" } }), 1);
    expect(editFromOutbox(s, "a")?.id).toBe("a");
    expect(readOutbox(s)).toEqual([]);
    const d = readDraft(s, dk, (v): v is { notes: string } => !!v && typeof v === "object");
    expect(d?.form).toEqual({ reportDate: "2026-11-30", notes: "typed" });
  });

  it("numbers a ticket past those already waiting for the same job", () => {
    const tm = "/api/orgs/org_1/projects/prj_1/tm-tickets";
    const items = [
      { ...item({ id: "a", kind: "tm-ticket", path: tm, body: { number: 14 } }), queuedAt: 1 },
      { ...item({ id: "b", kind: "tm-ticket", path: tm, body: { number: 15 } }), queuedAt: 2 },
      {
        ...item({ id: "c", kind: "tm-ticket", path: `${tm}x`, body: { number: 40 } }),
        queuedAt: 3,
      },
    ];
    expect(nextTicketNumber(items, tm, 14)).toBe(16);
    expect(nextTicketNumber(items, tm, 20)).toBe(20);
    expect(nextTicketNumber([], tm, 3)).toBe(3);
  });
});

describe("drafts", () => {
  const isForm = (v: unknown): v is { reportDate: string } =>
    !!v && typeof (v as { reportDate?: unknown }).reportDate === "string";

  it("keeps a draft per user, company and job, and reads back only a valid one", () => {
    const s = memoryStore();
    expect(saveDraft(s, dk, { reportDate: "2026-11-30" }, 5)).toBe(true);
    expect(readDraft(s, dk, isForm)).toEqual({ form: { reportDate: "2026-11-30" }, savedAt: 5 });
    expect(readDraft(s, draftKey("daily-report", "usr_2", "org_1", "prj_1"), isForm)).toBeNull();
    s.setItem(dk, JSON.stringify({ form: { other: 1 }, savedAt: 1 }));
    expect(readDraft(s, dk, isForm)).toBeNull();
  });

  it("sign-out forgets every draft and queued item, and nothing else", () => {
    const s = memoryStore();
    saveDraft(s, dk, { reportDate: "2026-11-30" });
    saveDraft(s, draftKey("tm-ticket", "usr_1", "org_1", "prj_1"), { number: "3" });
    enqueue(s, item(), 1);
    s.setItem("payapps.signupSource", "x");
    clearDeviceWork(s);
    expect([...s.map.keys()]).toEqual(["payapps.signupSource"]);
    expect([...s.map.keys()].some((k) => k.startsWith(DRAFT_PREFIX))).toBe(false);
  });
});
