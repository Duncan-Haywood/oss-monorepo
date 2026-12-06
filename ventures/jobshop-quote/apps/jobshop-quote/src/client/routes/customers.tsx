// Customers: every company the shop has quoted (services/customers.ts), with its quotes, win rate,
// open and won value and newest contact; open a row to see its recent quotes and edit the saved
// bill-to and ship-to and the payment terms every QuickBooks invoice to them starts from, without
// going through a quote, or merge it into another spelling of the same customer ("Beta Inc" into
// "Beta Machining"), which can be undone.

import type { CustomerAddressDto } from "@shared/customer-address";
import {
  formatShipTos,
  MAX_ADDRESS_LINE_LENGTH,
  MAX_ADDRESS_LINES,
  MAX_SHIP_TOS,
} from "@shared/customer-address";
import { type CustomerTermsDto, MAX_CUSTOMER_TERMS_LENGTH } from "@shared/customer-terms";
import { type CustomerDto, type CustomersDto, filterCustomers } from "@shared/customers";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  Input,
  Select,
  STATUS_TONE,
  Textarea,
} from "../components/ui";
import { api, money, orgApi } from "../lib/api";
import { canEstimate, useOrg, useOrgId, useShopDay } from "./layout";

const customersKey = (orgId: string) => ["customers", orgId] as const;

export function CustomersPage() {
  const orgId = useOrgId();
  const role = useOrg(orgId).data?.role;
  const shopDayOf = useShopDay(orgId);
  const [query, setQuery] = useState("");
  const [noAddressOnly, setNoAddressOnly] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const list = useQuery({
    queryKey: customersKey(orgId),
    queryFn: () => api<CustomersDto>(orgApi(orgId, "/customers")),
  });
  const all = list.data?.customers ?? [];
  const shown = useMemo(
    () => filterCustomers(all, query, noAddressOnly),
    [all, query, noAddressOnly],
  );
  const noAddress = all.filter((c) => c.billTo.length === 0).length;
  return (
    <Card
      title="Customers"
      actions={
        all.length > 0 && (
          <>
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, contact, email, address"
              aria-label="Search customers"
              className="w-64"
            />
            {(noAddress > 0 || noAddressOnly) && (
              <label className="flex items-center gap-2 text-sm text-stone-700">
                <input
                  type="checkbox"
                  checked={noAddressOnly}
                  onChange={(e) => setNoAddressOnly(e.target.checked)}
                />
                Only the {noAddress} with no address
              </label>
            )}
            <a
              href={orgApi(orgId, "/customers/customers.csv")}
              download
              className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-800 hover:bg-stone-50"
            >
              Download CSV
            </a>
          </>
        )
      }
    >
      <p className="mb-3 text-sm text-stone-600">
        Every company you have quoted, newest first. Spellings that differ only in case or spacing
        are one customer. Win rate is won out of won and lost; open is sent and waiting for an
        answer, at the smallest-quantity total; won is the PO amount. Open a customer to see their
        quotes and keep their bill-to and ship-to, which every quote PDF and packing slip to them
        uses, and their payment terms, which every QuickBooks invoice to them uses. The same company
        typed two ways ("Beta Inc" and "Beta Machining")? Open one and merge it into the other; your
        quotes keep the name they were sent with.
      </p>
      {list.error && <ErrorText error={list.error} />}
      {list.data?.truncated && (
        <p className="mb-2 text-sm text-amber-800">
          Counted from your newest 5,000 quotes; older quotes are left out.
        </p>
      )}
      {list.data && all.length === 0 && (
        <p className="text-sm text-stone-600">
          No customers yet. A customer appears here once a quote names them.{" "}
          <Link to="/app/$orgId/rfqs" params={{ orgId }} className="text-sky-800 underline">
            Start from an RFQ
          </Link>
          .
        </p>
      )}
      {all.length > 0 && shown.length === 0 && (
        <p className="text-sm text-stone-600">
          {query.trim()
            ? `No customer${noAddressOnly ? " without an address" : ""} matches "${query.trim()}".`
            : "Every customer has an address saved."}
        </p>
      )}
      {shown.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-stone-500">
              <tr>
                <th className="py-1">Customer</th>
                <th className="text-right">Quotes</th>
                <th className="text-right">Open</th>
                <th className="text-right">Win rate</th>
                <th className="text-right">Won</th>
                <th className="text-right">Last quote</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <CustomerRow
                  key={c.key}
                  orgId={orgId}
                  customer={c}
                  terms={list.data?.paymentTerms[c.key] ?? null}
                  open={openKey === c.key}
                  onToggle={() => setOpenKey(openKey === c.key ? null : c.key)}
                  canEdit={canEstimate(role)}
                  shopDayOf={shopDayOf}
                  others={all}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function CustomerRow({
  orgId,
  customer: c,
  terms,
  open,
  onToggle,
  canEdit,
  shopDayOf,
  others,
}: {
  orgId: string;
  customer: CustomerDto;
  terms: string | null;
  open: boolean;
  onToggle: () => void;
  canEdit: boolean;
  shopDayOf: (iso: string) => string;
  others: readonly CustomerDto[];
}) {
  return (
    <>
      <tr className="border-t border-stone-100 align-top">
        <td className="py-1.5">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            className="text-left font-medium text-sky-800 underline"
          >
            {c.company}
          </button>
          {(c.contact || c.email) && (
            <div className="text-xs text-stone-500">
              {[c.contact, c.email].filter(Boolean).join(" · ")}
            </div>
          )}
          {c.mergedFrom.length > 0 && (
            <div className="text-xs text-stone-500">Also spelled {c.mergedFrom.join(", ")}</div>
          )}
          {c.billTo.length === 0 && <div className="text-xs text-stone-400">No address saved</div>}
          {terms && <div className="text-xs text-stone-500">Terms: {terms}</div>}
        </td>
        <td className="text-right">
          {c.quotes}
          {c.drafts > 0 && <div className="text-xs text-stone-500">{c.drafts} draft</div>}
        </td>
        <td className="text-right">
          {c.open > 0 ? (
            <>
              {c.open}
              <div className="text-xs text-stone-500">{money(c.openCents)}</div>
            </>
          ) : (
            "—"
          )}
        </td>
        <td className="text-right">
          {c.winRate === null ? "—" : `${Math.round(c.winRate * 100)}%`}
          {c.won + c.lost > 0 && (
            <div className="text-xs text-stone-500">
              {c.won} of {c.won + c.lost}
            </div>
          )}
        </td>
        <td className="text-right">{c.won > 0 ? money(c.wonCents) : "—"}</td>
        <td className="text-right text-stone-500">{shopDayOf(c.lastQuoteAt)}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={6} className="pb-4">
            <div className="grid gap-4 rounded-md bg-stone-50 p-3 md:grid-cols-2">
              <div>
                <h3 className="mb-1 text-sm font-semibold text-stone-800">
                  Recent quotes{c.expired > 0 ? ` (${c.expired} expired)` : ""}
                </h3>
                <ul className="flex flex-col gap-1 text-sm">
                  {c.recent.map((q) => (
                    <li key={q.id} className="flex flex-wrap items-center gap-2">
                      <Link
                        to="/app/$orgId/quotes/$quoteId"
                        params={{ orgId, quoteId: q.id }}
                        className="text-sky-800 underline"
                      >
                        {q.label}
                      </Link>
                      <Badge tone={STATUS_TONE[q.status]}>{q.status}</Badge>
                      <span className="text-stone-600">{money(q.valueCents)}</span>
                      <span className="text-stone-500">{shopDayOf(q.createdAt)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-stone-500">
                  Customer since {shopDayOf(c.firstQuoteAt)}.
                </p>
                <MergePanel orgId={orgId} customer={c} canEdit={canEdit} others={others} />
              </div>
              <div className="flex flex-col gap-4">
                <AddressEditor orgId={orgId} customer={c} canEdit={canEdit} />
                <TermsEditor orgId={orgId} customer={c} saved={terms} canEdit={canEdit} />
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function AddressEditor({
  orgId,
  customer: c,
  canEdit,
}: {
  orgId: string;
  customer: CustomerDto;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const [billTo, setBillTo] = useState(c.billTo.join("\n"));
  const [shipTo, setShipTo] = useState(formatShipTos(c.shipTos));
  const save = useMutation({
    mutationFn: () =>
      api<CustomerAddressDto>(orgApi(orgId, "/customers/address"), {
        method: "PUT",
        body: { company: c.company, billTo, shipTo },
      }),
    onSuccess: (saved) => {
      setBillTo(saved.billTo.join("\n"));
      setShipTo(formatShipTos(saved.shipTos));
      // The list and every quote page's address card read the saved row.
      void queryClient.invalidateQueries({ queryKey: customersKey(orgId) });
      void queryClient.invalidateQueries({ queryKey: ["customer-address", orgId] });
    },
  });
  const dirty = billTo.trim() !== c.billTo.join("\n") || shipTo.trim() !== formatShipTos(c.shipTos);
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold text-stone-800">Address</h3>
      <div className="grid gap-2">
        <Field
          label="Bill to"
          hint={`street, city, state, ZIP: up to ${MAX_ADDRESS_LINES} lines of ${MAX_ADDRESS_LINE_LENGTH} characters`}
        >
          <Textarea
            rows={3}
            value={billTo}
            disabled={!canEdit}
            placeholder={"100 Main St\nSpringfield, OH 45501"}
            onChange={(e) => setBillTo(e.target.value)}
          />
        </Field>
        <Field
          label="Ship to"
          hint={`blank ships to the bill-to address; several docks or plants: a blank line between them (up to ${MAX_SHIP_TOS}), the first is the default`}
        >
          <Textarea
            rows={shipTo.includes("\n\n") ? 6 : 3}
            value={shipTo}
            disabled={!canEdit}
            placeholder="Same as bill to"
            onChange={(e) => setShipTo(e.target.value)}
          />
        </Field>
      </div>
      {canEdit && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending}>
            {save.isPending ? "Saving..." : "Save address"}
          </Button>
          {save.isSuccess && !dirty && <span className="text-sm text-stone-600">Saved</span>}
          {save.error && <ErrorText error={save.error} />}
        </div>
      )}
    </div>
  );
}

function TermsEditor({
  orgId,
  customer: c,
  saved,
  canEdit,
}: {
  orgId: string;
  customer: CustomerDto;
  saved: string | null;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const [terms, setTerms] = useState(saved ?? "");
  const save = useMutation({
    mutationFn: () =>
      api<CustomerTermsDto>(orgApi(orgId, "/customers/terms"), {
        method: "PUT",
        body: { company: c.company, terms },
      }),
    onSuccess: (out) => {
      setTerms(out.terms ?? "");
      // The list and every QuickBooks card (single quote and the quote log's batch) read them.
      void queryClient.invalidateQueries({ queryKey: customersKey(orgId) });
      void queryClient.invalidateQueries({ queryKey: ["quickbooks", orgId] });
    },
  });
  const dirty = terms.trim() !== (saved ?? "");
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold text-stone-800">Payment terms</h3>
      <Field
        label="Terms"
        hint={`as your QuickBooks Terms list names them, up to ${MAX_CUSTOMER_TERMS_LENGTH} characters. Every QuickBooks invoice to this customer is due by them ("Net 45" is 45 days, "Due on receipt" the invoice date) and the Desktop file writes them as its terms. Blank uses your quote terms.`}
      >
        <Input
          value={terms}
          disabled={!canEdit}
          maxLength={MAX_CUSTOMER_TERMS_LENGTH}
          placeholder="e.g. Net 45"
          onChange={(e) => setTerms(e.target.value)}
        />
      </Field>
      {canEdit && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending}>
            {save.isPending ? "Saving..." : "Save terms"}
          </Button>
          {save.isSuccess && !dirty && (
            <span className="text-sm text-stone-600">
              Saved
              {save.data.terms && save.data.dueDays === null
                ? ": these terms name no days, so invoices keep the due date chosen on the card"
                : ""}
            </span>
          )}
          {save.error && <ErrorText error={save.error} />}
        </div>
      )}
    </div>
  );
}

function MergePanel({
  orgId,
  customer: c,
  canEdit,
  others,
}: {
  orgId: string;
  customer: CustomerDto;
  canEdit: boolean;
  others: readonly CustomerDto[];
}) {
  const queryClient = useQueryClient();
  const [into, setInto] = useState("");
  const targets = useMemo(
    () =>
      others
        .filter((o) => o.key !== c.key)
        .map((o) => o.company)
        .sort((a, b) => a.localeCompare(b)),
    [others, c.key],
  );
  const refresh = (dto: CustomersDto) => {
    queryClient.setQueryData(customersKey(orgId), dto);
    // A merged spelling's quote cards now read the customer's saved address.
    void queryClient.invalidateQueries({ queryKey: ["customer-address", orgId] });
  };
  const merge = useMutation({
    mutationFn: () =>
      api<CustomersDto>(orgApi(orgId, "/customers/merge"), {
        method: "POST",
        body: { from: c.company, into },
      }),
    onSuccess: (dto) => {
      setInto("");
      refresh(dto);
    },
  });
  const undo = useMutation({
    mutationFn: (from: string) =>
      api<CustomersDto>(orgApi(orgId, "/customers/merge"), {
        method: "DELETE",
        body: { from },
      }),
    onSuccess: refresh,
  });
  if (!canEdit && c.mergedFrom.length === 0) return null;
  return (
    <div className="mt-3 border-t border-stone-200 pt-2">
      {c.mergedFrom.length > 0 && (
        <>
          <h3 className="mb-1 text-sm font-semibold text-stone-800">Merged spellings</h3>
          <ul className="mb-2 flex flex-col gap-1 text-sm">
            {c.mergedFrom.map((name) => (
              <li key={name} className="flex flex-wrap items-center gap-2">
                <span>{name}</span>
                {canEdit && (
                  <Button
                    variant="secondary"
                    onClick={() => undo.mutate(name)}
                    disabled={undo.isPending}
                  >
                    Undo merge
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {undo.error && <ErrorText error={undo.error} />}
        </>
      )}
      {canEdit && targets.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Same company as" hint="its quotes, value and win rate count there">
            <Select
              value={into}
              onChange={(e) => setInto(e.target.value)}
              aria-label={`Merge ${c.company} into`}
            >
              <option value="">Pick a customer</option>
              {targets.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
          <Button onClick={() => merge.mutate()} disabled={!into || merge.isPending}>
            {merge.isPending ? "Merging..." : `Merge into ${into || "..."}`}
          </Button>
          {merge.error && <ErrorText error={merge.error} />}
        </div>
      )}
    </div>
  );
}
