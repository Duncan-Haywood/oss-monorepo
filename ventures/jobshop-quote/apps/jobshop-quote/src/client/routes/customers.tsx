// The customer list (shared/customers.ts): every customer the shop has quoted, with its saved
// bill-to and ship-to, editable here without opening a quote. The same address the quote page's
// address card shows: the quote PDF prints the bill-to, the packing slip ships to the ship-to (else
// the bill-to).

import type { CustomerAddressDto } from "@shared/customer-address";
import { MAX_ADDRESS_LINE_LENGTH, MAX_ADDRESS_LINES } from "@shared/customer-address";
import { type CustomerListDto, type CustomerRowDto, filterCustomers } from "@shared/customers";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button, Card, ErrorText, Field, Input, Textarea } from "../components/ui";
import { api, orgApi, queryClient } from "../lib/api";
import { canEstimate, useOrg, useOrgId, useShopDay } from "./layout";

export const customersKey = (orgId: string) => ["customers", orgId] as const;

export function CustomersPage() {
  const orgId = useOrgId();
  const editable = canEstimate(useOrg(orgId).data?.role);
  const shopDayOf = useShopDay(orgId);
  const customers = useQuery({
    queryKey: customersKey(orgId),
    queryFn: () => api<CustomerListDto>(orgApi(orgId, "/customers")),
  });
  const [filter, setFilter] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const items = customers.data?.items ?? [];
  const shown = filterCustomers(items, filter).filter((r) => !missingOnly || !r.billTo.length);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold text-stone-900">Customers</h1>
        {items.length > 5 && (
          <Input
            className="max-w-xs"
            placeholder="Filter by name or address"
            aria-label="Filter customers"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        )}
      </div>
      <p className="text-sm text-stone-600">
        Every customer you have quoted, once each (spelling and capitals ignored), under the name on
        their latest quote. The bill-to prints on the quote PDF under the company name; the packing
        slip ships to the ship-to, or the bill-to when that is blank. A quote already sent keeps the
        PDF it went out with.
        {!editable && " Viewers can read addresses; estimators and admins edit them."}
      </p>
      <ErrorText error={customers.error} />
      {customers.data && (
        <Card
          title={`${items.length} customer${items.length === 1 ? "" : "s"}`}
          actions={
            customers.data.withoutAddress > 0 && (
              <label className="flex items-center gap-2 text-sm text-stone-700">
                <input
                  type="checkbox"
                  checked={missingOnly}
                  onChange={(e) => setMissingOnly(e.target.checked)}
                />
                Only the {customers.data.withoutAddress} with no bill-to
              </label>
            )
          }
        >
          {items.length === 0 ? (
            <p className="text-sm text-stone-600">
              No customers yet: a customer appears here once a quote names them.{" "}
              <Link to="/app/$orgId/rfqs" params={{ orgId }} className="text-sky-800 underline">
                Start from an RFQ
              </Link>
              .
            </p>
          ) : shown.length === 0 ? (
            <p className="text-sm text-stone-600">No customer matches.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {shown.map((r) => (
                <CustomerRow
                  key={r.company.toLowerCase()}
                  orgId={orgId}
                  row={r}
                  editable={editable}
                  open={editing === r.company}
                  onOpen={(o) => setEditing(o ? r.company : null)}
                  shopDayOf={shopDayOf}
                />
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function CustomerRow({
  orgId,
  row,
  editable,
  open,
  onOpen,
  shopDayOf,
}: {
  orgId: string;
  row: CustomerRowDto;
  editable: boolean;
  open: boolean;
  onOpen: (open: boolean) => void;
  shopDayOf: (iso: string | null | undefined) => string;
}) {
  const [billTo, setBillTo] = useState(row.billTo.join("\n"));
  const [shipTo, setShipTo] = useState(row.shipTo.join("\n"));
  const save = useMutation({
    mutationFn: () =>
      api<CustomerAddressDto>(orgApi(orgId, "/customers/address"), {
        method: "PUT",
        body: { company: row.company, billTo, shipTo },
      }),
    onSuccess: async () => {
      // The quote pages' address cards read the same row.
      await queryClient.invalidateQueries({ queryKey: ["customer-address", orgId] });
      await queryClient.invalidateQueries({ queryKey: customersKey(orgId) });
      onOpen(false);
    },
  });
  const dirty = billTo.trim() !== row.billTo.join("\n") || shipTo.trim() !== row.shipTo.join("\n");
  const hint = `street, city, state, ZIP: up to ${MAX_ADDRESS_LINES} lines of ${MAX_ADDRESS_LINE_LENGTH} characters`;
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-stone-900">{row.company}</p>
          <p className="text-xs text-stone-500">
            {row.quotes === 0 ? (
              "No quotes left; address saved earlier"
            ) : (
              <>
                {row.quotes} quote{row.quotes === 1 ? "" : "s"}, {row.won} won · latest{" "}
                {row.lastQuoteId && (
                  <Link
                    to="/app/$orgId/quotes/$quoteId"
                    params={{ orgId, quoteId: row.lastQuoteId }}
                    className="text-sky-800 underline"
                  >
                    {shopDayOf(row.lastQuoteAt)}
                  </Link>
                )}
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-4 text-sm">
          <AddressLines label="Bill to" lines={row.billTo} empty="none saved" />
          <AddressLines label="Ship to" lines={row.shipTo} empty="same as bill to" />
          {editable && !open && (
            <Button
              variant="secondary"
              onClick={() => {
                setBillTo(row.billTo.join("\n"));
                setShipTo(row.shipTo.join("\n"));
                save.reset();
                onOpen(true);
              }}
            >
              {row.billTo.length || row.shipTo.length ? "Edit" : "Add address"}
            </Button>
          )}
        </div>
      </div>
      {open && (
        <div className="mt-2 rounded-md bg-stone-50 p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Bill to" hint={hint}>
              <Textarea
                rows={3}
                value={billTo}
                placeholder={"100 Main St\nSpringfield, OH 45501"}
                onChange={(e) => setBillTo(e.target.value)}
              />
            </Field>
            <Field label="Ship to" hint="blank ships to the bill-to address">
              <Textarea
                rows={3}
                value={shipTo}
                placeholder="Same as bill to"
                onChange={(e) => setShipTo(e.target.value)}
              />
            </Field>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending}>
              {save.isPending ? "Saving..." : "Save address"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setBillTo(row.billTo.join("\n"));
                setShipTo(row.shipTo.join("\n"));
                save.reset();
                onOpen(false);
              }}
            >
              Cancel
            </Button>
            <span className="text-xs text-stone-500">Both blank forgets the address.</span>
            {save.error && <ErrorText error={save.error} />}
          </div>
        </div>
      )}
    </li>
  );
}

function AddressLines({ label, lines, empty }: { label: string; lines: string[]; empty: string }) {
  return (
    <div className="min-w-32">
      <p className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</p>
      {lines.length ? (
        lines.map((l, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: address lines may repeat and never reorder
          <p key={i} className="text-stone-800">
            {l}
          </p>
        ))
      ) : (
        <p className="text-stone-500">{empty}</p>
      )}
    </div>
  );
}
