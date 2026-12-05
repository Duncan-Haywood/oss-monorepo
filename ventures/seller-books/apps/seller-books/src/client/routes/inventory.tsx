// Inventory: lots (bulk buys, cost spread over items) and single items.
import { nearestYearWithRows, yearChoices, yearsOf } from "@shared/books-span";
import { type MemberRole, ROLE_RANK } from "@shared/enums";
import { parseLotLines, receiptDifference, receiptLines } from "@shared/lot-lines";
import { centsToField } from "@shared/receipt-read";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { AddedCost } from "../components/added-cost";
import { PurchaseReceipts, uploadReceipt } from "../components/expense-receipts";
import { ReceiptPhotoReader } from "../components/receipt-photo-reader";
import { SheetImport } from "../components/sheet-import";
import { StockCount } from "../components/stock-count";
import { api, dollarsToCents, orgPath, today, usd } from "../lib/api";
import { useOrgId } from "./org";
import { ErrorText, useMe } from "./public";

type Split = "even" | "value" | "receipt";

interface Lot {
  id: string;
  name: string;
  acquiredDate: string;
  vendor: string | null;
  totalCostCents: number;
  splitBy: Split;
  missingValueCount: number;
  missingReceiptPriceCount: number;
  itemCount: number;
  soldCount: number;
  unallocatedCents: number;
  receiptCount: number;
}

interface Item {
  id: string;
  title: string;
  sku: string | null;
  source: string | null;
  acquiredDate: string;
  costCents: number;
  costIsManual: boolean;
  /** Parts of the cost added after buying it ("Add to cost"): Schedule C lines 38 and 39. */
  materialsCents: number;
  otherCostsCents: number;
  estimatedValueCents: number | null;
  /** Its price on its lot's receipt, before tax: weights its share of a lot split by receipt. */
  receiptPriceCents: number | null;
  /** Set when a written-off item was donated: its value that day. */
  donatedValueCents: number | null;
  /** Set when it went back to the store in a later year than it was bought: the refund. */
  storeRefundCents?: number | null;
  lotId: string | null;
  /** Set on a copy a refund brought back into stock. */
  returnSaleId: string | null;
  status: string;
  disposedDate: string | null;
  receiptCount: number;
  /** Receipts on the item's lot, which cover its cost too. */
  lotReceiptCount: number;
}

interface Proof {
  year: number;
  items: number;
  covered: number;
  coveredCents: number;
  /** Covered only by files marked as rebuilt records. */
  rebuiltOnly: number;
  rebuiltOnlyCents: number;
  zeroCost: number;
  missing: number;
  missingCents: number;
  missingItems: {
    id: string;
    title: string;
    sku: string | null;
    acquiredDate: string;
    costCents: number;
  }[];
}

/**
 * How much of the year's stock purchases has a receipt behind it (a lot's receipt covers its items), and
 * the costliest items with none, so the seller knows which receipts to find or photograph.
 */
function PurchaseProof({
  orgId,
  stockYears,
}: {
  orgId: string;
  /** Years with stock bought in them (refund copies left out, as the proof leaves them out). */
  stockYears: number[];
}) {
  const [year, setYear] = useState(() => new Date().getFullYear());
  // In tax season the year on screen is the new one, with nothing bought yet: offer the year that has stock.
  const other = nearestYearWithRows(
    stockYears.filter((y) => y !== year),
    year,
  );
  const proof = useQuery({
    queryKey: ["items", orgId, "proof", year],
    queryFn: () => api<Proof>(orgPath(orgId, `/inventory/receipts/proof?year=${year}`)),
  });
  const p = proof.data;
  return (
    <section className="card space-y-2" aria-labelledby="proof-h">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="proof-h" className="font-medium">
          Receipts for what you paid
        </h2>
        <select
          className="input w-auto py-0 text-sm"
          aria-label="Year"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        >
          {yearChoices(new Date().getFullYear(), stockYears).map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
      <p className="text-sm text-stone-600">
        Cost of goods is usually a reseller's largest deduction. IRS Publication 583 asks for
        documents that show the amount paid and that it was for inventory: a receipt, an invoice, a
        card slip or a canceled check. Attach one (a photo is fine) to the lot it paid for, which
        covers every item in it, or to an item bought on its own.
      </p>
      {p && p.items === 0 && (
        <div className="text-sm text-stone-600" data-testid="proof-empty">
          <p>
            No stock bought in {p.year} is in the books.
            {other != null && ` Your stock was bought in ${stockYears.join(", ")}.`}
          </p>
          {other != null && (
            <button type="button" className="btn-secondary mt-2" onClick={() => setYear(other)}>
              Show {other}
            </button>
          )}
        </div>
      )}
      {p && p.items > 0 && (
        <>
          <p className="text-sm">
            <strong>
              {p.covered} of {p.items - p.zeroCost}
            </strong>{" "}
            item{p.items - p.zeroCost === 1 ? "" : "s"} bought in {p.year} with a cost have a
            receipt ({usd(p.coveredCents)}).{" "}
            {p.missing > 0 ? (
              <span className="text-accent-700">
                {p.missing} have none: {usd(p.missingCents)} of cost with no receipt attached.
              </span>
            ) : (
              "Every one is covered."
            )}
          </p>
          {p.rebuiltOnly > 0 && (
            <p className="text-sm text-stone-600">
              {p.rebuiltOnly} of the covered item{p.rebuiltOnly === 1 ? "" : "s"} (
              {usd(p.rebuiltOnlyCents)}) {p.rebuiltOnly === 1 ? "has" : "have"} only a rebuilt
              record, not the seller's receipt. Keep the statement, listing or note it was built
              from; the year-end ZIP names each rebuilt file.
            </p>
          )}
          {p.missingItems.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm underline">
                The costliest items with no receipt
              </summary>
              <ul className="mt-1 space-y-0.5 text-sm">
                {p.missingItems.map((i) => (
                  <li key={i.id}>
                    {i.acquiredDate} · {i.title}
                    {i.sku && <span className="text-xs text-stone-500"> {i.sku}</span>} ·{" "}
                    {usd(i.costCents)}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}

export function InventoryPage() {
  const orgId = useOrgId();
  const qc = useQueryClient();
  const role = useMe().data?.memberships.find((m) => m.orgId === orgId)?.role;
  const canEdit = role != null && (ROLE_RANK[role as MemberRole] ?? 0) >= ROLE_RANK.editor;
  const [openReceipts, setOpenReceipts] = useState<string | null>(null);
  const [openAdded, setOpenAdded] = useState<string | null>(null);
  const receiptsButton = (id: string, n: number, covered = 0) => (
    <button
      type="button"
      className="text-xs underline"
      aria-expanded={openReceipts === id}
      onClick={() => setOpenReceipts(openReceipts === id ? null : id)}
    >
      {n ? `${n} receipt${n > 1 ? "s" : ""}` : covered ? "Lot's receipt" : canEdit ? "Add" : "None"}
    </button>
  );
  const lots = useQuery({
    queryKey: ["lots", orgId],
    queryFn: () => api<{ items: Lot[] }>(orgPath(orgId, "/inventory/lots")),
  });
  const items = useQuery({
    queryKey: ["items", orgId, "all"],
    queryFn: () => api<{ items: Item[] }>(orgPath(orgId, "/inventory/items?limit=500")),
  });

  // New lot: name, date, cost, one item per line ("title | SKU | optional cost | optional expected price").
  const [lot, setLot] = useState({
    name: "",
    acquiredDate: today(),
    cost: "",
    vendor: "",
    splitBy: "even" as Split,
    lines: "",
  });
  // A receipt photo read into the form (ReceiptPhotoReader), kept with the new lot as its receipt.
  const [lotPhoto, setLotPhoto] = useState<{ file: File; keep: boolean } | null>(null);
  const addLot = useMutation({
    mutationFn: async () => {
      const res = await api<{ id: string; warnings: string[] }>(orgPath(orgId, "/inventory/lots"), {
        method: "POST",
        body: {
          name: lot.name,
          acquiredDate: lot.acquiredDate,
          vendor: lot.vendor || null,
          totalCostCents: dollarsToCents(lot.cost),
          splitBy: lot.splitBy,
          items:
            lot.splitBy === "receipt"
              ? receiptLines(parseLotLines(lot.lines))
              : parseLotLines(lot.lines),
        },
      });
      if (lotPhoto?.keep) {
        try {
          await uploadReceipt(orgId, `/inventory/lots/${res.id}`, lotPhoto.file);
        } catch (e) {
          const why = e instanceof Error ? e.message : String(e);
          return {
            ...res,
            warnings: [
              ...res.warnings,
              `The lot was added, but its receipt photo was not kept (${why}). Add it from the lot's Receipt button.`,
            ],
          };
        }
      }
      return res;
    },
    onSuccess: () => {
      setLotPhoto(null);
      setLot({
        name: "",
        acquiredDate: today(),
        cost: "",
        vendor: "",
        splitBy: lot.splitBy,
        lines: "",
      });
      return qc.invalidateQueries();
    },
  });

  const [item, setItem] = useState({
    title: "",
    sku: "",
    source: "",
    acquiredDate: today(),
    cost: "",
    lotId: "",
  });
  const addItem = useMutation({
    mutationFn: () =>
      api(orgPath(orgId, "/inventory/items"), {
        method: "POST",
        body: {
          title: item.title,
          sku: item.sku || null,
          source: item.source || null,
          acquiredDate: item.acquiredDate,
          costCents: item.cost ? dollarsToCents(item.cost) : null,
          lotId: item.lotId || null,
        },
      }),
    onSuccess: () => {
      setItem({ title: "", sku: "", source: "", acquiredDate: today(), cost: "", lotId: "" });
      return qc.invalidateQueries();
    },
  });

  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api(orgPath(orgId, `/inventory/items/${id}`), { method: "PATCH", body }),
    onSuccess: () => qc.invalidateQueries(),
  });
  const updateLot = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api<{ warnings: string[] }>(orgPath(orgId, `/inventory/lots/${id}`), {
        method: "PATCH",
        body,
      }),
    onSuccess: () => qc.invalidateQueries(),
  });
  const setExpected = (i: Item) => {
    const typed = prompt(
      `Expected selling price for "${i.title}" (blank clears it)`,
      i.estimatedValueCents != null ? (i.estimatedValueCents / 100).toFixed(2) : "",
    );
    if (typed === null) return;
    let cents: number | null = null;
    try {
      cents = typed.trim() ? dollarsToCents(typed) : null;
    } catch (e) {
      alert((e as Error).message);
      return;
    }
    update.mutate({ id: i.id, body: { estimatedValueCents: cents } });
  };
  // An item in a lot split by receipt: its price on the receipt, before tax, which weights its share.
  const setReceiptPrice = (i: Item) => {
    const typed = prompt(
      `Price of "${i.title}" on the receipt, before tax (blank clears it)`,
      i.receiptPriceCents != null ? (i.receiptPriceCents / 100).toFixed(2) : "",
    );
    if (typed === null) return;
    let cents: number | null = null;
    try {
      cents = typed.trim() ? dollarsToCents(typed) : null;
    } catch (e) {
      alert((e as Error).message);
      return;
    }
    update.mutate({ id: i.id, body: { receiptPriceCents: cents } });
  };
  // A donation is a write-off with a value: asked for the day given and what the item was worth then
  // (Publication 526 needs both for stock from opening inventory). Blank value on a donated item undoes it.
  const markDonated = (i: Item) => {
    const date =
      i.status === "written_off"
        ? i.disposedDate
        : prompt(`Day "${i.title}" was donated (YYYY-MM-DD)`, today());
    if (!date) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      alert("Type the date as YYYY-MM-DD.");
      return;
    }
    const typed = prompt(
      `What "${i.title}" was worth when you gave it (fair market value: what it would sell for, used)${i.donatedValueCents != null ? "; blank undoes the donation" : ""}`,
      i.donatedValueCents != null ? (i.donatedValueCents / 100).toFixed(2) : "",
    );
    if (typed === null) return;
    let cents: number | null = null;
    try {
      cents = typed.trim() ? dollarsToCents(typed) : null;
    } catch (e) {
      alert((e as Error).message);
      return;
    }
    if (cents == null && i.donatedValueCents == null) return;
    update.mutate({
      id: i.id,
      body:
        i.status === "written_off"
          ? { donatedValueCents: cents }
          : { status: "written_off", disposedDate: date, donatedValueCents: cents },
    });
  };
  const removeItem = useMutation({
    mutationFn: (id: string) => api(orgPath(orgId, `/inventory/items/${id}`), { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries(),
  });

  // "Returned to the store": the item leaves and its lot's total drops by the refund (tax included), in one
  // step; the rest of the lot is split again (POST .../return-to-store). A return in a later year than the
  // lot leaves the lot alone: the item is written off that day and the refund lowers that year's purchases.
  const returnToStore = useMutation({
    mutationFn: (v: { id: string; refundCents: number; date: string }) =>
      api<{
        keptInLotCents: number;
        totalCostCents: number;
        laterYear?: boolean;
        purchasesLoweredInYear?: number;
      }>(orgPath(orgId, `/inventory/items/${v.id}/return-to-store`), {
        method: "POST",
        body: { refundCents: v.refundCents, date: v.date },
      }),
    onSuccess: (r, v) => {
      qc.invalidateQueries();
      if (r.laterYear)
        alert(
          `Recorded as a return in ${r.purchasesLoweredInYear}: the lot's year stays as it was, and ${usd(v.refundCents)} comes off ${r.purchasesLoweredInYear}'s purchases (Schedule C line 36).`,
        );
    },
  });
  const askReturn = (i: Item) => {
    const date = prompt(`Day "${i.title}" went back to the store (YYYY-MM-DD)`, today());
    if (!date) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      alert("Type the date as YYYY-MM-DD.");
      return;
    }
    const typed = prompt(
      `What the store gave back for "${i.title}", sales tax included (its share of the lot is ${usd(i.costCents)})`,
      (i.costCents / 100).toFixed(2),
    );
    if (typed === null || !typed.trim()) return;
    let refundCents: number;
    try {
      refundCents = dollarsToCents(typed);
    } catch (e) {
      alert((e as Error).message);
      return;
    }
    returnToStore.mutate({ id: i.id, refundCents, date });
  };

  const lotName = (id: string | null) => lots.data?.items.find((l) => l.id === id)?.name ?? "";
  const lotSplit = (id: string) => lots.data?.items.find((l) => l.id === id)?.splitBy;
  // The new receipt lot's tax (or discount): what its total adds to the lines' shelf prices.
  const receiptNote = (() => {
    if (lot.splitBy !== "receipt") return "";
    let diff: number | null = null;
    try {
      diff = receiptDifference(dollarsToCents(lot.cost), parseLotLines(lot.lines));
    } catch {
      return "";
    }
    if (diff == null) return "";
    if (diff === 0) return "The prices add up to the total.";
    return diff > 0
      ? `The total is ${usd(diff)} more than the prices: that tax goes into the items' costs.`
      : `The total is ${usd(-diff)} less than the prices: that discount comes off the items' costs.`;
  })();
  // Sources already in the books, offered as suggestions so one store keeps one spelling (the stock
  // report groups by it, ignoring case and spacing).
  const knownSources = [
    ...new Set(
      [
        ...(items.data?.items.map((i) => i.source) ?? []),
        ...(lots.data?.items.map((l) => l.vendor) ?? []),
      ].flatMap((v) => (v?.trim() ? [v.trim()] : [])),
    ),
  ].sort((a, b) => a.localeCompare(b));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Inventory &amp; cost of goods</h1>
      <SheetImport orgId={orgId} />
      <StockCount orgId={orgId} />
      <PurchaseProof
        orgId={orgId}
        stockYears={yearsOf(
          items.data?.items.filter((i) => i.returnSaleId == null).map((i) => i.acquiredDate) ?? [],
        )}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <form
          className="card space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            addLot.mutate();
          }}
        >
          <h2 className="font-medium">Add a lot (bin, pallet, estate-sale haul)</h2>
          <ReceiptPhotoReader
            today={today()}
            onRead={(r, file) => {
              setLot((l) => ({
                ...l,
                cost: r.total ? centsToField(r.total.value) : l.cost,
                acquiredDate: r.date?.value ?? l.acquiredDate,
                vendor: l.vendor || r.store?.value || "",
                name: l.name || [r.store?.value, r.date?.value].filter(Boolean).join(" ") || "",
              }));
              setLotPhoto({ file, keep: true });
            }}
          />
          {lotPhoto && (
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={lotPhoto.keep}
                onChange={(e) => setLotPhoto({ ...lotPhoto, keep: e.target.checked })}
              />
              Keep it with the lot as its receipt ({lotPhoto.file.name})
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <input
              className="input"
              placeholder="Lot name"
              required
              value={lot.name}
              onChange={(e) => setLot({ ...lot, name: e.target.value })}
            />
            <input
              className="input"
              type="date"
              required
              value={lot.acquiredDate}
              onChange={(e) => setLot({ ...lot, acquiredDate: e.target.value })}
            />
            <input
              className="input"
              placeholder="Total cost, e.g. 120.00"
              required
              value={lot.cost}
              onChange={(e) => setLot({ ...lot, cost: e.target.value })}
            />
            <input
              className="input"
              placeholder="Where (optional)"
              value={lot.vendor}
              onChange={(e) => setLot({ ...lot, vendor: e.target.value })}
            />
            <label className="col-span-2 text-sm">
              <span className="mr-2">Split the cost</span>
              <select
                className="input inline-block w-auto"
                value={lot.splitBy}
                onChange={(e) => setLot({ ...lot, splitBy: e.target.value as Split })}
              >
                <option value="even">evenly over the items</option>
                <option value="value">by what each item should sell for</option>
                <option value="receipt">by each item's price on the receipt (tax spread)</option>
              </select>
            </label>
          </div>
          <textarea
            className="input h-28 font-mono text-xs"
            placeholder={
              lot.splitBy === "receipt"
                ? "One item per line: title | SKU | price on the receipt\nLego set | LEGO-1 | 39.99\nBlender | BLEND-1 | 24.97"
                : lot.splitBy === "value"
                  ? "One item per line: title | SKU | cost (optional) | expected price\nWool coat | COAT-1 | | 120.00\nLevi's 501 | JEANS-1 | | 35.00"
                  : "One item per line: title | SKU | cost (optional)\nLevi's 501 | JEANS-1\nPyrex bowl | PYREX-2 | 15.00"
            }
            value={lot.lines}
            onChange={(e) => setLot({ ...lot, lines: e.target.value })}
          />
          <p className="text-xs text-stone-500">
            {lot.splitBy === "receipt"
              ? `Type the receipt's total, tax included and coupons taken off, as the lot's cost, and each line's shelf price. The total is shared in proportion to those prices, so each item's part of the sales tax and the discounts is in its own cost (IRS Publication 334: sales tax on merchandise bought for resale is part of its cost). ${receiptNote}`
              : lot.splitBy === "value"
                ? "Items without a cost share what is left of the lot cost in proportion to their expected price, so a $40 bin holding one $200 coat and twenty $5 shirts puts $26.67 on the coat rather than $1.90. Until every item has a price the lot is split evenly."
                : "Items without a cost share what is left of the lot cost evenly."}{" "}
            Lines can be pasted from a spreadsheet (title, SKU, cost, expected price columns). Use
            the same SKU (custom label) you list with, and imported sales link to the item
            automatically.
          </p>
          <button className="btn" type="submit" disabled={addLot.isPending}>
            Add lot
          </button>
          <ErrorText error={addLot.error} />
          {addLot.data?.warnings.map((w) => (
            <p key={w} className="text-sm text-accent-700">
              {w}
            </p>
          ))}
        </form>
        <form
          className="card space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            addItem.mutate();
          }}
        >
          <h2 className="font-medium">Add a single item</h2>
          <div className="grid grid-cols-2 gap-2">
            <input
              className="input"
              placeholder="Title"
              required
              value={item.title}
              onChange={(e) => setItem({ ...item, title: e.target.value })}
            />
            <input
              className="input"
              placeholder="SKU (optional)"
              value={item.sku}
              onChange={(e) => setItem({ ...item, sku: e.target.value })}
            />
            <input
              className="input"
              type="date"
              value={item.acquiredDate}
              onChange={(e) => setItem({ ...item, acquiredDate: e.target.value })}
            />
            <input
              className="input"
              placeholder="Cost, e.g. 4.99"
              value={item.cost}
              onChange={(e) => setItem({ ...item, cost: e.target.value })}
            />
            <input
              className="input col-span-2"
              placeholder={
                item.lotId
                  ? "Where bought (optional; else the lot's vendor)"
                  : "Where bought (optional)"
              }
              aria-label="Where bought"
              list="item-sources"
              maxLength={200}
              value={item.source}
              onChange={(e) => setItem({ ...item, source: e.target.value })}
            />
            <datalist id="item-sources">
              {knownSources.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <select
              className="input col-span-2"
              value={item.lotId}
              onChange={(e) => setItem({ ...item, lotId: e.target.value })}
            >
              <option value="">Not part of a lot</option>
              {lots.data?.items.map((l) => (
                <option key={l.id} value={l.id}>
                  Add to lot: {l.name}
                </option>
              ))}
            </select>
          </div>
          <button className="btn" type="submit" disabled={addItem.isPending}>
            Add item
          </button>
          <ErrorText error={addItem.error} />
        </form>
      </div>

      <section className="card overflow-x-auto">
        <h2 className="mb-2 font-medium">Lots</h2>
        <table className="table table-stack">
          <thead>
            <tr>
              <th>Lot</th>
              <th>Bought</th>
              <th className="num">Cost</th>
              <th>Split</th>
              <th className="num">Items</th>
              <th className="num">Sold</th>
              <th className="num">Not assigned to items</th>
              <th>Receipt</th>
            </tr>
          </thead>
          <tbody>
            {lots.data?.items.map((l) => (
              <Fragment key={l.id}>
                <tr>
                  <td>
                    {l.name}
                    {l.vendor && <span className="ml-1 text-xs text-stone-500">{l.vendor}</span>}
                  </td>
                  <td data-label="Bought">{l.acquiredDate}</td>
                  <td data-label="Cost" className="num">
                    {usd(l.totalCostCents)}
                  </td>
                  <td data-label="Split">
                    <div>
                      <select
                        className="input w-auto py-0 text-xs"
                        aria-label={`How ${l.name}'s cost is split`}
                        value={l.splitBy}
                        onChange={(e) =>
                          updateLot.mutate({ id: l.id, body: { splitBy: e.target.value } })
                        }
                      >
                        <option value="even">evenly</option>
                        <option value="value">by expected price</option>
                        <option value="receipt">by receipt price</option>
                      </select>
                      {l.splitBy === "receipt" && l.missingReceiptPriceCount > 0 && (
                        <span className="ml-1 text-xs text-accent-700">
                          evenly until {l.missingReceiptPriceCount} more{" "}
                          {l.missingReceiptPriceCount === 1 ? "item has" : "items have"} a receipt
                          price
                        </span>
                      )}
                      {l.splitBy === "value" && l.missingValueCount > 0 && (
                        <span className="ml-1 text-xs text-accent-700">
                          evenly until {l.missingValueCount} more{" "}
                          {l.missingValueCount === 1 ? "item has" : "items have"} a price
                        </span>
                      )}
                    </div>
                  </td>
                  <td data-label="Items" className="num">
                    {l.itemCount}
                  </td>
                  <td data-label="Sold" className="num">
                    {l.soldCount}
                  </td>
                  <td
                    data-label="Not assigned to items"
                    className={`num ${l.unallocatedCents ? "text-accent-700" : ""}`}
                  >
                    {usd(l.unallocatedCents)}
                  </td>
                  <td data-label="Receipt">{receiptsButton(l.id, l.receiptCount)}</td>
                </tr>
                {openReceipts === l.id && (
                  <tr>
                    <td colSpan={8}>
                      <PurchaseReceipts
                        orgId={orgId}
                        target={{ kind: "lot", id: l.id }}
                        canEdit={canEdit}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {lots.data?.items.length === 0 && (
          <p className="text-sm text-stone-600" data-testid="lots-empty">
            No lots yet. A lot is one purchase of many things (a bin, a pallet, an estate-sale
            haul):
            {canEdit
              ? " add one above, and its cost is spread over its items."
              : " an editor adds them."}
          </p>
        )}
      </section>

      <section className="card overflow-x-auto">
        <h2 className="mb-2 font-medium">Items</h2>
        <ErrorText
          error={update.error ?? updateLot.error ?? removeItem.error ?? returnToStore.error}
        />
        <table className="table table-stack">
          <thead>
            <tr>
              <th>Item</th>
              <th>Bought</th>
              <th className="num">Cost</th>
              <th>Status</th>
              <th>Receipt</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.data?.items.map((i) => (
              <Fragment key={i.id}>
                <tr>
                  <td>
                    {i.title}
                    {i.sku && <span className="ml-1 text-xs text-stone-500">{i.sku}</span>}
                    {i.source && (
                      <span className="ml-1 text-xs text-stone-500">· from {i.source}</span>
                    )}
                    {i.lotId && (
                      <span className="ml-1 text-xs text-stone-500">· {lotName(i.lotId)}</span>
                    )}
                  </td>
                  <td data-label="Bought">{i.acquiredDate}</td>
                  <td data-label="Cost" className="num">
                    <div>
                      {usd(i.costCents)}
                      {i.lotId && !i.costIsManual && (
                        <span className="ml-1 text-xs text-stone-500">(lot share)</span>
                      )}
                      {(i.materialsCents > 0 || i.otherCostsCents > 0) && (
                        <span className="block text-xs text-stone-500">
                          incl.{" "}
                          {[
                            i.materialsCents > 0 ? `${usd(i.materialsCents)} materials` : "",
                            i.otherCostsCents > 0 ? `${usd(i.otherCostsCents)} other costs` : "",
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      )}
                      {i.receiptPriceCents != null && (
                        <span className="block text-xs text-stone-500">
                          {usd(i.receiptPriceCents)} on the receipt
                        </span>
                      )}
                      {i.estimatedValueCents != null && (
                        <span className="block text-xs text-stone-500">
                          expected {usd(i.estimatedValueCents)}
                        </span>
                      )}
                    </div>
                  </td>
                  <td data-label="Status">
                    {i.storeRefundCents != null
                      ? "returned to store"
                      : i.donatedValueCents != null
                        ? "donated"
                        : i.status.replace("_", " ")}
                    {i.storeRefundCents != null && (
                      <span className="ml-1 text-xs text-stone-500">
                        {usd(i.storeRefundCents)} back
                      </span>
                    )}
                    {i.donatedValueCents != null && (
                      <span className="ml-1 text-xs text-stone-500">
                        worth {usd(i.donatedValueCents)}
                      </span>
                    )}
                    {i.disposedDate && (
                      <span className="ml-1 text-xs text-stone-500">{i.disposedDate}</span>
                    )}
                  </td>
                  <td data-label="Receipt">
                    {receiptsButton(i.id, i.receiptCount, i.lotReceiptCount)}
                  </td>
                  <td className="space-x-2 text-xs">
                    {i.lotId && lotSplit(i.lotId) === "receipt" ? (
                      <button
                        type="button"
                        className="underline"
                        onClick={() => setReceiptPrice(i)}
                      >
                        Receipt price
                      </button>
                    ) : (
                      i.lotId && (
                        <button type="button" className="underline" onClick={() => setExpected(i)}>
                          Expected price
                        </button>
                      )
                    )}
                    {(i.materialsCents > 0 ||
                      i.otherCostsCents > 0 ||
                      (canEdit && i.status === "in_stock")) && (
                      <button
                        type="button"
                        className="underline"
                        aria-expanded={openAdded === i.id}
                        onClick={() => setOpenAdded(openAdded === i.id ? null : i.id)}
                      >
                        {i.materialsCents > 0 || i.otherCostsCents > 0
                          ? "Added cost"
                          : "Add to cost"}
                      </button>
                    )}
                    {i.status === "in_stock" && (
                      <>
                        <button
                          type="button"
                          className="underline"
                          onClick={() =>
                            update.mutate({
                              id: i.id,
                              body: { status: "written_off", disposedDate: today() },
                            })
                          }
                        >
                          Write off
                        </button>
                        <button
                          type="button"
                          className="underline"
                          onClick={() =>
                            update.mutate({
                              id: i.id,
                              body: { status: "personal_use", disposedDate: today() },
                            })
                          }
                        >
                          Personal use
                        </button>
                      </>
                    )}
                    {canEdit &&
                      i.lotId &&
                      i.status === "in_stock" &&
                      i.materialsCents === 0 &&
                      i.otherCostsCents === 0 && (
                        <button
                          type="button"
                          className="underline"
                          title="Takes it out and lowers the lot's total by the refund"
                          onClick={() => askReturn(i)}
                        >
                          Returned to the store
                        </button>
                      )}
                    {(i.status === "in_stock" ||
                      (i.status === "written_off" && i.storeRefundCents == null)) && (
                      <button type="button" className="underline" onClick={() => markDonated(i)}>
                        {i.donatedValueCents != null ? "Donation value" : "Donated"}
                      </button>
                    )}
                    {(i.status === "written_off" || i.status === "personal_use") && (
                      <button
                        type="button"
                        className="underline"
                        onClick={() => update.mutate({ id: i.id, body: { status: "in_stock" } })}
                      >
                        Back in stock
                      </button>
                    )}
                    <button
                      type="button"
                      className="text-red-700 underline"
                      onClick={() => confirm("Delete this item?") && removeItem.mutate(i.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
                {openAdded === i.id && (
                  <tr>
                    <td colSpan={6}>
                      <AddedCost
                        orgId={orgId}
                        itemId={i.id}
                        inStock={i.status === "in_stock" && !i.returnSaleId}
                        canEdit={canEdit}
                      />
                    </td>
                  </tr>
                )}
                {openReceipts === i.id && (
                  <tr>
                    <td colSpan={6}>
                      {i.lotReceiptCount > 0 && (
                        <p className="mb-1 text-xs text-stone-600">
                          The receipt on {lotName(i.lotId)} covers this item. Add one here only if
                          it was bought separately.
                        </p>
                      )}
                      <PurchaseReceipts
                        orgId={orgId}
                        target={{ kind: "item", id: i.id }}
                        canEdit={canEdit}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {items.data?.items.length === 0 && (
          <p className="text-sm text-stone-600" data-testid="items-empty">
            No items yet.{" "}
            {canEdit
              ? "Add a lot or a single item above, or import your inventory spreadsheet at the top of the page. Each item's cost becomes cost of goods sold when it sells."
              : "They appear once an owner, admin or editor of this shop adds them."}
          </p>
        )}
      </section>
    </div>
  );
}
