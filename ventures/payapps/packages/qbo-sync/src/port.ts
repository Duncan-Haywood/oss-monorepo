/**
 * The AccountingSync port: what an app needs from an accounting system, in the app's own terms.
 *
 * Money is always integer cents in this port. Implementations convert at their boundary
 * (QuickBooks Online uses decimal amounts). Dates are ISO calendar dates, "YYYY-MM-DD".
 */

export type Cents = number;
export type IsoDate = string;

export interface CustomerInput {
  /** Unique per company in QuickBooks Online; used as the match key by `upsertCustomer`. */
  displayName: string;
  companyName?: string;
  email?: string;
}

export interface Customer {
  id: string;
  syncToken: string;
  displayName: string;
  companyName?: string;
  email?: string;
}

/**
 * One entry of the company's customer list: a customer, or a job (sub-customer) under one. A job's
 * `fullName` is "Customer:Job", the form QuickBooks Desktop files use; a customer's is its display
 * name.
 */
export interface CustomerListEntry {
  id: string;
  displayName: string;
  fullName: string;
  companyName?: string;
  /** True for a job (sub-customer), whose parent is named in `fullName`. */
  job: boolean;
}

/** The company's active customers and jobs, and whether the list stopped short of all of them. */
export interface CustomerList {
  customers: CustomerListEntry[];
  truncated: boolean;
}

export type ItemType = "Service" | "NonInventory";

export interface ItemInput {
  /** Match key for `ensureItem`. */
  name: string;
  type: ItemType;
  /** Account the item posts to when it appears on an invoice line. */
  incomeAccountId: string;
  description?: string;
}

export interface Item {
  id: string;
  syncToken: string;
  name: string;
  type: string;
  incomeAccountId?: string;
  /** The income account's name, when the accounting system returns it with the item. */
  incomeAccountName?: string;
}

export type AccountType = "Other Current Asset" | "Income" | "Other Current Liability";

export interface AccountInput {
  /** Match key for `ensureAccount`. */
  name: string;
  accountType: AccountType;
  /** An AccountSubTypeEnum value, e.g. "OtherCurrentAssets". */
  accountSubType?: string;
  description?: string;
}

export interface Account {
  id: string;
  syncToken: string;
  name: string;
  accountType: string;
  accountSubType?: string;
}

export interface InvoiceLineInput {
  itemId: string;
  /** Signed: a negative amount is allowed (the retainage-held line is negative). */
  amountCents: Cents;
  description?: string;
  qty?: number;
  /** When set with `qty`, unitPriceCents × qty must equal amountCents. */
  unitPriceCents?: Cents;
  /**
   * The line's class (QuickBooks `SalesItemLineDetail.ClassRef`), for a company that tracks
   * classes on each line (`TrackingPrefs.classTracking === "per-line"`).
   */
  classId?: string;
}

/**
 * Class and location tracking on a sales transaction. QuickBooks Online Plus and Advanced turn
 * these on in Account and settings: classes either per transaction or per line, and locations
 * (the API's `Department`) per transaction.
 */
export interface TransactionTracking {
  /**
   * The transaction's class (`ClassRef` on the transaction), for a company that tracks one class
   * per transaction (`classTracking === "per-transaction"`). Lines take `classId` instead.
   */
  classId?: string;
  /** The transaction's location (QuickBooks `DepartmentRef`). */
  locationId?: string;
}

export interface InvoiceInput extends TransactionTracking {
  customerId: string;
  /** Your reference (e.g. "PA-0003"). Used for idempotent retries via `findInvoiceByDocNumber`. */
  docNumber?: string;
  txnDate?: IsoDate;
  dueDate?: IsoDate;
  privateNote?: string;
  /**
   * The invoice's own billing email (QuickBooks `BillEmail`), where QuickBooks sends the invoice
   * when the user emails it from QuickBooks. One address. Set per invoice, not on the customer, so
   * two jobs for the same customer can bill different contacts.
   */
  billEmail?: string;
  /**
   * The invoice's own bill-to address (QuickBooks `BillAddr`, `Line1` to `Line5`), one line each,
   * printed in the invoice's "Bill to" box. Omitted, QuickBooks fills in the customer's own billing
   * address. 1 to 5 non-blank lines of at most 500 characters (QuickBooks' limit per line).
   */
  billAddr?: string[];
  /**
   * The invoice's own ship-to address (QuickBooks `ShipAddr`, `Line1` to `Line5`), printed in the
   * invoice's "Ship to" box. Omitted, QuickBooks fills in the customer's own shipping address. The
   * same limits as `billAddr`.
   */
  shipAddr?: string[];
  /**
   * The message printed on the customer's copy of the invoice (QuickBooks `CustomerMemo`, "Message
   * displayed on invoice"). At most 1,000 characters.
   */
  customerMemo?: string;
  /**
   * Idempotency key, sent as `requestid` (see `PaymentInput.requestId`): one stable id per invoice,
   * so a retry after a lost response does not create the invoice twice.
   */
  requestId?: string;
  lines: InvoiceLineInput[];
}

export interface InvoiceLine {
  itemId: string;
  amountCents: Cents;
  description?: string;
  qty?: number;
  unitPriceCents?: Cents;
  classId?: string;
}

export interface Invoice {
  id: string;
  syncToken: string;
  customerId: string;
  docNumber?: string;
  txnDate?: IsoDate;
  dueDate?: IsoDate;
  billEmail?: string;
  /** The bill-to lines (`BillAddr.Line1` to `Line5`), when the invoice has any. */
  billAddr?: string[];
  /** The ship-to lines (`ShipAddr.Line1` to `Line5`), when the invoice has any. */
  shipAddr?: string[];
  customerMemo?: string;
  classId?: string;
  locationId?: string;
  totalCents: Cents;
  balanceCents: Cents;
  lines: InvoiceLine[];
}

export interface PaymentApplication {
  invoiceId: string;
  amountCents: Cents;
}

export interface PaymentInput {
  customerId: string;
  totalCents: Cents;
  txnDate?: IsoDate;
  /** Check number or processor reference. */
  paymentRefNum?: string;
  /** Sum may be less than totalCents; the remainder stays unapplied on the customer. */
  applyTo: PaymentApplication[];
  /**
   * Idempotency key, sent as QuickBooks' `requestid` query parameter (Intuit's Java SDK sends a
   * 32-character hex id on every create). Use one stable id per payment so a retry after a lost
   * response does not record the payment twice. Letters, digits and hyphens, at most 50.
   */
  requestId?: string;
}

export interface Payment {
  id: string;
  syncToken: string;
  customerId: string;
  totalCents: Cents;
  unappliedCents: Cents;
  txnDate?: IsoDate;
  paymentRefNum?: string;
  appliedTo: PaymentApplication[];
}

export interface CreditMemoInput extends TransactionTracking {
  customerId: string;
  /** Your reference (e.g. "CR24-117-03"). Used for idempotent retries via `findCreditMemoByDocNumber`. */
  docNumber?: string;
  txnDate?: IsoDate;
  privateNote?: string;
  /** Positive amounts: what the customer is credited. */
  lines: InvoiceLineInput[];
  /** Idempotency key, sent as `requestid` (see `PaymentInput.requestId`). */
  requestId?: string;
}

export interface CreditMemo {
  id: string;
  syncToken: string;
  customerId: string;
  docNumber?: string;
  txnDate?: IsoDate;
  totalCents: Cents;
  /** Credit not yet applied to any invoice (QuickBooks `RemainingCredit`). */
  remainingCents: Cents;
}

/**
 * Apply part of a credit memo to one invoice: in QuickBooks Online a payment of zero whose lines
 * link the invoice and the credit memo for the same amount.
 */
export interface CreditApplicationInput {
  customerId: string;
  invoiceId: string;
  creditMemoId: string;
  amountCents: Cents;
  txnDate?: IsoDate;
  requestId?: string;
}

/** A class or a location (QuickBooks `Class` or `Department`), active. */
export interface TrackingCategory {
  id: string;
  name: string;
  /** With its parents, "Parent:Child" (QuickBooks `FullyQualifiedName`); else the name. */
  fullName: string;
}

/**
 * How a company tracks classes and locations (QuickBooks `Preferences.AccountingInfoPrefs`:
 * `ClassTrackingPerTxn`, `ClassTrackingPerTxnLine`, `TrackDepartments`, `DepartmentTerminology`).
 */
export interface TrackingPrefs {
  /** "off", one class per transaction, or one class per line. */
  classTracking: "off" | "per-transaction" | "per-line";
  locationTracking: boolean;
  /** What the company calls locations ("Location", "Division", "Property"...), when it says. */
  locationLabel: string | null;
  /**
   * The company's home currency, an ISO 4217 code (`CurrencyPrefs.HomeCurrency`), when the
   * preferences carry it. Amounts on a transaction with no currency of its own are in it.
   */
  homeCurrency?: string;
}

/** A vendor (a supplier or a sub-subcontractor), active. */
export interface Vendor {
  id: string;
  displayName: string;
}

/** A vendor's bill with money still owed on it (QuickBooks `Bill` with `Balance` above zero). */
export interface OpenBill {
  id: string;
  vendorId: string;
  docNumber?: string;
  txnDate?: IsoDate;
  dueDate?: IsoDate;
  totalCents: Cents;
  /** What is still owed on the bill. */
  balanceCents: Cents;
}

export interface BillPaymentApplication {
  billId: string;
  amountCents: Cents;
}

/**
 * A bill payment by check (QuickBooks `BillPayment` with `PayType` "Check"): money paid to a
 * vendor out of a bank account, applied to the vendor's bills. Every cent is applied: the port
 * never leaves a vendor prepayment unapplied.
 */
export interface BillPaymentInput {
  vendorId: string;
  /** The bank account the check is drawn on (an account of type "Bank"). */
  bankAccountId: string;
  totalCents: Cents;
  txnDate?: IsoDate;
  /** The check number, at most 21 characters (QuickBooks `DocNumber`). */
  docNumber?: string;
  /** At most 4,000 characters (QuickBooks `PrivateNote`). */
  privateNote?: string;
  /** Must sum to `totalCents`, one entry per bill. */
  applyTo: BillPaymentApplication[];
  /** Idempotency key, sent as `requestid` (see `PaymentInput.requestId`). */
  requestId?: string;
}

export interface BillPayment {
  id: string;
  syncToken: string;
  vendorId: string;
  bankAccountId?: string;
  totalCents: Cents;
  txnDate?: IsoDate;
  docNumber?: string;
  appliedTo: BillPaymentApplication[];
}

/** The account and item used by the retainage pattern (see retainage.ts and the README). */
export interface RetainageSetup {
  account: Account;
  item: Item;
}

export interface RetainageSetupOptions {
  accountName?: string;
  itemName?: string;
  /** Defaults to "OtherCurrentAssets". */
  accountSubType?: string;
}

export const DEFAULT_RETAINAGE_ACCOUNT_NAME = "Retainage Receivable";
export const DEFAULT_RETAINAGE_ITEM_NAME = "Retainage";

export interface AccountingSync {
  findCustomerByDisplayName(displayName: string): Promise<Customer | null>;
  /** Find by display name; create if missing; update email/company name if they differ. */
  upsertCustomer(input: CustomerInput): Promise<Customer>;
  /** Active customers and jobs, sorted by full name; at most 10,000 (`truncated` says so). */
  listCustomers(): Promise<CustomerList>;

  findItemByName(name: string): Promise<Item | null>;
  /** Find by name or create. An existing item is returned unchanged. */
  ensureItem(input: ItemInput): Promise<Item>;
  /** One active item by id; null when it does not exist or was made inactive. */
  getItem(id: string): Promise<Item | null>;
  /**
   * The active Service and NonInventory items that post to an income account: the items a
   * company could bill a pay application with. Sorted by name; at most 1,000.
   */
  listSaleItems(): Promise<Item[]>;

  findAccountByName(name: string): Promise<Account | null>;
  /** Find by name or create. An existing account is returned unchanged. */
  ensureAccount(input: AccountInput): Promise<Account>;

  createInvoice(input: InvoiceInput): Promise<Invoice>;
  getInvoice(id: string): Promise<Invoice | null>;
  findInvoiceByDocNumber(docNumber: string): Promise<Invoice | null>;

  recordPayment(input: PaymentInput): Promise<Payment>;
  getPayment(id: string): Promise<Payment | null>;

  createCreditMemo(input: CreditMemoInput): Promise<CreditMemo>;
  getCreditMemo(id: string): Promise<CreditMemo | null>;
  findCreditMemoByDocNumber(docNumber: string): Promise<CreditMemo | null>;
  /** Apply a credit memo to an invoice (a zero payment linking both). */
  applyCreditMemo(input: CreditApplicationInput): Promise<Payment>;

  /** Whether and how the company tracks classes and locations. */
  getTrackingPrefs(): Promise<TrackingPrefs>;
  /** The company's active classes, sorted by full name; at most 1,000. */
  listClasses(): Promise<TrackingCategory[]>;
  /** One active class by id; null when it does not exist or was made inactive. */
  getClass(id: string): Promise<TrackingCategory | null>;
  /** The company's active locations (QuickBooks departments), sorted by full name; at most 1,000. */
  listLocations(): Promise<TrackingCategory[]>;
  /** One active location by id; null when it does not exist or was made inactive. */
  getLocation(id: string): Promise<TrackingCategory | null>;

  /** Ensure the retainage-receivable account and the retainage item exist. Idempotent. */
  ensureRetainageSetup(options?: RetainageSetupOptions): Promise<RetainageSetup>;
  /** The company's active vendors, sorted by display name; at most 10,000. */
  listVendors(): Promise<Vendor[]>;
  /** One vendor's bills with a balance still owed, oldest first. */
  listOpenBills(vendorId: string): Promise<OpenBill[]>;
  /** The company's active bank accounts (AccountType "Bank"), sorted by name. */
  listBankAccounts(): Promise<Account[]>;
  /** Pay a vendor's bills by check out of a bank account (a QuickBooks `BillPayment`). */
  payBills(input: BillPaymentInput): Promise<BillPayment>;
  getBillPayment(id: string): Promise<BillPayment | null>;
}

/** Thrown for invalid input before anything is sent to the accounting system. */
export class AccountingValidationError extends Error {
  override name = "AccountingValidationError";
}

/** QuickBooks Online caps an email address at 100 characters. */
export const QBO_EMAIL_MAX = 100;

/** One plain address: no spaces, commas, semicolons or angle brackets, one "@", a dotted domain. */
export function isSingleEmailAddress(value: string): boolean {
  return value.length <= QBO_EMAIL_MAX && /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]+$/.test(value);
}

const REF_ID = /^[0-9A-Za-z-]{1,40}$/;

function validateTracking(input: TransactionTracking, lines: InvoiceLineInput[]): void {
  for (const [field, value] of [
    ["classId", input.classId],
    ["locationId", input.locationId],
  ] as const) {
    if (value !== undefined && !REF_ID.test(value)) {
      throw new AccountingValidationError(`${field} must be a QuickBooks id`);
    }
  }
  for (const [i, line] of lines.entries()) {
    if (line.classId !== undefined && !REF_ID.test(line.classId)) {
      throw new AccountingValidationError(`line ${i}: classId must be a QuickBooks id`);
    }
  }
}

/** QuickBooks Online's limit on an invoice's customer message. */
export const CUSTOMER_MEMO_MAX = 1000;
/** QuickBooks' `PhysicalAddress` has `Line1` to `Line5`, each at most 500 characters. */
export const BILL_ADDR_MAX_LINES = 5;
export const BILL_ADDR_LINE_MAX = 500;

/** A QuickBooks `PhysicalAddress` as lines: 1 to 5, each one non-blank line of at most 500 characters. */
function validateAddressLines(field: string, lines: string[] | undefined): void {
  if (lines === undefined) return;
  if (lines.length === 0 || lines.length > BILL_ADDR_MAX_LINES) {
    throw new AccountingValidationError(`${field} must have 1 to ${BILL_ADDR_MAX_LINES} lines`);
  }
  for (const l of lines) {
    if (!l.trim() || l.length > BILL_ADDR_LINE_MAX || /[\r\n]/.test(l)) {
      throw new AccountingValidationError(
        `each ${field} line must be one non-blank line of at most ${BILL_ADDR_LINE_MAX} characters`,
      );
    }
  }
}

export function validateInvoiceInput(input: InvoiceInput): void {
  if (!input.customerId) throw new AccountingValidationError("customerId is required");
  validateTracking(input, input.lines);
  if (input.billEmail !== undefined && !isSingleEmailAddress(input.billEmail)) {
    throw new AccountingValidationError("billEmail must be one email address");
  }
  validateAddressLines("billAddr", input.billAddr);
  validateAddressLines("shipAddr", input.shipAddr);
  if (input.customerMemo !== undefined && input.customerMemo.length > CUSTOMER_MEMO_MAX) {
    throw new AccountingValidationError(
      `customerMemo must be at most ${CUSTOMER_MEMO_MAX} characters`,
    );
  }
  if (input.requestId !== undefined && !/^[A-Za-z0-9-]{1,50}$/.test(input.requestId)) {
    throw new AccountingValidationError("requestId must be 1-50 letters, digits or hyphens");
  }
  if (input.lines.length === 0) {
    throw new AccountingValidationError("an invoice needs at least one line");
  }
  let total = 0;
  for (const [i, line] of input.lines.entries()) {
    if (!line.itemId) throw new AccountingValidationError(`line ${i}: itemId is required`);
    if (!Number.isSafeInteger(line.amountCents)) {
      throw new AccountingValidationError(`line ${i}: amountCents must be an integer`);
    }
    if (line.unitPriceCents !== undefined && line.qty !== undefined) {
      const product = Math.round(line.unitPriceCents * line.qty);
      if (product !== line.amountCents) {
        throw new AccountingValidationError(
          `line ${i}: unitPriceCents × qty (${product}) does not equal amountCents (${line.amountCents})`,
        );
      }
    }
    total += line.amountCents;
  }
  if (!Number.isSafeInteger(total)) {
    throw new AccountingValidationError("invoice total is too large to total exactly in cents");
  }
  if (total < 0) {
    throw new AccountingValidationError(`invoice total is negative (${total} cents)`);
  }
  for (const [field, value] of [
    ["txnDate", input.txnDate],
    ["dueDate", input.dueDate],
  ] as const) {
    if (value !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new AccountingValidationError(`${field} must be YYYY-MM-DD`);
    }
  }
}

export function validatePaymentInput(input: PaymentInput): void {
  if (!input.customerId) throw new AccountingValidationError("customerId is required");
  if (!Number.isSafeInteger(input.totalCents) || input.totalCents <= 0) {
    throw new AccountingValidationError("totalCents must be a positive integer");
  }
  let applied = 0;
  for (const a of input.applyTo) {
    if (!Number.isSafeInteger(a.amountCents) || a.amountCents <= 0) {
      throw new AccountingValidationError("each applied amount must be a positive integer");
    }
    applied += a.amountCents;
  }
  if (!Number.isSafeInteger(applied)) {
    throw new AccountingValidationError("applied amounts are too large to total exactly in cents");
  }
  if (applied > input.totalCents) {
    throw new AccountingValidationError(
      `applied amounts (${applied}) exceed the payment total (${input.totalCents})`,
    );
  }
  if (input.requestId !== undefined && !/^[A-Za-z0-9-]{1,50}$/.test(input.requestId)) {
    throw new AccountingValidationError("requestId must be 1-50 letters, digits or hyphens");
  }
}

const REQUEST_ID = /^[A-Za-z0-9-]{1,50}$/;

export function validateCreditMemoInput(input: CreditMemoInput): void {
  if (!input.customerId) throw new AccountingValidationError("customerId is required");
  validateTracking(input, input.lines);
  if (input.lines.length === 0) {
    throw new AccountingValidationError("a credit memo needs at least one line");
  }
  for (const [i, line] of input.lines.entries()) {
    if (!line.itemId) throw new AccountingValidationError(`line ${i}: itemId is required`);
    if (!Number.isSafeInteger(line.amountCents) || line.amountCents <= 0) {
      throw new AccountingValidationError(`line ${i}: amountCents must be a positive integer`);
    }
  }
  if (input.txnDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(input.txnDate)) {
    throw new AccountingValidationError("txnDate must be YYYY-MM-DD");
  }
  if (input.requestId !== undefined && !REQUEST_ID.test(input.requestId)) {
    throw new AccountingValidationError("requestId must be 1-50 letters, digits or hyphens");
  }
}

export function validateCreditApplicationInput(input: CreditApplicationInput): void {
  if (!input.customerId) throw new AccountingValidationError("customerId is required");
  if (!input.invoiceId) throw new AccountingValidationError("invoiceId is required");
  if (!input.creditMemoId) throw new AccountingValidationError("creditMemoId is required");
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    throw new AccountingValidationError("amountCents must be a positive integer");
  }
  if (input.txnDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(input.txnDate)) {
    throw new AccountingValidationError("txnDate must be YYYY-MM-DD");
  }
  if (input.requestId !== undefined && !REQUEST_ID.test(input.requestId)) {
    throw new AccountingValidationError("requestId must be 1-50 letters, digits or hyphens");
  }
}

/** QuickBooks Online's longest `DocNumber`. */
export const DOC_NUMBER_MAX = 21;
/** QuickBooks Online's longest `PrivateNote` (memo). */
export const PRIVATE_NOTE_MAX = 4000;

export function validateBillPaymentInput(input: BillPaymentInput): void {
  for (const [field, value] of [
    ["vendorId", input.vendorId],
    ["bankAccountId", input.bankAccountId],
  ] as const) {
    if (!REF_ID.test(value ?? ""))
      throw new AccountingValidationError(`${field} must be a QuickBooks id`);
  }
  if (!Number.isSafeInteger(input.totalCents) || input.totalCents <= 0) {
    throw new AccountingValidationError("totalCents must be a positive integer");
  }
  if (input.applyTo.length === 0) {
    throw new AccountingValidationError("a bill payment must be applied to at least one bill");
  }
  const seen = new Set<string>();
  let applied = 0;
  for (const a of input.applyTo) {
    if (!REF_ID.test(a.billId ?? ""))
      throw new AccountingValidationError("billId must be a QuickBooks id");
    if (seen.has(a.billId)) throw new AccountingValidationError(`bill ${a.billId} is listed twice`);
    seen.add(a.billId);
    if (!Number.isSafeInteger(a.amountCents) || a.amountCents <= 0) {
      throw new AccountingValidationError("each applied amount must be a positive integer");
    }
    applied += a.amountCents;
  }
  if (applied !== input.totalCents) {
    throw new AccountingValidationError(
      `the amounts applied to bills (${applied} cents) must equal the payment (${input.totalCents} cents)`,
    );
  }
  if (input.txnDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(input.txnDate)) {
    throw new AccountingValidationError("txnDate must be YYYY-MM-DD");
  }
  if (
    input.docNumber !== undefined &&
    (input.docNumber.length === 0 || input.docNumber.length > DOC_NUMBER_MAX)
  ) {
    throw new AccountingValidationError(`docNumber must be 1-${DOC_NUMBER_MAX} characters`);
  }
  if (input.privateNote !== undefined && input.privateNote.length > PRIVATE_NOTE_MAX) {
    throw new AccountingValidationError(
      `privateNote must be at most ${PRIVATE_NOTE_MAX} characters`,
    );
  }
  if (input.requestId !== undefined && !REQUEST_ID.test(input.requestId)) {
    throw new AccountingValidationError("requestId must be 1-50 letters, digits or hyphens");
  }
}
