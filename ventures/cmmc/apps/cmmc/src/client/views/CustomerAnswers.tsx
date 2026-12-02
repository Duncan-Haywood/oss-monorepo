// Answers to a prime's CMMC supplier questionnaire (src/shared/customer-answers.ts): each question
// with the answer the workspace's records give, the record it comes from, and what to fix first.
import type { AnswerState, CustomerAnswers } from "@shared/customer-answers";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { btnGhostCls, Card, ErrorText } from "../ui";

const STATE: Record<AnswerState, { label: string; cls: string }> = {
  answered: { label: "Answered", cls: "bg-emerald-50 text-emerald-800" },
  attention: { label: "Check before sending", cls: "bg-amber-50 text-amber-800" },
  not_recorded: { label: "Not recorded", cls: "bg-stone-100 text-stone-700" },
};

export function CustomerAnswersCard({ orgId }: { orgId: string }) {
  // Under the "affirmations" key, so recording or deleting an affirmation refreshes it.
  const q = useQuery({
    queryKey: ["affirmations", orgId, "customer-answers"],
    queryFn: () => api<CustomerAnswers>(`/api/orgs/${orgId}/customer-answers`),
  });
  const base = `/api/orgs/${orgId}/customer-answers`;
  return (
    <Card title="Answers for your customers' supplier questionnaires">
      <p className="mb-3 text-sm text-stone-600">
        Primes ask their suppliers the same questions every year: your CMMC status and SPRS score,
        when you affirmed, open POA&amp;M items, cloud services holding CUI, incident reporting and
        flow-down to your own suppliers. Each answer below is read from this workspace's records and
        names the tab it comes from; nothing is filled in that you have not recorded. SPRS is the
        record a prime checks, so make sure the two agree before you send.
      </p>
      <ErrorText error={q.error} />
      {q.data && (
        <>
          {q.data.open > 0 && (
            <p className="mb-3 text-sm text-amber-800">
              {q.data.open} answer{q.data.open === 1 ? " needs" : "s need"} a look before you send
              them.
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-stone-500">
                <tr>
                  <th className="py-1 pr-3">Question</th>
                  <th className="py-1 pr-3">Answer</th>
                  <th className="py-1">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 align-top">
                {q.data.answers.map((a) => (
                  <tr key={a.key}>
                    <td className="py-2 pr-3">
                      <div className="font-medium text-stone-800">{a.question}</div>
                      <div className="text-xs text-stone-500">{a.basis}</div>
                    </td>
                    <td className="py-2 pr-3">
                      <div>{a.answer}</div>
                      <div className="text-xs text-stone-500">From: {a.source}</div>
                      {a.fix && <div className="mt-1 text-xs text-amber-800">{a.fix}</div>}
                    </td>
                    <td className="py-2">
                      <span
                        className={`whitespace-nowrap rounded px-2 py-0.5 text-xs ${STATE[a.state].cls}`}
                      >
                        {STATE[a.state].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <a className={btnGhostCls} href={`${base}.docx`}>
              Download for the prime (Word)
            </a>
            <a className={btnGhostCls} href={`${base}.csv`}>
              Download with sources and to-dos (CSV)
            </a>
          </div>
        </>
      )}
    </Card>
  );
}
