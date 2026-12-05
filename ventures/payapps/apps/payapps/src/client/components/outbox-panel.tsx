// What waits on this device to be sent (lib/outbox.ts), under the offline banner on every page.
// It sends by itself when the app opens, when the browser says the connection is back, when the
// app comes back to the front, and every 30 s while something waits.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import {
  browserStore,
  editFromOutbox,
  flushOutbox,
  type OutboxItem,
  removeFromOutbox,
  retryOutboxItem,
  useOutbox,
} from "../lib/outbox";
import { useOnline } from "../lib/pwa";

const RETRY_MS = 30_000;

const sendItem = (item: OutboxItem) => api(item.path, { method: "POST", body: item.body });

export function OutboxPanel({ userId }: { userId: string }) {
  const all = useOutbox();
  const items = all.filter((i) => i.userId === userId);
  const waiting = items.filter((i) => !i.error).length;
  const online = useOnline();
  const qc = useQueryClient();
  const [sending, setSending] = useState(false);
  const [sentCount, setSentCount] = useState(0);

  const flush = async () => {
    setSending(true);
    try {
      const r = await flushOutbox(browserStore(), userId, sendItem);
      if (r.sent.length > 0) {
        setSentCount((n) => n + r.sent.length);
        await qc.invalidateQueries();
      }
    } finally {
      setSending(false);
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: flush reads the store each run
  useEffect(() => {
    if (!online || waiting === 0) return;
    void flush();
    const onFront = () => {
      if (document.visibilityState === "visible") void flush();
    };
    document.addEventListener("visibilitychange", onFront);
    const t = window.setInterval(() => void flush(), RETRY_MS);
    return () => {
      document.removeEventListener("visibilitychange", onFront);
      window.clearInterval(t);
    };
  }, [online, waiting, userId]);

  if (items.length === 0) {
    return sentCount > 0 ? (
      <div role="status" className="bg-emerald-50 px-4 py-1 text-center text-xs text-emerald-900">
        {sentCount === 1 ? "The item" : `All ${sentCount} items`} kept on this device went to the
        server.{" "}
        <button type="button" className="underline" onClick={() => setSentCount(0)}>
          OK
        </button>
      </div>
    ) : null;
  }

  return (
    <section
      aria-label="Kept on this device"
      className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-950"
    >
      <div className="mx-auto max-w-7xl space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <strong>
            {items.length === 1 ? "1 item is" : `${items.length} items are`} kept on this device,
            not on the server yet.
          </strong>
          <span>
            {waiting === 0
              ? "The server refused what is left: edit or discard it."
              : online
                ? sending
                  ? "Sending…"
                  : "Sending when the server answers."
                : "They go by themselves when the connection is back. Keep this app signed in."}
          </span>
          {online && waiting > 0 && !sending && (
            <button
              type="button"
              className="btn-secondary py-0.5 text-xs"
              onClick={() => void flush()}
            >
              Send now
            </button>
          )}
        </div>
        <ul className="space-y-1">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2">
              <a className="underline" href={i.page}>
                {i.label}
              </a>
              {i.error ? (
                <>
                  <span className="text-red-700">Not saved: {i.error}</span>
                  <a
                    className="btn-secondary py-0.5 text-xs"
                    href={i.page}
                    onClick={() => {
                      editFromOutbox(browserStore(), i.id);
                    }}
                  >
                    Edit
                  </a>
                  <button
                    type="button"
                    className="btn-secondary py-0.5 text-xs"
                    onClick={() => retryOutboxItem(browserStore(), i.id)}
                  >
                    Try again
                  </button>
                  <button
                    type="button"
                    className="btn-secondary py-0.5 text-xs"
                    onClick={() => {
                      if (window.confirm(`Discard ${i.label}? It was never saved on the server.`))
                        removeFromOutbox(browserStore(), i.id);
                    }}
                  >
                    Discard
                  </button>
                </>
              ) : (
                <span className="text-xs text-amber-800">waiting</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
