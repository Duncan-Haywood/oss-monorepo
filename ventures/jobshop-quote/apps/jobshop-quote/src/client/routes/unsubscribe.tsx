// /unsubscribe?list=onboarding&o=&u=&t= — the getting-started reminders' signed stop link (the
// worker builds it: services/onboarding-reminders.ts). No sign-in needed. Loading the page changes
// nothing (mail scanners open links); the button sends the POST that turns the reminders off
// (routes/unsubscribe.ts on the worker). Same flow as PayApps' pages/unsubscribe.tsx.
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button, Card } from "../components/ui";
import { ApiError, api } from "../lib/api";
import { Centered } from "./account";

interface Status {
  shopName: string | null;
  subscribed: boolean;
}

type State =
  | { kind: "loading" }
  | { kind: "ready"; status: Status }
  | { kind: "pending"; status: Status }
  | { kind: "done"; status: Status }
  | { kind: "error"; message: string };

/** The API path for the link in this page's query string, or null when part of it is missing. */
export function unsubscribeApiPath(search: string): string | null {
  const q = new URLSearchParams(search);
  const o = q.get("o");
  const u = q.get("u");
  const t = q.get("t");
  if (!o || !u || !t) return null;
  return `/api/unsubscribe/onboarding?${new URLSearchParams({ o, u, t }).toString()}`;
}

const failed = (e: unknown) =>
  e instanceof ApiError && e.status === 404
    ? "This link is not valid. Copy the whole link from the email, or turn the reminders off at the foot of the quote log after signing in."
    : "We couldn't reach the server. Check your connection and try again.";

export function UnsubscribePage() {
  const [path] = useState(() =>
    typeof window === "undefined" ? null : unsubscribeApiPath(window.location.search),
  );
  const [state, setState] = useState<State>(() =>
    path
      ? { kind: "loading" }
      : { kind: "error", message: "This link is missing part of its address." },
  );
  useEffect(() => {
    if (!path) return;
    api<Status>(path)
      .then((status) => setState({ kind: status.subscribed ? "ready" : "done", status }))
      .catch((e) => setState({ kind: "error", message: failed(e) }));
  }, [path]);

  const stop = async (status: Status) => {
    if (!path) return;
    setState({ kind: "pending", status });
    try {
      setState({ kind: "done", status: await api<Status>(path, { method: "POST" }) });
    } catch (e) {
      setState({ kind: "error", message: failed(e) });
    }
  };

  const shop = (s: Status) => s.shopName ?? "this shop";
  return (
    <Centered>
      <Card title="Getting-started reminders">
        <div className="flex flex-col gap-3">
          {state.kind === "loading" && <p className="text-sm text-stone-600">Checking the link…</p>}
          {state.kind === "error" && (
            <p role="alert" className="text-sm text-red-700">
              {state.message}
            </p>
          )}
          {(state.kind === "ready" || state.kind === "pending") && (
            <>
              <p className="text-sm text-stone-700">
                Stop the getting-started reminders for {shop(state.status)}? Nothing else changes:
                your account, RFQs, quotes and other emails stay as they are.
              </p>
              <Button disabled={state.kind === "pending"} onClick={() => stop(state.status)}>
                Stop the reminders
              </Button>
            </>
          )}
          {state.kind === "done" && (
            <p role="status" className="text-sm text-emerald-800">
              You won't get any more getting-started reminders for {shop(state.status)}. Account
              emails (password resets, invitations) and quote emails still come. To turn the
              reminders back on, sign in and use the switch at the foot of the quote log.
            </p>
          )}
          <Link to="/" className="text-sm text-sky-800 underline">
            Go to Job Shop Quote
          </Link>
        </div>
      </Card>
    </Centered>
  );
}
