// Paying a vendor's bills by check (QuickBooks BillPayment): the request body, the vendor, open
// bill and bank account reads, validation, and the in-memory fake.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FakeAccountingSync } from "../src/fake.ts";
import type { AccessTokenProvider } from "../src/oauth.ts";
import {
  AccountingValidationError,
  type BillPaymentInput,
  validateBillPaymentInput,
} from "../src/port.ts";
import { billPaymentToQbo, QuickBooksOnlineSync } from "../src/qbo.ts";
import { jsonBody, type ScriptedResponse, scriptedFetch } from "./http.ts";

const tokens: AccessTokenProvider = {
  realmId: "9130",
  getAccessToken: async () => "access",
  forceRefresh: async () => "access",
};

function setup(script: ScriptedResponse[]) {
  const http = scriptedFetch(script);
  return {
    http,
    sync: new QuickBooksOnlineSync({ tokens, environment: "sandbox", fetch: http.fetch }),
  };
}

const input: BillPaymentInput = {
  vendorId: "56",
  bankAccountId: "35",
  totalCents: 1_250_050,
  txnDate: "2026-11-18",
  docNumber: "CHK-881",
  privateNote: "Joint check share",
  applyTo: [
    { billId: "101", amountCents: 1_000_000 },
    { billId: "102", amountCents: 250_050 },
  ],
  requestId: "abc123",
};

describe("bill payment by check", () => {
  it("maps to PayType Check with the bank account and one line per bill", () => {
    assert.deepEqual(billPaymentToQbo(input), {
      VendorRef: { value: "56" },
      PayType: "Check",
      CheckPayment: { BankAccountRef: { value: "35" } },
      TotalAmt: 12500.5,
      TxnDate: "2026-11-18",
      DocNumber: "CHK-881",
      PrivateNote: "Joint check share",
      Line: [
        { Amount: 10000, LinkedTxn: [{ TxnId: "101", TxnType: "Bill" }] },
        { Amount: 2500.5, LinkedTxn: [{ TxnId: "102", TxnType: "Bill" }] },
      ],
    });
  });

  it("posts to billpayment with the requestid and reads the answer back", async () => {
    const { http, sync } = setup([
      {
        json: {
          BillPayment: {
            Id: "900",
            SyncToken: "0",
            VendorRef: { value: "56", name: "ABC Supply" },
            PayType: "Check",
            CheckPayment: { BankAccountRef: { value: "35", name: "Checking" } },
            TotalAmt: 12500.5,
            TxnDate: "2026-11-18",
            DocNumber: "CHK-881",
            Line: [
              { Amount: 10000, LinkedTxn: [{ TxnId: "101", TxnType: "Bill" }] },
              { Amount: 2500.5, LinkedTxn: [{ TxnId: "102", TxnType: "Bill" }] },
            ],
          },
        },
      },
    ]);
    const paid = await sync.payBills(input);
    const req = http.requests[0];
    assert.equal(req?.method, "POST");
    assert.match(req?.url.pathname ?? "", /\/v3\/company\/9130\/billpayment$/);
    assert.equal(req?.url.searchParams.get("requestid"), "abc123");
    assert.equal(jsonBody(req).PayType, "Check");
    assert.deepEqual(paid, {
      id: "900",
      syncToken: "0",
      vendorId: "56",
      bankAccountId: "35",
      totalCents: 1_250_050,
      txnDate: "2026-11-18",
      docNumber: "CHK-881",
      appliedTo: [
        { billId: "101", amountCents: 1_000_000 },
        { billId: "102", amountCents: 250_050 },
      ],
    });
  });

  it("accepts the whole input as written", () => {
    validateBillPaymentInput(input);
  });

  it("refuses an unapplied remainder, a repeated bill, a long check number and bad ids", () => {
    const bad: [string, Partial<BillPaymentInput>][] = [
      ["unapplied", { totalCents: 1_300_000 }],
      ["no bills", { applyTo: [], totalCents: 1 }],
      [
        "repeated",
        {
          applyTo: [
            { billId: "101", amountCents: 625_025 },
            { billId: "101", amountCents: 625_025 },
          ],
        },
      ],
      ["long docNumber", { docNumber: "x".repeat(22) }],
      ["vendor id", { vendorId: "56' or Id > '0" }],
      ["bank id", { bankAccountId: "" }],
      ["date", { txnDate: "11/18/2026" }],
    ];
    for (const [why, patch] of bad) {
      let thrown: unknown = null;
      try {
        validateBillPaymentInput({ ...input, ...patch });
      } catch (e) {
        thrown = e;
      }
      assert.equal(thrown instanceof AccountingValidationError, true, why);
    }
  });

  it("lists open bills for one vendor oldest first, leaving paid bills out", async () => {
    const { http, sync } = setup([
      {
        json: {
          QueryResponse: {
            Bill: [
              {
                Id: "12",
                VendorRef: { value: "56" },
                TxnDate: "2026-10-20",
                TotalAmt: 500,
                Balance: 500,
              },
              {
                Id: "11",
                VendorRef: { value: "56" },
                TxnDate: "2026-09-02",
                TotalAmt: 800,
                Balance: 0,
              },
              {
                Id: "10",
                VendorRef: { value: "56" },
                DocNumber: "INV-7781",
                TxnDate: "2026-09-01",
                DueDate: "2026-10-01",
                TotalAmt: 1200,
                Balance: 200.25,
              },
            ],
          },
        },
      },
    ]);
    const bills = await sync.listOpenBills("56");
    const sql = http.requests[0]?.url.searchParams.get("query") ?? "";
    assert.match(
      sql,
      /^select \* from Bill where VendorRef = '56' startposition 1 maxresults 1000$/,
    );
    assert.deepEqual(bills, [
      {
        id: "10",
        vendorId: "56",
        docNumber: "INV-7781",
        txnDate: "2026-09-01",
        dueDate: "2026-10-01",
        totalCents: 120_000,
        balanceCents: 20_025,
      },
      { id: "12", vendorId: "56", txnDate: "2026-10-20", totalCents: 50_000, balanceCents: 50_000 },
    ]);
  });

  it("lists active vendors and bank accounts by name", async () => {
    const { http, sync } = setup([
      {
        json: {
          QueryResponse: {
            Vendor: [
              { Id: "2", DisplayName: "Rexel" },
              { Id: "1", DisplayName: "ABC Supply" },
              { Id: "3", DisplayName: "Old Lumber", Active: false },
            ],
          },
        },
      },
      {
        json: {
          QueryResponse: {
            Account: [
              { Id: "36", SyncToken: "0", Name: "Payroll", AccountType: "Bank" },
              { Id: "35", SyncToken: "0", Name: "Checking", AccountType: "Bank" },
            ],
          },
        },
      },
    ]);
    assert.deepEqual(await sync.listVendors(), [
      { id: "1", displayName: "ABC Supply" },
      { id: "2", displayName: "Rexel" },
    ]);
    const banks = await sync.listBankAccounts();
    assert.deepEqual(
      banks.map((a) => a.name),
      ["Checking", "Payroll"],
    );
    assert.match(
      http.requests[1]?.url.searchParams.get("query") ?? "",
      /^select \* from Account where AccountType = 'Bank' /,
    );
  });
});

describe("the fake's bill payments", () => {
  it("lowers bill balances once per requestid and refuses another vendor's bill", async () => {
    const books = new FakeAccountingSync();
    const abc = books.addVendor("ABC Supply");
    const rexel = books.addVendor("Rexel");
    const bank = books.addBankAccount("Checking");
    const bill = books.addBill({ vendorId: abc.id, totalCents: 900_000, txnDate: "2026-10-05" });
    const other = books.addBill({ vendorId: rexel.id, totalCents: 10_000 });
    const pay = {
      vendorId: abc.id,
      bankAccountId: bank.id,
      totalCents: 600_000,
      applyTo: [{ billId: bill.id, amountCents: 600_000 }],
      requestId: "r1",
    };
    const first = await books.payBills(pay);
    const again = await books.payBills(pay);
    assert.equal(again.id, first.id);
    assert.deepEqual(
      (await books.listOpenBills(abc.id)).map((b) => b.balanceCents),
      [300_000],
    );
    await assert.rejects(
      books.payBills({
        ...pay,
        totalCents: 10_000,
        applyTo: [{ billId: other.id, amountCents: 10_000 }],
        requestId: "r2",
      }),
      AccountingValidationError,
    );
    await assert.rejects(
      books.payBills({
        ...pay,
        requestId: "r3",
        totalCents: 300_001,
        applyTo: [{ billId: bill.id, amountCents: 300_001 }],
      }),
      /exceeds bill/,
    );
  });
});
