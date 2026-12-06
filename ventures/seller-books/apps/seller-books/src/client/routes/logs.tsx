// Mileage log and expenses.
import {
  EXPENSE_CATEGORIES,
  type MemberRole,
  PLATFORM_LABELS,
  type Platform,
  ROLE_RANK,
  SALE_CHANNELS,
} from "@shared/enums";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { ExpenseReceipts } from "../components/expense-receipts";
import { MileageImport } from "../components/mileage-import";
import { StatementImport } from "../components/statement-import";
import { type Vehicle, vehicleLabel } from "../components/vehicle-card";
import { api, dollarsToCents, orgPath, today, usd } from "../lib/api";
import { count } from "../lib/count";
import { useOrgId } from "./org";
import { ErrorText, useMe } from "./public";

interface Trip {
  id: string;
  date: string;
  purpose: string;
  startPlace: string | null;
  endPlace: string | null;
  milesTenths: number;
  roundTrip: boolean;
  /** Which of the year's vehicles; absent on an older response, meaning 1. */
  vehicle?: number;
}

export function MileagePage() {
  const orgId = useOrgId();
  const qc = useQueryClient();
  const year = new Date().getFullYear();
  const trips = useQuery({
    queryKey: ["mileage", orgId, year],
    queryFn: () =>
      api<{ items: Trip[]; totalMiles: number; trips: number }>(
        orgPath(orgId, `/mileage?from=${year}-01-01&to=${year}-12-31&limit=500`),
      ),
  });
  // The year's vehicles (Schedule C Part IV). With two or more, each new or imported trip names one.
  const vehicles = useQuery({
    queryKey: ["vehicles", orgId, year],
    queryFn: () =>
      api<{ vehicles: Vehicle[] }>(orgPath(orgId, `/reports/vehicle/${year}`)).then(
        (r) => r.vehicles ?? [],
      ),
  });
  const choices = [
    ...new Set([
      1,
      ...(vehicles.data ?? []).map((v) => v.vehicle ?? 1),
      ...(trips.data?.items ?? []).map((r) => r.vehicle ?? 1),
    ]),
  ].sort((a, b) => a - b);
  const nameOf = (n: number) => (vehicles.data ?? []).find((v) => (v.vehicle ?? 1) === n)?.name;
  const many = choices.length > 1;
  const [vehicle, setVehicle] = useState(1);
  const [t, setT] = useState({
    date: today(),
    purpose: "",
    startPlace: "",
    endPlace: "",
    miles: "",
    roundTrip: false,
  });
  const add = useMutation({
    mutationFn: () =>
      api(orgPath(orgId, "/mileage"), {
        method: "POST",
        body: {
          ...t,
          miles: Number(t.miles),
          vehicle,
          startPlace: t.startPlace || null,
          endPlace: t.endPlace || null,
        },
      }),
    onSuccess: () => {
      setT({ ...t, purpose: "", miles: "" });
      return qc.invalidateQueries();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(orgPath(orgId, `/mileage/${id}`), { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries(),
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Mileage log</h1>
      <p className="text-sm text-stone-600">
        Log business trips when you make them: sourcing runs, post office drops, supply shopping.
        Record the date, purpose and miles; the IRS expects a contemporaneous record.
      </p>
      {many ? (
        <label className="card flex flex-wrap items-center gap-2 text-sm">
          <span>Trips you add or import below are for</span>
          <select
            className="input w-auto"
            value={vehicle}
            onChange={(e) => setVehicle(Number(e.target.value))}
            data-testid="trip-vehicle"
          >
            {choices.map((n) => (
              <option key={n} value={n}>
                {vehicleLabel(n, nameOf(n))}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-xs text-stone-500">
          Drive more than one vehicle for the business? Add the second one under Part IV on the
          Schedule C page, and each trip can then name its vehicle.
        </p>
      )}
      <MileageImport orgId={orgId} vehicle={vehicle} />
      <form
        className="card grid gap-2 md:grid-cols-6"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <input
          className="input"
          type="date"
          required
          value={t.date}
          onChange={(e) => setT({ ...t, date: e.target.value })}
        />
        <input
          className="input md:col-span-2"
          placeholder="Purpose"
          required
          value={t.purpose}
          onChange={(e) => setT({ ...t, purpose: e.target.value })}
        />
        <input
          className="input"
          placeholder="From"
          value={t.startPlace}
          onChange={(e) => setT({ ...t, startPlace: e.target.value })}
        />
        <input
          className="input"
          placeholder="To"
          value={t.endPlace}
          onChange={(e) => setT({ ...t, endPlace: e.target.value })}
        />
        <input
          className="input"
          placeholder="Miles"
          inputMode="decimal"
          required
          value={t.miles}
          onChange={(e) => setT({ ...t, miles: e.target.value })}
        />
        <label className="text-sm md:col-span-2">
          <input
            type="checkbox"
            checked={t.roundTrip}
            onChange={(e) => setT({ ...t, roundTrip: e.target.checked })}
          />{" "}
          Round trip (counts the miles twice)
        </label>
        <button className="btn md:col-start-6" type="submit" disabled={add.isPending}>
          Add trip
        </button>
        <ErrorText error={add.error} />
      </form>
      <section className="card overflow-x-auto">
        <h2 className="mb-2 font-medium">
          {year}: {count(trips.data?.trips ?? 0, "trip")},{" "}
          {(trips.data?.totalMiles ?? 0).toFixed(1)} business miles
        </h2>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Purpose</th>
              <th>Route</th>
              <th className="num">Miles</th>
              {many && <th>Vehicle</th>}
              <th />
            </tr>
          </thead>
          <tbody>
            {trips.data?.items.map((r) => (
              <tr key={r.id}>
                <td>{r.date}</td>
                <td>{r.purpose}</td>
                <td>{[r.startPlace, r.endPlace].filter(Boolean).join(" → ")}</td>
                <td className="num">
                  {(r.milesTenths / 10).toFixed(1)}
                  {r.roundTrip && " ×2"}
                </td>
                {many && <td>{vehicleLabel(r.vehicle ?? 1, nameOf(r.vehicle ?? 1))}</td>}
                <td>
                  <button
                    type="button"
                    className="text-xs text-red-700 underline"
                    onClick={() => remove.mutate(r.id)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

interface Expense {
  id: string;
  date: string;
  category: string;
  amountCents: number;
  vendor: string | null;
  memo: string | null;
  platform: string | null;
  receiptCount?: number;
}

export function ExpensesPage() {
  const orgId = useOrgId();
  const qc = useQueryClient();
  const role = useMe().data?.memberships.find((m) => m.orgId === orgId)?.role;
  const canEdit = role != null && (ROLE_RANK[role as MemberRole] ?? 0) >= ROLE_RANK.editor;
  const [openReceipts, setOpenReceipts] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["expenses", orgId],
    queryFn: () => api<{ items: Expense[] }>(orgPath(orgId, "/expenses?limit=500")),
  });
  const [x, setX] = useState({
    date: today(),
    category: "supplies",
    amount: "",
    vendor: "",
    memo: "",
    platform: "",
  });
  const add = useMutation({
    mutationFn: () =>
      api(orgPath(orgId, "/expenses"), {
        method: "POST",
        body: {
          date: x.date,
          category: x.category,
          amountCents: dollarsToCents(x.amount),
          vendor: x.vendor || null,
          memo: x.memo || null,
          platform: x.platform || null,
        },
      }),
    onSuccess: () => {
      setX({ ...x, amount: "", vendor: "", memo: "" });
      return qc.invalidateQueries();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(orgPath(orgId, `/expenses/${id}`), { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries(),
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Expenses</h1>
      <p className="text-sm text-stone-600">
        Costs that are not in your marketplace reports: packaging, supplies, software, a storage
        unit. Don't enter inventory purchases here (add them under Inventory) or fees already in an
        imported report. Keep each receipt with its expense: open "Receipts" on its row to add a
        photo or PDF, and the year-end ZIP for your preparer carries them all.
      </p>
      <form
        className="card grid gap-2 md:grid-cols-6"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <input
          className="input"
          type="date"
          required
          value={x.date}
          onChange={(e) => setX({ ...x, date: e.target.value })}
        />
        <select
          className="input"
          value={x.category}
          onChange={(e) => setX({ ...x, category: e.target.value })}
        >
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <input
          className="input"
          placeholder="Amount"
          required
          value={x.amount}
          onChange={(e) => setX({ ...x, amount: e.target.value })}
        />
        <input
          className="input"
          placeholder="Vendor"
          value={x.vendor}
          onChange={(e) => setX({ ...x, vendor: e.target.value })}
        />
        <select
          className="input"
          value={x.platform}
          onChange={(e) => setX({ ...x, platform: e.target.value })}
        >
          <option value="">All platforms</option>
          {SALE_CHANNELS.map((p) => (
            <option key={p} value={p}>
              {PLATFORM_LABELS[p]}
            </option>
          ))}
        </select>
        <button className="btn" type="submit" disabled={add.isPending}>
          Add
        </button>
        <input
          className="input md:col-span-6"
          placeholder="Memo"
          value={x.memo}
          onChange={(e) => setX({ ...x, memo: e.target.value })}
        />
        {x.category === "equipment" && (
          <p className="text-sm text-stone-600 md:col-span-6">
            Equipment is something you keep and use, not sell: a camera, label printer, shelving or
            a laptop. Enter each item as its own expense. At $2,500 or less an item it goes on line
            27b (27a on 2024 and earlier forms) under the de minimis safe harbor (an election you
            attach to your return); over $2,500 it is depreciated on Form 4562 (line 13): the
            Schedule C worksheet works that out (bonus depreciation unless you choose section 179 or
            no bonus there) for your preparer to check.
          </p>
        )}
        <ErrorText error={add.error} />
      </form>
      <StatementImport orgId={orgId} />
      <section className="card overflow-x-auto">
        <table className="table table-stack">
          <thead>
            <tr>
              <th>Date</th>
              <th>Category</th>
              <th>Vendor</th>
              <th>Platform</th>
              <th className="num">Amount</th>
              <th>Receipts</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.data?.items.map((e) => (
              <Fragment key={e.id}>
                <tr>
                  <td>{e.date}</td>
                  <td data-label="Category">{e.category.replace(/_/g, " ")}</td>
                  <td data-label="Vendor">
                    {e.vendor}
                    {e.memo && <span className="ml-1 text-xs text-stone-500">{e.memo}</span>}
                  </td>
                  <td data-label="Platform">
                    {e.platform ? PLATFORM_LABELS[e.platform as Platform] : "—"}
                  </td>
                  <td data-label="Amount" className="num">
                    {usd(e.amountCents)}
                  </td>
                  <td data-label="Receipts">
                    <button
                      type="button"
                      className="text-xs underline"
                      aria-expanded={openReceipts === e.id}
                      onClick={() => setOpenReceipts(openReceipts === e.id ? null : e.id)}
                    >
                      {e.receiptCount
                        ? `${e.receiptCount} receipt${e.receiptCount > 1 ? "s" : ""}`
                        : canEdit
                          ? "Add"
                          : "None"}
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="text-xs text-red-700 underline"
                      onClick={() => remove.mutate(e.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
                {openReceipts === e.id && (
                  <tr>
                    <td colSpan={7}>
                      <ExpenseReceipts orgId={orgId} expenseId={e.id} canEdit={canEdit} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
