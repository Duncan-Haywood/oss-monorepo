// The customer's saved bill-to and ship-to (services/customer-addresses.ts), on every quote page.
// Saved per customer, not per quote: the quote PDF prints the bill-to under "Prepared for" and the
// packing slip ships to the first ship-to or one picked on the slip (else the bill-to). A quote already sent keeps the PDF it went
// out with.

import type { CustomerAddressDto } from "@shared/customer-address";
import {
  formatShipTos,
  MAX_ADDRESS_LINE_LENGTH,
  MAX_ADDRESS_LINES,
  MAX_SHIP_TOS,
} from "@shared/customer-address";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button, Card, ErrorText, Field, Textarea } from "../components/ui";
import { api, orgApi } from "../lib/api";

/** Shared with the packing slip card, so the address is read once per page. */
export const customerAddressKey = (orgId: string, quoteId: string, company: string) =>
  ["customer-address", orgId, quoteId, company] as const;

export function useCustomerAddress(orgId: string, quoteId: string, company: string) {
  return useQuery({
    queryKey: customerAddressKey(orgId, quoteId, company),
    queryFn: () => api<CustomerAddressDto>(orgApi(orgId, `/quotes/${quoteId}/customer-address`)),
  });
}

export function CustomerAddressCard({
  orgId,
  quoteId,
  company,
  canEdit,
}: {
  orgId: string;
  quoteId: string;
  company: string;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const saved = useCustomerAddress(orgId, quoteId, company);
  const [billTo, setBillTo] = useState("");
  const [shipTo, setShipTo] = useState("");
  useEffect(() => {
    if (!saved.data) return;
    setBillTo(saved.data.billTo.join("\n"));
    setShipTo(formatShipTos(saved.data.shipTos));
  }, [saved.data]);
  const save = useMutation({
    mutationFn: () =>
      api<CustomerAddressDto>(orgApi(orgId, `/quotes/${quoteId}/customer-address`), {
        method: "PUT",
        body: { billTo, shipTo },
      }),
    onSuccess: (d) => {
      queryClient.setQueryData(customerAddressKey(orgId, quoteId, company), d);
      // The won quote's QuickBooks card prints the bill-to the invoice will carry: re-read it.
      void queryClient.invalidateQueries({ queryKey: ["quickbooks", orgId, "quote", quoteId] });
    },
  });
  const dirty =
    !!saved.data &&
    (billTo.trim() !== saved.data.billTo.join("\n") ||
      shipTo.trim() !== formatShipTos(saved.data.shipTos));
  const hint = `street, city, state, ZIP: up to ${MAX_ADDRESS_LINES} lines of ${MAX_ADDRESS_LINE_LENGTH} characters`;
  return (
    <Card title={company.trim() ? `${company.trim()}: address` : "Customer address"}>
      <p className="mb-2 text-sm text-stone-600">
        Saved for this customer, so every quote and packing slip to them uses it. The bill-to prints
        on the quote PDF under the company name; the packing slip ships to the first ship-to (pick
        another there), or the bill-to when that is blank. A quote already sent keeps the PDF it
        went out with.
      </p>
      {saved.error && <ErrorText error={saved.error} />}
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Bill to" hint={hint}>
          <Textarea
            rows={3}
            value={billTo}
            disabled={!canEdit || !saved.data}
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
            disabled={!canEdit || !saved.data}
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
    </Card>
  );
}
