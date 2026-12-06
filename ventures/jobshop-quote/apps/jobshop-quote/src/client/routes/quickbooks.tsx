// QuickBooks Online (docs/QUICKBOOKS.md): the connection card on the rate card page (admins connect
// and disconnect) and, on a won quote, "Send to QuickBooks" as an invoice at the quoted breaks, or
// the same invoice as a QuickBooks import file when the shop has no connection.

import type {
  InvoiceBatchDto,
  QuickBooksCustomersDto,
  QuickBooksFileExportDto,
  QuickBooksItemsDto,
  QuickBooksStatusDto,
  QuoteDetailDto,
  QuoteQuickBooksDto,
} from "@shared/api";
import { formatUnitPrice } from "@shared/currency";
import { suggestedTermsName } from "@shared/qbd-iif";
import {
  type BooksCustomer,
  collapseSpaces,
  countBooksMatches,
  customerKey,
  matchBooksName,
} from "@shared/qbo-customer";
import { MAX_SHIPMENTS, qboDocNumber, wholeCentStep } from "@shared/qbo-invoice";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Badge, Button, Card, ErrorText, Field, Input, Select } from "../components/ui";
import { ApiError, api, money, moneyCurrency, orgApi, queryClient } from "../lib/api";

const statusKey = (orgId: string) => ["quickbooks", orgId];
const quoteKey = (orgId: string, quoteId: string) => ["quickbooks", orgId, "quote", quoteId];

const CALLBACK_ERRORS: Record<string, string> = {
  access_denied: "QuickBooks was not connected: access was not granted on Intuit's page.",
  expired: "That connection attempt took longer than 10 minutes. Try again.",
  exchange_failed: "Intuit did not accept the connection. Try again.",
  not_admin: "Only owners and admins can connect QuickBooks.",
  unknown_state: "That connection link was already used or is not yours. Start again here.",
};

/** The rate card page's QuickBooks card. */
export function QuickBooksCard({ orgId, admin }: { orgId: string; admin: boolean }) {
  const status = useQuery({
    queryKey: statusKey(orgId),
    queryFn: () => api<QuickBooksStatusDto>(orgApi(orgId, "/quickbooks")),
  });
  const connect = useMutation({
    mutationFn: () =>
      api<{ url: string }>(orgApi(orgId, "/quickbooks/connect"), { method: "POST" }),
    onSuccess: (r) => {
      window.location.assign(r.url);
    },
  });
  const disconnect = useMutation({
    mutationFn: () => api<QuickBooksStatusDto>(orgApi(orgId, "/quickbooks"), { method: "DELETE" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["quickbooks", orgId] }),
  });
  const params = new URLSearchParams(window.location.search);
  const justConnected = params.get("quickbooks_connected") === "1";
  const callbackError = params.get("quickbooks_error");
  const s = status.data;
  return (
    <Card title="QuickBooks Online" className="scroll-mt-4">
      <div id="quickbooks" />
      {status.error ? <ErrorText error={status.error} /> : null}
      {s && !s.available && (
        <p className="text-sm text-stone-600">
          Not available on this server yet. Once it is, a won quote goes to QuickBooks as an invoice
          in one click: your customer, each part at the quoted quantity and price, and the PO.
        </p>
      )}
      {s?.available && (
        <div className="flex flex-col gap-2 text-sm">
          {justConnected && s.connection && (
            <p className="text-green-800">QuickBooks is connected.</p>
          )}
          {callbackError && (
            <p className="text-red-700" role="alert">
              {CALLBACK_ERRORS[callbackError] ?? `QuickBooks was not connected (${callbackError}).`}
            </p>
          )}
          {s.connection ? (
            <>
              <p>
                <Badge tone="green">Connected</Badge> company {s.connection.realmId}
                {s.connection.environment !== "production" ? ` (${s.connection.environment})` : ""},
                since {s.connection.connectedAt.slice(0, 10)}.
              </p>
              <p className="text-stone-600">
                {s.connection.invoiceItem.custom ? (
                  <>
                    Won quotes go in as invoices under your item &ldquo;
                    {s.connection.invoiceItem.name}&rdquo;, posting to its income account.
                  </>
                ) : (
                  <>
                    Won quotes go in as invoices under the item &ldquo;Machined parts&rdquo;
                    (created on the first send if your company has none, posting to Sales of Product
                    Income).
                  </>
                )}{" "}
                Customers are matched by name; one your books already have is used as it is.
              </p>
              {admin && <InvoiceItemPicker orgId={orgId} />}
              {admin && (
                <div>
                  <Button
                    variant="secondary"
                    disabled={disconnect.isPending}
                    onClick={() => disconnect.mutate()}
                  >
                    Disconnect
                  </Button>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="text-stone-600">
                Connect your QuickBooks Online company to send a won quote as an invoice: your
                customer, each part at the quoted quantity and price, and the PO on the invoice.
              </p>
              {admin ? (
                <div>
                  <Button disabled={connect.isPending} onClick={() => connect.mutate()}>
                    Connect QuickBooks
                  </Button>
                </div>
              ) : (
                <p className="text-stone-600">An owner or admin can connect it.</p>
              )}
            </>
          )}
          <ErrorText error={connect.error ?? disconnect.error} />
        </div>
      )}
    </Card>
  );
}

/**
 * Admins choose the QuickBooks item won quotes are billed with, and so the income account the
 * sales post to. The list is read live from the connected company only when opened.
 */
function InvoiceItemPicker({ orgId }: { orgId: string }) {
  const [open, setOpen] = useState(false);
  const items = useQuery({
    queryKey: ["quickbooks", orgId, "items"],
    queryFn: () => api<QuickBooksItemsDto>(orgApi(orgId, "/quickbooks/items")),
    enabled: open,
  });
  const save = useMutation({
    mutationFn: (itemId: string | null) =>
      api<QuickBooksItemsDto>(orgApi(orgId, "/quickbooks/item"), {
        method: "PUT",
        body: { itemId },
      }),
    onSuccess: (d) => {
      queryClient.setQueryData(["quickbooks", orgId, "items"], d);
      void queryClient.invalidateQueries({ queryKey: statusKey(orgId), exact: true });
    },
  });
  if (!open) {
    return (
      <div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Choose the invoice item
        </Button>
      </div>
    );
  }
  const d = items.data;
  return (
    <div className="flex flex-col gap-2 rounded border border-stone-200 p-3">
      {items.error ? <ErrorText error={items.error} /> : null}
      {items.isPending && <p className="text-stone-600">Reading your items from QuickBooks…</p>}
      {d && (
        <Field
          label="Bill won quotes with"
          hint="A Service or Non-inventory item; its income account is where the sales land."
        >
          <Select
            value={d.current?.id ?? ""}
            disabled={save.isPending}
            onChange={(e) => save.mutate(e.target.value === "" ? null : e.target.value)}
          >
            <option value="">
              {d.defaultItemName} (default, posts to {d.defaultAccountName})
            </option>
            {d.current && !d.items.some((i) => i.id === d.current?.id) && (
              <option value={d.current.id}>{d.current.name} (no longer active)</option>
            )}
            {d.items
              .filter((i) => i.name !== d.defaultItemName)
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                  {i.incomeAccountName ? `, posts to ${i.incomeAccountName}` : ""}
                </option>
              ))}
          </Select>
        </Field>
      )}
      {save.isSuccess && <p className="text-green-800">Saved. The next invoice uses it.</p>}
      <ErrorText error={save.error} />
    </div>
  );
}

const DUE_DAY_CHOICES = [0, 7, 10, 15, 30, 45, 60, 90];

/** The connected company's customers and jobs, read once and shared by the send and batch cards. */
function useBooksCustomers(orgId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["quickbooks", orgId, "customers"],
    queryFn: () => api<QuickBooksCustomersDto>(orgApi(orgId, "/quickbooks/customers")),
    staleTime: 5 * 60_000,
    enabled,
  });
}

/** The books' customers as a field's suggestions (`<Input list={id}>`). */
function BooksCustomerList({ id, customers }: { id: string; customers: BooksCustomer[] }) {
  return (
    <datalist id={id}>
      {customers.map((c) => (
        <option key={c.name} value={c.name} />
      ))}
    </datalist>
  );
}

/**
 * Whether `name` is already in the books, close to a name that is (one click to use it), a job
 * the books lack, or a new customer. `adds` says what a new name does: the send adds it, and so
 * does an import file.
 */
function BooksMatchNote({
  name,
  customers,
  onPick,
  adds,
}: {
  name: string;
  customers: BooksCustomer[];
  onPick: (name: string) => void;
  adds: string;
}) {
  const match = matchBooksName(name, customers);
  return (
    <div className="text-sm" aria-live="polite">
      {match.kind === "exact" && (
        <p className="text-green-800">
          &ldquo;{name}&rdquo; is in your QuickBooks; the invoice goes to it.
        </p>
      )}
      {match.kind === "close" && (
        <div className="flex flex-wrap items-center gap-2">
          <span>
            &ldquo;{name}&rdquo; is not in your QuickBooks, which would add it as a new customer.
            Your books have:
          </span>
          {match.names.map((n) => (
            <Button key={n} variant="secondary" onClick={() => onPick(n)}>
              Use &ldquo;{n}&rdquo;
            </Button>
          ))}
        </div>
      )}
      {match.kind === "missing-job" && (
        <p className="text-amber-800">
          Your QuickBooks has no job &ldquo;{name}&rdquo;. Add it under its customer there first, or
          pick one from the list.
        </p>
      )}
      {match.kind === "new" && (
        <p className="text-stone-600">
          &ldquo;{name}&rdquo; is not in your QuickBooks yet: {adds} it as a new customer.
          {customers.length > 0 ? " Start typing to pick one of yours instead." : ""}
        </p>
      )}
    </div>
  );
}

const TRUNCATED_NOTE =
  "Only the first 10,000 of your QuickBooks customers are listed; a name past them is matched when the invoice arrives.";

/**
 * Under the send card's customer field: the connected company's customers as the field's
 * suggestions, and whether the name the send would use is already in the books, close to a name
 * that is (one click to use it), a job the books lack, or a new customer the send would add.
 */
function BooksCustomerCheck({
  orgId,
  listId,
  name,
  onPick,
}: {
  orgId: string;
  listId: string;
  name: string;
  onPick: (name: string) => void;
}) {
  const list = useBooksCustomers(orgId, true);
  const d = list.data;
  if (list.error) {
    return (
      <p className="text-sm text-stone-600">
        Could not read your QuickBooks customer list; the name is matched when you send.
      </p>
    );
  }
  if (!d) {
    return <p className="text-sm text-stone-600">Reading your QuickBooks customers…</p>;
  }
  return (
    <div className="text-sm">
      <BooksCustomerList id={listId} customers={d.customers} />
      <BooksMatchNote name={name} customers={d.customers} onPick={onPick} adds="sending adds" />
      {d.truncated && <p className="text-stone-600">{TRUNCATED_NOTE}</p>}
    </div>
  );
}

type Choice = { lineId: string; quantity: number; shipped?: number };

type ImportBody = {
  choices: Choice[];
  dueDays: number;
  shipment?: number;
  customerName?: string;
  itemName?: string;
  incomeAccount?: string;
  terms?: string;
};

/**
 * POSTs for an import file (the Online CSV or the Desktop IIF) and saves it; a refusal comes back
 * as the API's own message.
 */
async function downloadInvoiceFile(
  orgId: string,
  quoteId: string,
  kind: "csv" | "iif",
  body: ImportBody,
) {
  return downloadPost(
    orgId,
    `/quotes/${quoteId}/quickbooks.${kind}`,
    body,
    `invoice-quickbooks.${kind}`,
  );
}

/** POSTs `body` to `path` and saves the answer under the server's file name. */
async function downloadPost(orgId: string, path: string, body: unknown, fallbackName: string) {
  const res = await fetch(orgApi(orgId, path), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "*/*" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => undefined)) as
      | { error?: { code?: string; message?: string } }
      | undefined;
    throw new ApiError(
      res.status,
      data?.error?.code ?? "http_error",
      data?.error?.message ?? res.statusText,
    );
  }
  const name =
    /filename="?([^";]+)"?/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * On a won quote: the invoice it would make, the quantity per line, and the send to a connected
 * QuickBooks company, or the same invoice as a file for QuickBooks' own invoice import.
 */
export function QuoteQuickBooksCard({
  orgId,
  quote,
  canSend,
}: {
  orgId: string;
  quote: QuoteDetailDto;
  canSend: boolean;
}) {
  const info = useQuery({
    queryKey: quoteKey(orgId, quote.id),
    queryFn: () => api<QuoteQuickBooksDto>(orgApi(orgId, `/quotes/${quote.id}/quickbooks`)),
  });
  const [picked, setPicked] = useState<Record<string, string>>({});
  // Pieces shipped now, per line ("" bills the whole order): a partial shipment's invoice.
  const [shippedNow, setShippedNow] = useState<Record<string, string>>({});
  const [shipment, setShipment] = useState("1");
  const [dueDays, setDueDays] = useState<number | null>(null);
  const send = useMutation({
    mutationFn: (body: { choices: Choice[]; customerName?: string }) =>
      api<QuoteQuickBooksDto>(orgApi(orgId, `/quotes/${quote.id}/quickbooks`), {
        method: "POST",
        body,
      }),
    // The name is remembered on the server: the batch card's list reads it too.
    onSuccess: (d) => {
      queryClient.setQueryData(quoteKey(orgId, quote.id), d);
      void queryClient.invalidateQueries({ queryKey: ["quickbooks", orgId] });
    },
  });
  // A download is recorded on the server: refresh this card and the quote log's batch card.
  const recorded = () => queryClient.invalidateQueries({ queryKey: ["quickbooks", orgId] });
  const download = useMutation({
    mutationFn: (body: ImportBody) => downloadInvoiceFile(orgId, quote.id, "csv", body),
    onSuccess: recorded,
  });
  const desktop = useMutation({
    mutationFn: (body: ImportBody) => downloadInvoiceFile(orgId, quote.id, "iif", body),
    onSuccess: recorded,
  });
  const unmark = useMutation({
    mutationFn: () => clearFileRecord(orgId, quote.id),
    onSuccess: recorded,
  });
  const [names, setNames] = useState({ itemName: "", incomeAccount: "", terms: "" });
  // null until typed: the remembered books name (or the quote's company) is used and kept.
  const [customerName, setCustomerName] = useState<string | null>(null);
  // null until typed: the customer's saved payment terms (Customers page), else blank.
  const [termsTyped, setTermsTyped] = useState<string | null>(null);
  const d = info.data;
  if (!d) return null;
  const termsValue = termsTyped ?? d.customerTerms ?? "";
  if (d.invoice) {
    return (
      <Card title="QuickBooks">
        <p className="text-sm">
          <Badge tone="green">In QuickBooks</Badge> invoice {d.invoice.docNumber},{" "}
          {money(d.invoice.totalCents)}, sent {d.invoice.sentAt.slice(0, 10)}
          {d.invoice.sentByName ? ` by ${d.invoice.sentByName}` : ""}.
        </p>
        <ul className="mt-2 text-sm text-stone-700">
          {d.invoice.lines.map((l) => (
            <li key={l.lineId}>
              {l.description}: {l.quantity} × {formatUnitPrice(l, moneyCurrency())} ={" "}
              {money(l.totalCents)}
            </li>
          ))}
        </ul>
      </Card>
    );
  }
  const canPush = d.available && d.connected;

  const acceptedQty = (lineId: string) => d.accepted?.find((c) => c.lineId === lineId)?.quantity;
  /** The default per line: accepted online (0 = not ordered), else the only break, else none. */
  const defaultQty = (l: QuoteDetailDto["lines"][number]): string => {
    if (d.accepted) return String(acceptedQty(l.id) ?? 0);
    return l.breaks?.length === 1 ? String(l.breaks[0]?.quantity) : "";
  };
  const value = (l: QuoteDetailDto["lines"][number]) => picked[l.id] ?? defaultQty(l);
  const rows = quote.lines.map((l) => {
    const v = value(l);
    const b = l.breaks?.find((x) => String(x.quantity) === v);
    const typed = (shippedNow[l.id] ?? "").trim();
    const n = typed === "" ? undefined : Number(typed);
    // The price shown for a partial line is the server's rule: pieces × the ordered break's price.
    const shipped = b && n !== undefined && Number.isInteger(n) && n >= 1 ? n : undefined;
    const badShipped =
      b !== undefined &&
      typed !== "" &&
      (shipped === undefined ||
        shipped > b.quantity ||
        shipped % wholeCentStep(b.unitPriceMills) !== 0);
    const lineTotal = !b
      ? 0
      : shipped === undefined || shipped === b.quantity
        ? b.totalCents
        : b.unitPriceMills != null
          ? (b.unitPriceMills * shipped) / 10
          : b.unitPriceCents * shipped;
    return { line: l, v, b, shipped, badShipped, lineTotal };
  });
  const missing = rows.filter((r) => r.v === "");
  const billed = rows.filter((r) => r.b);
  const total = billed.reduce((s, r) => s + r.lineTotal, 0);
  const partial = billed.some((r) => r.shipped !== undefined && r.shipped < (r.b?.quantity ?? 0));
  const badShipped = rows.filter((r) => r.badShipped);
  const choices: Choice[] = rows.map((r) => ({
    lineId: r.line.id,
    quantity: Number(r.v),
    ...(r.b && r.shipped !== undefined ? { shipped: r.shipped } : {}),
  }));
  const shipmentNo = Number(shipment);
  const shipmentOk = Number.isInteger(shipmentNo) && shipmentNo >= 1 && shipmentNo <= MAX_SHIPMENTS;
  const docNumber = partial
    ? qboDocNumber(quote.quoteNumber, quote.revNumber, shipmentNo)
    : d.docNumber;
  const due = dueDays ?? d.defaultDueDays;
  const ready =
    missing.length === 0 &&
    billed.length > 0 &&
    badShipped.length === 0 &&
    (!partial || shipmentOk);
  const fileExtras = partial ? { shipment: shipmentNo } : {};
  return (
    <Card title="QuickBooks">
      <p className="mb-2 text-sm text-stone-600">
        {canPush && !partial
          ? `Sends this quote to QuickBooks as invoice ${docNumber}`
          : `Makes this quote into invoice ${docNumber} for QuickBooks Online's invoice import`}
        : each part at the quantity it was quoted at and that quantity&apos;s price, with &ldquo;
        {d.memo}&rdquo; printed on it.
        {d.accepted ? " The quantities your customer accepted online are filled in." : ""}
      </p>
      <div className="flex flex-col gap-2">
        {rows.map(({ line, v, b, badShipped: bad }) => (
          <div key={line.id} className="flex flex-wrap items-end gap-2">
            <Field
              label={`${line.partNumber}${line.revision ? ` Rev ${line.revision}` : ""}`}
              hint={
                acceptedQty(line.id) !== undefined
                  ? `accepted online: ${acceptedQty(line.id)}`
                  : undefined
              }
            >
              <Select
                value={v}
                onChange={(e) => setPicked({ ...picked, [line.id]: e.target.value })}
              >
                <option value="">Pick the quantity ordered</option>
                <option value="0">Not ordered (leave off)</option>
                {(line.breaks ?? []).map((x) => (
                  <option key={x.quantity} value={String(x.quantity)}>
                    {x.quantity} × {formatUnitPrice(x, moneyCurrency())} = {money(x.totalCents)}
                  </option>
                ))}
              </Select>
            </Field>
            {b && (
              <Field
                label="Shipped on this invoice"
                hint={
                  bad
                    ? wholeCentStep(b.unitPriceMills) > 1
                      ? `1 to ${b.quantity}, in multiples of ${wholeCentStep(b.unitPriceMills)} (whole cents at this price)`
                      : `1 to ${b.quantity}`
                    : `blank bills all ${b.quantity}`
                }
              >
                <Input
                  inputMode="numeric"
                  aria-label={`${line.partNumber} pieces shipped on this invoice`}
                  value={shippedNow[line.id] ?? ""}
                  placeholder={String(b.quantity)}
                  onChange={(e) => setShippedNow({ ...shippedNow, [line.id]: e.target.value })}
                />
              </Field>
            )}
          </div>
        ))}
        {partial && (
          <Field
            label="Shipment number"
            hint={`A partial shipment: each part billed at its ordered quantity's price, for the pieces shipped. Invoice ${docNumber}, with "Shipment ${shipmentOk ? shipmentNo : "N"}." on it; number each later shipment 2, 3 and so on so no two share an invoice number.`}
          >
            <Input
              inputMode="numeric"
              aria-label="Shipment number"
              value={shipment}
              onChange={(e) => setShipment(e.target.value)}
            />
          </Field>
        )}
        <Field
          label="Customer, as in your QuickBooks"
          hint={`QuickBooks matches the name exactly and adds a new customer if it has none by that name. Typed once, it is used for this customer's later invoices too${canPush ? ", sent or downloaded" : ""}; blank is the quote's company. Up to 41 characters; Customer:Job works${canPush ? " (the send needs the job in QuickBooks already)" : ""}.`}
        >
          <Input
            value={customerName ?? d.booksCustomer ?? ""}
            maxLength={41}
            placeholder={quote.customerCompany.slice(0, 41)}
            list={canPush && canSend ? `qbo-customers-${quote.id}` : undefined}
            onChange={(e) => setCustomerName(e.target.value)}
          />
        </Field>
        {canPush && canSend && (
          <BooksCustomerCheck
            orgId={orgId}
            listId={`qbo-customers-${quote.id}`}
            name={collapseSpaces(customerName ?? d.booksCustomer ?? "") || quote.customerCompany}
            onPick={setCustomerName}
          />
        )}
        <BillToNote billTo={d.billTo} canPush={canPush} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        {canPush &&
          (partial ? (
            <span className="text-stone-600">
              A partial shipment goes in as a file below; the send bills the whole order.
            </span>
          ) : canSend ? (
            <Button
              disabled={send.isPending || !ready}
              onClick={() =>
                send.mutate({
                  choices,
                  ...(customerName !== null ? { customerName: customerName.trim() } : {}),
                })
              }
            >
              Send to QuickBooks
            </Button>
          ) : (
            <span className="text-stone-600">An estimator can send it.</span>
          ))}
        {missing.length > 0 ? (
          <span className="text-stone-600">
            Pick the quantity ordered for {missing.map((r) => r.line.partNumber).join(", ")}
          </span>
        ) : (
          billed.length > 0 && <span>Invoice total {money(total)}</span>
        )}
      </div>
      <ErrorText error={send.error} />
      <details className="mt-3 text-sm" open={!canPush || partial}>
        <summary className="cursor-pointer">
          {canPush && !partial
            ? "Or download it for QuickBooks import"
            : "Download for QuickBooks import"}
        </summary>
        <div className="mt-2 flex flex-col gap-2">
          {d.inFile && (
            <FileExportNote
              file={d.inFile}
              clearing={unmark.isPending}
              onClear={() => unmark.mutate()}
            />
          )}
          <ErrorText error={unmark.error} />
          <Field
            label="Due"
            hint={
              d.customerTerms
                ? `QuickBooks' import needs a due date. The default reads this customer's saved payment terms, “${d.customerTerms}” (Customers page).`
                : "QuickBooks' import needs a due date. The default reads “Net N” from your quote terms, or today for “due on receipt” or COD. Save a customer's own terms on the Customers page."
            }
          >
            <Select value={String(due)} onChange={(e) => setDueDays(Number(e.target.value))}>
              {[...new Set([...DUE_DAY_CHOICES, d.defaultDueDays])]
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n} value={String(n)}>
                    {n === 0 ? "On the invoice date" : `${n} days after the invoice date`}
                  </option>
                ))}
            </Select>
          </Field>
          <div>
            <Button
              variant="secondary"
              disabled={download.isPending || !ready}
              onClick={() =>
                download.mutate({
                  choices,
                  dueDays: due,
                  ...fileExtras,
                  ...(customerName !== null ? { customerName: customerName.trim() } : {}),
                })
              }
            >
              Download invoice CSV
            </Button>
          </div>
          <p className="text-stone-600">
            In QuickBooks Online: Settings, Import data, Invoices; upload the file, choose the
            MM/DD/YYYY date format, and match each column to the field of the same name. Turn on
            custom transaction numbers first to keep {docNumber}, and tick &ldquo;add new
            customers&rdquo; if this customer is new to your books. QuickBooks bills a part as
            &ldquo;Machined parts&rdquo; if that product exists, else its generic Sales item.
            QuickBooks does not take this import in a company that has set up sales tax. Each
            download is noted here and on the quote log so nobody imports it twice; download it
            again any time.
          </p>
          <ErrorText error={download.error} />
          <div className="mt-2 flex flex-col gap-2 border-t border-stone-200 pt-3">
            <p className="font-medium">QuickBooks Desktop</p>
            <Field label="Item" hint="Your item for machined parts; blank is “Machined parts”.">
              <Input
                value={names.itemName}
                maxLength={31}
                placeholder="Machined parts"
                onChange={(e) => setNames({ ...names, itemName: e.target.value })}
              />
            </Field>
            <Field label="Income account" hint="Where the sales post; blank is “Sales”.">
              <Input
                value={names.incomeAccount}
                maxLength={31}
                placeholder="Sales"
                onChange={(e) => setNames({ ...names, incomeAccount: e.target.value })}
              />
            </Field>
            <Field
              label="Terms"
              hint={
                d.customerTerms && termsTyped === null
                  ? "This customer's saved payment terms, as your Terms list should name them; blank writes none."
                  : "As your Terms list names them; blank writes none. The due date is set either way."
              }
            >
              <Input
                value={termsValue}
                maxLength={31}
                placeholder={`e.g. ${suggestedTermsName(due)}`}
                onChange={(e) => setTermsTyped(e.target.value)}
              />
            </Field>
            <div>
              <Button
                variant="secondary"
                disabled={desktop.isPending || !ready}
                onClick={() =>
                  desktop.mutate({
                    choices,
                    dueDays: due,
                    ...fileExtras,
                    ...(customerName !== null ? { customerName: customerName.trim() } : {}),
                    ...Object.fromEntries(
                      Object.entries({ ...names, terms: termsValue })
                        .map(([k, v]) => [k, v.trim()])
                        .filter(([, v]) => v !== ""),
                    ),
                  })
                }
              >
                Download for QuickBooks Desktop (.iif)
              </Button>
            </div>
            <p className="text-stone-600">
              In QuickBooks Desktop: back up the company file, then File, Utilities, Import, IIF
              Files, and choose this file. Any customer, item or account name your lists lack is
              added as new, so type the names exactly as your books have them. Same customer,
              invoice number, due date and parts as above.
            </p>
            <ErrorText error={desktop.error} />
          </div>
        </div>
      </details>
    </Card>
  );
}

/**
 * On the quote log: recently won quotes, ticked to go into one QuickBooks import file (Online CSV
 * or Desktop IIF), for the bookkeeper who invoices a week of wins at once. A quote that needs its
 * quantities picked, or was already sent through the connection, is listed with the reason and
 * cannot be ticked.
 */
export function InvoiceBatchCard({
  orgId,
  canCheckBooks,
}: {
  orgId: string;
  /** Estimators and up: may read the connected company's customer list. */
  canCheckBooks: boolean;
}) {
  const list = useQuery({
    queryKey: ["quickbooks", orgId, "invoice-batch"],
    queryFn: () => api<InvoiceBatchDto>(orgApi(orgId, "/quotes/invoice-batch")),
  });
  // With QuickBooks Online connected, each customer name is checked against the company's own
  // list before the file is made, as the send card does: an import adds a customer for every name
  // it lacks, so "Alpha Fixtures" beside "Alpha Fixtures, LLC" is caught here, not in the books.
  const status = useQuery({
    queryKey: statusKey(orgId),
    queryFn: () => api<QuickBooksStatusDto>(orgApi(orgId, "/quickbooks")),
    enabled: canCheckBooks && (list.data?.items.length ?? 0) > 0,
  });
  const booksOn =
    canCheckBooks &&
    (list.data?.items.length ?? 0) > 0 &&
    !!status.data?.available &&
    status.data.connection !== null;
  const books = useBooksCustomers(orgId, booksOn);
  const booksList = booksOn ? (books.data?.customers ?? null) : null;
  const [ticked, setTicked] = useState<Set<string> | null>(null);
  const [dueDays, setDueDays] = useState<number | null>(null);
  const [names, setNames] = useState({ itemName: "", incomeAccount: "", terms: "" });
  // Customer names typed on this card, by customer key; saved on the server with the download.
  const [typed, setTyped] = useState<Record<string, string>>({});
  // The names section opens by itself when a name needs a look, and then stays as the user leaves
  // it: fixing the last flagged name must not fold the section shut under the cursor.
  const [namesOpen, setNamesOpen] = useState<boolean | null>(null);
  // The download is recorded on the server: reload the list (now marked) and reset the ticks to
  // the new default, so the next week's file starts without these quotes.
  const recorded = async () => {
    await queryClient.invalidateQueries({ queryKey: ["quickbooks", orgId] });
    setTicked(null);
    setTyped({});
  };
  const csv = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      downloadPost(orgId, "/quotes/quickbooks-batch.csv", body, "invoices-quickbooks.csv"),
    onSuccess: recorded,
  });
  const iif = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      downloadPost(orgId, "/quotes/quickbooks-batch.iif", body, "invoices-quickbooks-desktop.iif"),
    onSuccess: recorded,
  });
  // "Not imported": forget a quote's file record so it is ticked by default again.
  const unmark = useMutation({
    mutationFn: (quoteId: string) => clearFileRecord(orgId, quoteId),
    onSuccess: recorded,
  });
  const d = list.data;
  if (!d || d.items.length === 0) return null;
  const ready = d.items.filter((i) => i.problem === null);
  // Default: every ready quote not already in a file, up to the file's limit.
  const fresh = ready.filter((i) => i.inFile === null);
  const chosen = ticked ?? new Set(fresh.slice(0, d.maxInvoices).map((i) => i.quoteId));
  const picked = d.items.filter((i) => chosen.has(i.quoteId) && i.problem === null);
  const rows = picked.reduce((n, i) => n + i.lineCount, 0);
  const total = picked.reduce((s, i) => s + (i.totalCents ?? 0), 0);
  const tooMany = picked.length > d.maxInvoices || rows > d.maxRows;
  const due = dueDays ?? d.defaultDueDays;
  // Picked customers with saved payment terms: their invoices keep those terms (server rule).
  const savedTerms = [
    ...new Map(
      picked.flatMap((i) =>
        i.paymentTerms
          ? [[i.customerCompany.toLowerCase(), `${i.customerCompany} (${i.paymentTerms})`]]
          : [],
      ),
    ).values(),
  ];
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setTicked(next);
  };
  const quoteIds = picked.map((i) => i.quoteId);
  const can = quoteIds.length > 0 && !tooMany;
  // One row per customer in the file, with the name its invoices will carry.
  const customers = [
    ...new Map(picked.map((i) => [customerKey(i.customerCompany), i] as const)).entries(),
  ].map(([key, i]) => {
    const value = typed[key] ?? i.booksCustomer ?? "";
    const name = collapseSpaces(value) || collapseSpaces(i.customerCompany);
    return { key, company: i.customerCompany, value, name, tooLong: name.length > 41 };
  });
  const counts = booksList
    ? countBooksMatches(
        customers.map((c) => c.name),
        booksList,
      )
    : null;
  const unsure = counts ? counts.close + counts["missing-job"] : 0;
  const customerNames = customers
    .filter((c) => typed[c.key] !== undefined)
    .map((c) => ({ customer: c.company, name: c.value.trim() }));
  const longNames = customers.filter((c) => c.tooLong).length;
  const named = (body: Record<string, unknown>) =>
    customerNames.length > 0 ? { ...body, customerNames } : body;
  return (
    <Card title="Won quotes into QuickBooks, in one file">
      <p className="mb-2 text-sm text-stone-600">
        Tick the won quotes to invoice and download one file for QuickBooks&apos; own import: one
        invoice per quote, numbered as on its quote page, each part at the quantity the customer
        accepted online or its only quoted quantity. A quote that already went into a file says when
        and starts unticked; tick it again if that import did not go through.
      </p>
      <div className="max-h-80 overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-stone-500">
            <tr>
              <th className="py-1">
                <span className="sr-only">In the file</span>
              </th>
              <th>Invoice</th>
              <th>Customer</th>
              <th className="text-right">Total</th>
              <th className="text-right">Won</th>
            </tr>
          </thead>
          <tbody>
            {d.items.map((i) => (
              <tr key={i.quoteId} className="border-t border-stone-100 align-top">
                <td className="py-1.5 pr-2">
                  <input
                    type="checkbox"
                    aria-label={`Invoice ${i.label}`}
                    checked={i.problem === null && chosen.has(i.quoteId)}
                    disabled={i.problem !== null}
                    onChange={() => toggle(i.quoteId)}
                  />
                </td>
                <td className="py-1.5">
                  {i.docNumber}
                  {i.problem && <div className="text-xs text-stone-500">{i.problem}</div>}
                  {!i.problem && i.inFile && (
                    <div className="text-xs text-amber-800">
                      In a {formatName(i.inFile.format)} file {i.inFile.exportedAt.slice(0, 10)}{" "}
                      <button
                        type="button"
                        className="underline"
                        disabled={unmark.isPending}
                        aria-label={`Invoice ${i.docNumber} was not imported`}
                        onClick={() => unmark.mutate(i.quoteId)}
                      >
                        not imported
                      </button>
                    </div>
                  )}
                </td>
                <td>{i.customerCompany}</td>
                <td className="text-right">{i.totalCents === null ? "—" : money(i.totalCents)}</td>
                <td className="text-right text-stone-500">{i.decidedAt?.slice(0, 10) ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm">
        {picked.length} invoice{picked.length === 1 ? "" : "s"}, {rows} line
        {rows === 1 ? "" : "s"}, {money(total)}
        {tooMany && (
          <span className="ml-2 text-red-700" role="alert">
            QuickBooks imports at most {d.maxInvoices} invoices and {d.maxRows} lines a file: untick
            some.
          </span>
        )}
      </p>
      <div className="mt-2 flex flex-col gap-2 text-sm">
        <Field
          label="Due"
          hint={
            savedTerms.length > 0
              ? `One due date rule for every invoice in the file, except customers with payment terms saved on the Customers page, which keep their own: ${savedTerms.join("; ")}.`
              : "One due date rule for every invoice in the file. A customer's payment terms saved on the Customers page win over it."
          }
        >
          <Select value={String(due)} onChange={(e) => setDueDays(Number(e.target.value))}>
            {[...new Set([...DUE_DAY_CHOICES, d.defaultDueDays])]
              .sort((a, b) => a - b)
              .map((n) => (
                <option key={n} value={String(n)}>
                  {n === 0 ? "On the invoice date" : `${n} days after the invoice date`}
                </option>
              ))}
          </Select>
        </Field>
        {customers.length > 0 && (
          <details
            open={namesOpen ?? (longNames > 0 || unsure > 0)}
            onToggle={(e) => setNamesOpen(e.currentTarget.open)}
          >
            <summary className="cursor-pointer">
              Customer names in your QuickBooks
              {counts && (
                <span className="ml-2 text-stone-600">
                  {counts.exact} already there, {counts.new} new
                </span>
              )}
              {unsure > 0 && (
                <span className="ml-2 text-amber-800">{unsure} to check against your books</span>
              )}
              {longNames > 0 && (
                <span className="ml-2 text-red-700">
                  {longNames} too long for QuickBooks Desktop
                </span>
              )}
            </summary>
            <p className="mt-1 text-stone-600">
              QuickBooks matches each invoice&apos;s customer by exact name and adds a new customer
              for a name it lacks. Where your books spell a customer differently from the quote,
              type it once: it is remembered for later files. Blank is the quote&apos;s company.
            </p>
            {booksOn && books.error && (
              <p className="mt-1 text-stone-600">
                Could not read your QuickBooks customer list, so the names are not checked here.
              </p>
            )}
            {booksOn && !books.data && !books.error && (
              <p className="mt-1 text-stone-600">Reading your QuickBooks customers…</p>
            )}
            {booksList && <BooksCustomerList id={BATCH_LIST_ID} customers={booksList} />}
            <div className="mt-2 flex flex-col gap-3">
              {customers.map((c) => (
                <div key={c.key} className="flex flex-col gap-1">
                  <Field
                    label={c.company}
                    hint={
                      c.tooLong
                        ? "Over 41 characters: QuickBooks Desktop needs a shorter name."
                        : undefined
                    }
                  >
                    <Input
                      value={c.value}
                      maxLength={41}
                      placeholder={c.company.slice(0, 41)}
                      aria-label={`QuickBooks name for ${c.company}`}
                      list={booksList ? BATCH_LIST_ID : undefined}
                      onChange={(e) => setTyped({ ...typed, [c.key]: e.target.value })}
                    />
                  </Field>
                  {booksList && (
                    <BooksMatchNote
                      name={c.name}
                      customers={booksList}
                      onPick={(n) => setTyped({ ...typed, [c.key]: n })}
                      adds="the Online file adds"
                    />
                  )}
                </div>
              ))}
            </div>
            {books.data?.truncated && booksList && (
              <p className="mt-1 text-stone-600">{TRUNCATED_NOTE}</p>
            )}
          </details>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={!can || csv.isPending}
            onClick={() => csv.mutate(named({ quoteIds, dueDays: due }))}
          >
            Download for QuickBooks Online (.csv)
          </Button>
        </div>
        <ErrorText error={csv.error} />
        <ErrorText error={unmark.error} />
        <details>
          <summary className="cursor-pointer">QuickBooks Desktop (.iif)</summary>
          <div className="mt-2 flex flex-col gap-2">
            <Field label="Item" hint="Your item for machined parts; blank is “Machined parts”.">
              <Input
                value={names.itemName}
                maxLength={31}
                placeholder="Machined parts"
                onChange={(e) => setNames({ ...names, itemName: e.target.value })}
              />
            </Field>
            <Field label="Income account" hint="Where the sales post; blank is “Sales”.">
              <Input
                value={names.incomeAccount}
                maxLength={31}
                placeholder="Sales"
                onChange={(e) => setNames({ ...names, incomeAccount: e.target.value })}
              />
            </Field>
            <Field
              label="Terms"
              hint="As your Terms list names them; blank writes none. The due date is set either way."
            >
              <Input
                value={names.terms}
                maxLength={31}
                placeholder={`e.g. ${suggestedTermsName(due)}`}
                onChange={(e) => setNames({ ...names, terms: e.target.value })}
              />
            </Field>
            <div>
              <Button
                variant="secondary"
                disabled={!can || iif.isPending}
                onClick={() =>
                  iif.mutate(
                    named({
                      quoteIds,
                      dueDays: due,
                      ...Object.fromEntries(
                        Object.entries(names)
                          .map(([k, v]) => [k, v.trim()])
                          .filter(([, v]) => v !== ""),
                      ),
                    }),
                  )
                }
              >
                Download for QuickBooks Desktop (.iif)
              </Button>
            </div>
            <p className="text-stone-600">
              Each invoice&apos;s customer is its name under &ldquo;Customer names in your
              QuickBooks&rdquo; above, else the quote&apos;s customer company, matched exactly by
              QuickBooks Desktop (a name it lacks is added as a new customer).
            </p>
            <ErrorText error={iif.error} />
          </div>
        </details>
        <p className="text-stone-600">
          Online: Settings, Import data, Invoices, MM/DD/YYYY dates. Desktop: back up, then File,
          Utilities, Import, IIF Files. Each download is remembered here, never sent anywhere.
        </p>
      </div>
    </Card>
  );
}

const BATCH_LIST_ID = "qbo-batch-customers";

const formatName = (f: "csv" | "iif") => (f === "iif" ? "QuickBooks Desktop" : "QuickBooks Online");

/**
 * On a quote's QuickBooks card, before it is sent: which address the bill will carry, so nobody
 * finds out from the printed invoice. The lines are the server's (`invoiceBillTo`), the same the
 * send and the Desktop file use; the Online import CSV has no address column (docs/QUICKBOOKS.md).
 */
export function BillToNote({ billTo, canPush }: { billTo: string[]; canPush: boolean }) {
  if (billTo.length === 0) {
    return (
      <p className="text-sm text-stone-600" data-testid="qbo-bill-to">
        Bill to: no address is saved for this customer, so{" "}
        {canPush
          ? "QuickBooks uses the billing address it already has for them"
          : "the import file leaves the address blank and QuickBooks uses the one it has for them"}
        . Add one in the address card below to print it on the invoice.
      </p>
    );
  }
  return (
    <div className="text-sm text-stone-700" data-testid="qbo-bill-to">
      <p>
        Bill to, as {canPush ? "the invoice" : "the QuickBooks Desktop file"} will show it (from the
        address card below):
      </p>
      <address className="ml-3 whitespace-pre-line not-italic">{billTo.join("\n")}</address>
      <p className="text-stone-600">
        The QuickBooks Online import CSV carries no address: QuickBooks uses the one it has for this
        customer.
      </p>
    </div>
  );
}

/** On a quote's QuickBooks card: when it last went into an import file, so it is not billed twice. */
function FileExportNote({
  file,
  clearing,
  onClear,
}: {
  file: QuickBooksFileExportDto;
  clearing: boolean;
  onClear: () => void;
}) {
  return (
    <div className="rounded bg-amber-50 px-2 py-1 text-amber-900" role="status">
      <p>
        Already downloaded as invoice {file.docNumber} ({money(file.totalCents)}) in a{" "}
        {formatName(file.format)} file on {file.exportedAt.slice(0, 10)}
        {file.exportedByName ? ` by ${file.exportedByName}` : ""}. If that file was imported, a
        second import bills the customer twice.
      </p>
      <p className="mt-1">
        Import failed, or the file was never used?{" "}
        <button type="button" className="underline" disabled={clearing} onClick={onClear}>
          Mark as not imported
        </button>{" "}
        and the quote log ticks it again for the next file.
      </p>
    </div>
  );
}

/** "Not imported": the server forgets the quote's file record (services/quickbooks-exports.ts). */
function clearFileRecord(orgId: string, quoteId: string) {
  return api<QuoteQuickBooksDto>(orgApi(orgId, `/quotes/${quoteId}/quickbooks-file`), {
    method: "DELETE",
  });
}
