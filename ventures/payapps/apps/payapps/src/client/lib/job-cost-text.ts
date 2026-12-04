// Text shared by the job-cost page and the WIP schedule. It lives here, not in pages/job-cost.tsx,
// so the WIP page does not download the whole job-cost page (and the vendor and insurance chunks it
// pulls in) for one note and one formatter (docs/history/payapps-route-helpers-perf-2026-12-04.md).
import { formatCents } from "@shared/money";

export const JOB_COST_NOTE =
  "A working schedule worked by cost-to-cost percent complete, from the costs and budgets typed here and your sent pay applications. It is not a financial statement or accounting advice: review it with your accountant before it goes to a surety or a bank.";

export function overUnderText(cents: number | null): string {
  if (cents === null) return "—";
  if (cents === 0) return "Even";
  return cents > 0 ? `${formatCents(cents)} over billed` : `${formatCents(-cents)} under billed`;
}
