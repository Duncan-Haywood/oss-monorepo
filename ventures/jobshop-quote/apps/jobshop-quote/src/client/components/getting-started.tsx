// The getting-started checklist above the quote log (src/shared/getting-started.ts). Shown until the
// required steps are done; "Hide" keeps it out of the way in this browser only.
import type { GettingStartedEmailsDto } from "@shared/api";
import type {
  GettingStarted,
  GettingStartedStep,
  GettingStartedTarget,
} from "@shared/getting-started";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { api, orgApi, queryClient } from "../lib/api";
import { Card } from "./ui";

const hideKey = (orgId: string) => `jobshop.getting-started.hidden.${orgId}`;

function readHidden(orgId: string) {
  try {
    return window.localStorage.getItem(hideKey(orgId)) === "1";
  } catch {
    return false;
  }
}

export function GettingStartedCard({ orgId }: { orgId: string }) {
  const q = useQuery({
    queryKey: ["getting-started", orgId],
    queryFn: () => api<GettingStarted>(orgApi(orgId, "/getting-started")),
    // Steps are done on other pages: check again every time the quote log opens.
    staleTime: 0,
  });
  const [hidden, setHidden] = useState(() => readHidden(orgId));
  const data = q.data;
  if (!data || data.complete || hidden) return null;
  const next = data.steps.find((s) => !s.done && !s.optional);
  return (
    <section aria-label="Getting started" data-testid="getting-started">
      <Card
        title="Getting started"
        actions={
          <span className="flex items-baseline gap-3 text-sm text-stone-600">
            {data.requiredDone} of {data.requiredTotal} done
            <button
              type="button"
              className="text-xs underline"
              onClick={() => {
                try {
                  window.localStorage.setItem(hideKey(orgId), "1");
                } catch {
                  // Storage blocked: hide for this visit only.
                }
                setHidden(true);
              }}
            >
              Hide
            </button>
          </span>
        }
      >
        <ol className="flex flex-col gap-2 text-sm">
          {data.steps.map((s) => (
            <li key={s.key} className="flex gap-2" data-step={s.key} data-done={s.done}>
              <span
                aria-hidden="true"
                className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                  s.done
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-stone-400 text-transparent"
                }`}
              >
                ✓
              </span>
              <div className="min-w-0">
                <p
                  className={s.done ? "text-stone-500 line-through" : "font-medium text-stone-900"}
                >
                  <span className="sr-only">{s.done ? "Done: " : "To do: "}</span>
                  {s.title}
                  {s.optional && !s.done && (
                    <span className="ml-1 text-xs font-normal text-stone-500">(optional)</span>
                  )}
                </p>
                <p className="text-stone-600">{s.detail}</p>
                {s.target && showLink(s, next) && (
                  <StepLink
                    orgId={orgId}
                    target={s.target}
                    primary={s === next}
                    label={s === next ? "Do this next" : "Go"}
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </section>
  );
}

/**
 * A link on the next required step, and on optional steps that can be done any time (the team,
 * QuickBooks, a quote waiting on the customer). Later required steps wait on the earlier ones, so a
 * link there would only lead to the same place as "Do this next".
 */
function showLink(s: GettingStartedStep, next: GettingStartedStep | undefined) {
  if (s === next) return true;
  if (!s.optional) return false;
  return s.key !== "outcome" || s.target?.page === "quote";
}

function StepLink({
  orgId,
  target,
  primary,
  label,
}: {
  orgId: string;
  target: GettingStartedTarget;
  primary: boolean;
  label: string;
}) {
  const className = primary
    ? "mt-1 inline-block rounded bg-stone-900 px-2 py-1 text-xs font-medium text-white"
    : "text-xs text-sky-800 underline";
  switch (target.page) {
    case "rate-card":
      return (
        <Link to="/app/$orgId/rate-card" params={{ orgId }} className={className}>
          {label}
        </Link>
      );
    case "rfqs":
      return (
        <Link to="/app/$orgId/rfqs" params={{ orgId }} className={className}>
          {label}
        </Link>
      );
    case "rfq":
      return (
        <Link
          to="/app/$orgId/rfqs/$rfqId"
          params={{ orgId, rfqId: target.rfqId }}
          className={className}
        >
          {label}
        </Link>
      );
    case "quote":
      return (
        <Link
          to="/app/$orgId/quotes/$quoteId"
          params={{ orgId, quoteId: target.quoteId }}
          className={className}
        >
          {label}
        </Link>
      );
    case "team":
      return (
        <Link to="/app/$orgId/team" params={{ orgId }} className={className}>
          {label}
        </Link>
      );
  }
}

/**
 * The owner's own getting-started reminders (services/onboarding-reminders.ts): at most two emails
 * while the shop has no RFQ or no quote sent. Only owners are sent them, so only owners see it, and
 * only while the checklist is open. It sits under the quote log, not in the card, so hiding the card
 * does not hide the switch.
 */
export function GettingStartedEmails({ orgId }: { orgId: string }) {
  const gs = useQuery({
    queryKey: ["getting-started", orgId],
    queryFn: () => api<GettingStarted>(orgApi(orgId, "/getting-started")),
    staleTime: 0,
  });
  const key = ["getting-started-emails", orgId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<GettingStartedEmailsDto>(orgApi(orgId, "/notifications/getting-started")),
  });
  const save = useMutation({
    mutationFn: (gettingStarted: boolean) =>
      api<GettingStartedEmailsDto>(orgApi(orgId, "/notifications/getting-started"), {
        method: "PUT",
        body: { gettingStarted },
      }),
    onSuccess: (dto) => queryClient.setQueryData(key, dto),
  });
  if (!q.data?.sentToRole || !gs.data || gs.data.complete) return null;
  return (
    <label className="mt-3 flex items-center gap-2 border-t border-stone-100 pt-3 text-sm text-stone-700">
      <input
        type="checkbox"
        checked={q.data.gettingStarted}
        disabled={save.isPending}
        onChange={(e) => save.mutate(e.target.checked)}
      />
      Email me a reminder of the next step if the shop has no RFQ in after 3 days, or no quote sent
      after 5 (two emails at most)
    </label>
  );
}
