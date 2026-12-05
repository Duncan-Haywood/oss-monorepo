// "Add to cost" on an inventory item: materials, parts or hauling put into it after it was bought. Each is dated
// and kept as its own row, so the Schedule C worksheet puts materials on Part III line 38 and hauling or freight
// on line 39 in the year it was spent, and the item carries the amount into cost of goods sold when it sells or
// into closing inventory (line 41) while it waits (IRS Publication 334, "Cost of Goods Sold").
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { api, dollarsToCents, orgPath, today, usd } from "../lib/api";
import { ErrorText } from "../routes/public";

interface Addition {
  id: string;
  date: string;
  kind: "materials" | "other";
  amountCents: number;
  note: string | null;
}

export const ADDITION_KIND_LABEL: Record<Addition["kind"], string> = {
  materials: "Materials and parts (line 38)",
  other: "Hauling or freight in (line 39)",
};

export function AddedCost(props: {
  orgId: string;
  itemId: string;
  inStock: boolean;
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const path = orgPath(props.orgId, `/inventory/items/${props.itemId}/added-cost`);
  const list = useQuery({
    queryKey: ["cost-additions", props.orgId, props.itemId],
    queryFn: () => api<{ items: Addition[]; boughtCents: number; undatedCents: number }>(path),
  });
  const [form, setForm] = useState({
    amount: "",
    date: today(),
    kind: "materials" as Addition["kind"],
    note: "",
  });
  const [typo, setTypo] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: (body: Record<string, unknown>) => api(path, { method: "POST", body }),
    onSuccess: () => {
      setForm((f) => ({ ...f, amount: "", note: "" }));
      return qc.invalidateQueries();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`${path}/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries(),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTypo(null);
    let cents: number;
    try {
      cents = dollarsToCents(form.amount);
    } catch (err) {
      setTypo((err as Error).message);
      return;
    }
    if (cents <= 0) {
      setTypo("Type an amount above zero.");
      return;
    }
    add.mutate({ amountCents: cents, date: form.date, kind: form.kind, note: form.note || null });
  };
  const rows = list.data?.items ?? [];
  return (
    <div className="space-y-2 text-sm" data-testid="added-cost">
      <p className="text-xs text-stone-600">
        Paint, parts, fabric or a hauler you paid after buying it. Each amount is added to the
        item's cost, so it comes off when the item sells, and the Schedule C worksheet lists it on
        line 38 (materials) or 39 (hauling, freight) in the year you spent it. Your own time is not
        a cost.
        {list.data && <> Bought for {usd(list.data.boughtCents)}.</>}
        {list.data && list.data.undatedCents > 0 && (
          <>
            {" "}
            {usd(list.data.undatedCents)} added earlier with no date counts in the year it was
            bought.
          </>
        )}
      </p>
      {rows.length > 0 && (
        <ul className="space-y-1">
          {rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2">
              <span>{a.date}</span>
              <span className="num">{usd(a.amountCents)}</span>
              <span className="text-stone-600">{ADDITION_KIND_LABEL[a.kind]}</span>
              {a.note && <span className="text-stone-500">· {a.note}</span>}
              {props.canEdit && props.inStock && a.amountCents > 0 && (
                <button
                  type="button"
                  className="text-xs text-red-700 underline"
                  onClick={() => confirm("Remove this added cost?") && remove.mutate(a.id)}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {props.canEdit && props.inStock && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={submit}>
          <label className="flex flex-col text-xs">
            Amount
            <input
              className="input w-24"
              inputMode="decimal"
              placeholder="38.40"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              required
            />
          </label>
          <label className="flex flex-col text-xs">
            Date
            <input
              className="input"
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              required
            />
          </label>
          <label className="flex flex-col text-xs">
            What
            <select
              className="input"
              value={form.kind}
              onChange={(e) => setForm({ ...form, kind: e.target.value as Addition["kind"] })}
            >
              <option value="materials">{ADDITION_KIND_LABEL.materials}</option>
              <option value="other">{ADDITION_KIND_LABEL.other}</option>
            </select>
          </label>
          <label className="flex flex-col text-xs">
            Note
            <input
              className="input"
              placeholder="stain, new pulls"
              maxLength={200}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </label>
          <button type="submit" className="btn" disabled={add.isPending}>
            Add to cost
          </button>
        </form>
      )}
      {typo && <p className="text-xs text-red-700">{typo}</p>}
      <ErrorText error={list.error ?? add.error ?? remove.error} />
    </div>
  );
}
