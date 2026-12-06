// /unsubscribe?o=&u=&t= — the affirmation reminder email's signed stop link, and
// /unsubscribe?list=getting-started&o=&u=&t= the getting-started reminders' one, and
// /unsubscribe?list=suspect-reminders&o=&u=&t= the suspect parts report-date email's. No sign-in needed.
// Loading the page changes nothing (mail scanners open links); the button sends the POST that turns
// the email off (src/worker/routes/unsubscribe.ts).
import type { ReminderUnsubscribeStatus } from "@shared/affirmation-reminders";
import { useEffect, useState } from "react";
import { ApiError, api } from "../lib/api";
import { btnCls, Card } from "../ui";
import { Alert, Centered } from "./Account";

export const isUnsubscribePath = (pathname: string) => /^\/unsubscribe\/?$/.test(pathname);

type State =
  | { kind: "loading" }
  | { kind: "ready" | "pending" | "done"; status: ReminderUnsubscribeStatus }
  | { kind: "error"; message: string };

type List = "affirmation-reminders" | "getting-started" | "suspect-reminders";

const WORDS: Record<
  List,
  { title: string; where: string; keeps: string; done: (org: string) => string }
> = {
  "affirmation-reminders": {
    title: "Affirmation reminder email",
    where: "on the Affirmations page",
    keeps:
      "your records, the dates on the Affirmations page and the calendar file stay as they are",
    done: (org) =>
      `You won't get affirmation reminders for ${org} any more. To turn them back on, sign in and tick the box on the Affirmations page.`,
  },
  "getting-started": {
    title: "Getting-started reminder emails",
    where: "under the getting-started checklist on the dashboard",
    keeps: "your records and the checklist on the dashboard stay as they are",
    done: (org) =>
      `You won't get getting-started reminders for ${org} any more. To turn them back on, sign in and tick the box under the checklist on the dashboard.`,
  },
  "suspect-reminders": {
    title: "Suspect parts report-date email",
    where: "on the Suspect and counterfeit parts card of the Suppliers tab",
    keeps: "your records and the report dates in the register stay as they are",
    done: (org) =>
      `You won't get suspect parts report-date emails for ${org} any more. To turn them back on, sign in and tick the box on the Suspect and counterfeit parts card of the Suppliers tab.`,
  },
};

function linkFromUrl(): { list: List; path: string | null } {
  const q = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const asked = q.get("list");
  const list: List =
    asked === "getting-started" || asked === "suspect-reminders" ? asked : "affirmation-reminders";
  const o = q.get("o");
  const u = q.get("u");
  const t = q.get("t");
  if (!o || !u || !t) return { list, path: null };
  return { list, path: `/api/unsubscribe/${list}?${new URLSearchParams({ o, u, t })}` };
}

export function UnsubscribePage() {
  const [{ list, path }] = useState(linkFromUrl);
  const words = WORDS[list];
  const invalid = `This link is not valid. Copy the whole link from the email, or sign in and turn the reminders off ${words.where}.`;
  const [state, setState] = useState<State>(
    path ? { kind: "loading" } : { kind: "error", message: invalid },
  );
  useEffect(() => {
    if (!path) return;
    api<ReminderUnsubscribeStatus>(path).then(
      (status) => setState({ kind: status.on ? "ready" : "done", status }),
      (e) =>
        setState({
          kind: "error",
          message: e instanceof ApiError && e.status === 404 ? invalid : String(e.message ?? e),
        }),
    );
  }, [path, invalid]);
  const org = (s: ReminderUnsubscribeStatus) => s.orgName ?? "this organization";
  const stop = async () => {
    if (!path || state.kind !== "ready") return;
    setState({ kind: "pending", status: state.status });
    try {
      const status = await api<ReminderUnsubscribeStatus>(path, { method: "POST" });
      setState({ kind: "done", status });
    } catch (e) {
      setState({ kind: "error", message: e instanceof Error ? e.message : String(e) });
    }
  };
  return (
    <Centered>
      <Card title={words.title}>
        <div className="space-y-3 text-sm text-stone-700">
          {state.kind === "loading" && <p>Loading…</p>}
          {state.kind === "error" && <Alert tone="error">{state.message}</Alert>}
          {(state.kind === "ready" || state.kind === "pending") && (
            <>
              <p>
                Stop the reminder emails for {org(state.status)}? Nothing else changes:{" "}
                {words.keeps}.
              </p>
              <button
                type="button"
                className={btnCls}
                disabled={state.kind === "pending"}
                onClick={stop}
              >
                Stop the reminders
              </button>
            </>
          )}
          {state.kind === "done" && <Alert tone="ok">{words.done(org(state.status))}</Alert>}
          <a href="/" className="text-sm text-brand-600 underline">
            Go to CMMC Workspace
          </a>
        </div>
      </Card>
    </Centered>
  );
}
