// The SPRS deadline list. Its own module so the dashboard, which shows the same list, does not
// download the whole Affirmations page (and the CSV import code that page pulls in) to render it.
import type { AffirmationSchedule, Deadline } from "@shared/affirmation";

const TONE: Record<Deadline["state"], string> = {
  overdue: "border-red-200 bg-red-50 text-red-900",
  due_soon: "border-amber-200 bg-amber-50 text-amber-900",
  ok: "border-stone-200 bg-white text-stone-800",
};

export function dueText(d: Deadline) {
  if (d.daysLeft < 0) return `${-d.daysLeft} day${d.daysLeft === -1 ? "" : "s"} overdue`;
  if (d.daysLeft === 0) return "due today";
  return `in ${d.daysLeft} day${d.daysLeft === 1 ? "" : "s"}`;
}

export function DeadlineList({ schedule }: { schedule: AffirmationSchedule }) {
  return (
    <ul className="space-y-2">
      {schedule.deadlines.map((d) => (
        <li key={d.key} className={`rounded border p-2 text-sm ${TONE[d.state]}`}>
          <div className="flex flex-wrap justify-between gap-2">
            <span className="font-medium">{d.label}</span>
            <span>
              {d.due} · {dueText(d)}
            </span>
          </div>
          <p className="mt-1 text-xs opacity-80">{d.basis}</p>
        </li>
      ))}
    </ul>
  );
}
