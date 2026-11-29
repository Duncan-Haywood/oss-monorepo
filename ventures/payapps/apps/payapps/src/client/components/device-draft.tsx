// The page side of lib/outbox.ts: a new daily report's or T&M ticket's form kept on this device as
// it is typed, a "kept on this device" note to pick it back up, and the save that queues the
// report when there is no signal instead of losing it.
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import {
  browserStore,
  clearDraft,
  type Draft,
  draftKey,
  enqueue,
  isNetworkFailure,
  type OutboxKind,
  readDraft,
  saveDraft,
  useOutbox,
} from "../lib/outbox";
import { meQuery } from "./layout";

export interface DeviceDraft<T> {
  /** The draft kept from an earlier visit, shown while no form is open. */
  kept: Draft<T> | null;
  /** Forget the kept draft (Cancel, Discard, or after a save). */
  clear(): void;
  /**
   * POST online; with no signal, or when the request never reaches the server, keep it in the
   * device outbox instead. Resolves to the server's answer, or "queued".
   */
  saveOrQueue<R>(
    post: () => Promise<R>,
    item: { path: string; body: unknown; label: string; form: T },
  ): Promise<R | "queued">;
}

const QUEUE_FAILED =
  "No connection, and this device could not keep it (storage is full or blocked). Leave this page open and save again when the signal is back.";

export function useDeviceDraft<T>(
  kind: OutboxKind,
  orgId: string,
  projectId: string,
  form: T | null,
  valid: (v: unknown) => v is T,
): DeviceDraft<T> {
  const me = useQuery(meQuery);
  const userId = me.data?.user.id ?? null;
  const key = userId ? draftKey(kind, userId, orgId, projectId) : null;
  useOutbox(); // re-render when "Edit" in the outbox puts a form back as this page's draft
  const store = browserStore();

  useEffect(() => {
    if (key && form) saveDraft(browserStore(), key, form);
  }, [key, form]);

  const kept = key && !form ? readDraft(store, key, valid) : null;

  return {
    kept,
    clear: () => {
      if (key) clearDraft(browserStore(), key);
    },
    saveOrQueue: async (post, item) => {
      const queue = () => {
        if (!userId || !key) throw new Error(QUEUE_FAILED);
        const ok = enqueue(browserStore(), {
          userId,
          kind,
          path: item.path,
          body: item.body,
          label: item.label,
          page: typeof location === "undefined" ? "" : location.pathname,
          draftKey: key,
          form: item.form,
        });
        if (!ok) throw new Error(QUEUE_FAILED);
        clearDraft(browserStore(), key);
        return "queued" as const;
      };
      if (typeof navigator !== "undefined" && navigator.onLine === false) return queue();
      try {
        const r = await post();
        if (key) clearDraft(browserStore(), key);
        return r;
      } catch (e) {
        if (isNetworkFailure(e)) return queue();
        throw e;
      }
    },
  };
}

const when = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/** "A daily report you started on this device was not saved" with Continue and Discard. */
export function KeptDraftNote<T>({
  what,
  kept,
  onContinue,
  onDiscard,
}: {
  what: string;
  kept: Draft<T>;
  onContinue: (form: T) => void;
  onDiscard: () => void;
}) {
  return (
    <div role="status" className="card flex flex-wrap items-center gap-2 text-sm">
      <span>
        {what} you were writing on this device ({when(kept.savedAt)}) has not been saved yet.
      </span>
      <button type="button" className="btn" onClick={() => onContinue(kept.form)}>
        Continue it
      </button>
      <button
        type="button"
        className="btn-secondary"
        onClick={() => {
          if (window.confirm(`Discard the unsaved ${what.toLowerCase().replace(/^an? /, "")}?`))
            onDiscard();
        }}
      >
        Discard
      </button>
    </div>
  );
}

/** Shown after a save that went to the outbox. */
export function QueuedNote({ what }: { what: string }) {
  return (
    <p role="status" className="card text-sm">
      No connection: {what} is kept on this device and goes to the server by itself when the signal
      is back. The list at the top of the page shows what is waiting.
    </p>
  );
}
