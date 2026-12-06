import { describe, expect, it } from "vitest";
import type { ShopSettingsDto } from "./api";
import { readRateSheet } from "./rate-card-import";
import {
  exportSettingsCsv,
  matchSettingLabel,
  planSettingsImport,
  readDaysCell,
  readFalloutCell,
  readQuantitiesCell,
  readSettingsSheet,
  readTextCell,
  readWorkOrderPrefixCell,
  readWorkOrderStartCell,
  settingsTemplateCsv,
} from "./settings-import";
import { parseCsv } from "./sheet";

const current: ShopSettingsDto = {
  displayName: "Acme Machine",
  addressLines: [],
  phone: null,
  email: null,
  laborMarkupBps: 1500,
  materialMarkupBps: 1000,
  outsideServiceMarkupBps: 1000,
  minimumLineCents: 15000,
  defaultQuantities: [1, 5, 10, 25],
  quoteValidDays: 30,
  defaultLeadTimeText: null,
  quoteTerms: null,
  emailSignature: null,
  followUpTemplate: null,
  followUpLaterTemplate: null,
  prefillRepeatParts: true,
  defaultFalloutBps: null,
  timeZone: null,
  currency: null,
  hasLogo: false,
  materialPriceMaxAgeDays: 90,
  workOrderPrefix: null,
  workOrderStart: null,
  shiftStart: null,
};

describe("matchSettingLabel", () => {
  it.each([
    ["Labor markup", "laborMarkupBps"],
    ["Shop rate mark-up %", "laborMarkupBps"],
    ["Material Markup:", "materialMarkupBps"],
    ["Markup on stock", "materialMarkupBps"],
    ["Outside services markup", "outsideServiceMarkupBps"],
    ["Mark up - vendor / OSP", "outsideServiceMarkupBps"],
    ["Minimum line charge", "minimumLineCents"],
    ["Min per line ($)", "minimumLineCents"],
    ["Quote valid (days)", "quoteValidDays"],
    ["Quotes good for", "quoteValidDays"],
    ["Validity", "quoteValidDays"],
    ["Default quantities", "defaultQuantities"],
    ["Qty breaks", "defaultQuantities"],
  ])("%s -> %s", (label, field) => {
    expect(matchSettingLabel(label)).toEqual({ field });
  });

  it("refuses labels that could mean two things, and says why", () => {
    expect(matchSettingLabel("Markup")).toHaveProperty("refuse");
    expect(matchSettingLabel("Margin")).toHaveProperty("refuse");
    expect(matchSettingLabel("Target margin %")).toHaveProperty("refuse");
    expect(matchSettingLabel("Minimum order")).toHaveProperty("refuse");
    expect(matchSettingLabel("Minimum charge")).toHaveProperty("refuse");
  });

  it("leaves rate-table cells alone", () => {
    for (const s of ["Machine", "Haas VF-2", "Material", "Quantity", "Setup minutes", "Min"])
      expect(matchSettingLabel(s)).toBeNull();
  });
});

describe("cells", () => {
  it("reads days and weeks, refuses months", () => {
    expect(readDaysCell("30")).toEqual({ ok: true, value: 30 });
    expect(readDaysCell("2 weeks")).toEqual({ ok: true, value: 14 });
    expect(readDaysCell("4", "weeks")).toEqual({ ok: true, value: 28 });
    expect(readDaysCell("10 days", "weeks")).toEqual({ ok: true, value: 10 });
    expect(readDaysCell("1 month").ok).toBe(false);
    expect(readDaysCell("1.5").ok).toBe(false);
    expect(readDaysCell("0").ok).toBe(false);
  });

  it("reads quantity lists in the separators shops use", () => {
    for (const s of ["1, 5, 10, 25", "1;5;10;25", "1 5 10 25", "1/5/10/25", "1,5,10,25"])
      expect(readQuantitiesCell(s)).toEqual({ ok: true, value: [1, 5, 10, 25] });
    expect(readQuantitiesCell("100, 1,000")).toEqual({ ok: true, value: [100, 1000] });
  });

  it("refuses a comma that could be thousands or a list", () => {
    const r = readQuantitiesCell("5,100");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("5100");
  });

  it("sorts and drops repeats with a note, and bounds the list", () => {
    expect(readQuantitiesCell("10, 1, 10")).toMatchObject({ ok: true, value: [1, 10] });
    expect(readQuantitiesCell("10, 1").ok && readQuantitiesCell("10, 1")).toHaveProperty("warning");
    expect(readQuantitiesCell("1 2 3 4 5 6 7 8 9").ok).toBe(false);
    expect(readQuantitiesCell("0, 5").ok).toBe(false);
    expect(readQuantitiesCell("5 pcs").ok).toBe(false);
  });
});

describe("readSettingsSheet", () => {
  it("reads a settings block above the shop's rate table, and the rate import still reads the table", () => {
    const grid = parseCsv(
      [
        "Acme Machine price list 2026,,",
        "Labor markup,15%,",
        "Material markup,20%,per PO",
        "Minimum line charge,$175,",
        ",,",
        "Machine,Kind,Hourly rate",
        "Haas VF-2,3-axis mill,$95",
        "Okuma lathe,lathe,$85",
      ].join("\n"),
    );
    const s = readSettingsSheet(grid);
    expect(s.errors).toEqual([]);
    expect(s.rows.map((r) => [r.row, r.field, r.value])).toEqual([
      [2, "laborMarkupBps", 1500],
      [3, "materialMarkupBps", 2000],
      [4, "minimumLineCents", 17500],
    ]);
    const rates = readRateSheet("machines", grid);
    expect(rates.headerRow).toBe(6);
    expect(rates.rows.map((r) => r.values.name)).toEqual(["Haas VF-2", "Okuma lathe"]);
  });

  it("names the row of a value it cannot read, and lists refused labels", () => {
    const s = readSettingsSheet([
      ["Labor markup", "0.15"],
      ["Markup", "10%"],
      ["Quote valid (days)", "a month"],
    ]);
    expect(s.errors.map((e) => e.row)).toEqual([1, 3]);
    expect(s.errors[0]?.message).toContain("% sign");
    expect(s.ignored).toEqual([expect.objectContaining({ row: 2, label: "Markup" })]);
  });

  it("refuses the same setting twice with different values", () => {
    const s = readSettingsSheet([
      ["Labor markup", "15%"],
      ["Shop markup", "18%"],
    ]);
    expect(s.errors).toEqual([expect.objectContaining({ row: 2 })]);
  });

  it("treats a blank value as leave-as-is, and says when nothing is a setting", () => {
    const blank = readSettingsSheet(parseCsv(settingsTemplateCsv()));
    expect(blank.rows).toEqual([]);
    expect(blank.errors).toEqual([]);
    expect(blank.fatal).toContain("No settings found");
    expect(readSettingsSheet([["Machine", "Hourly rate"]]).fatal).not.toBeNull();
  });
});

describe("planSettingsImport", () => {
  it("patches only what changes and describes each change", () => {
    const s = readSettingsSheet([
      ["Labor markup", "15%"],
      ["Material markup", "12.5%"],
      ["Default quantities", "1; 10; 100"],
      ["Quote valid (weeks)", "6"],
    ]);
    const plan = planSettingsImport(s.rows, current);
    expect(plan.errors).toEqual([]);
    expect(plan.patch).toEqual({
      materialMarkupBps: 1250,
      defaultQuantities: [1, 10, 100],
      quoteValidDays: 42,
    });
    expect(plan.rows.map((r) => r.changes)).toEqual([
      [],
      ["10% → 12.5%"],
      ["1, 5, 10, 25 → 1, 10, 100"],
      ["30 days → 42 days"],
    ]);
  });

  it("refuses a value the settings editor would refuse", () => {
    const plan = planSettingsImport(
      [{ row: 3, field: "laborMarkupBps", label: "Labor markup", value: 200_000, warnings: [] }],
      current,
    );
    expect(plan.errors).toEqual([expect.objectContaining({ row: 3 })]);
    expect(plan.patch).toEqual({});
  });
});

describe("exportSettingsCsv", () => {
  it("reads back unchanged", () => {
    const odd: ShopSettingsDto = {
      ...current,
      laborMarkupBps: 1275,
      minimumLineCents: 9999,
      defaultQuantities: [1, 1000, 5000],
      quoteValidDays: 45,
    };
    const csv = exportSettingsCsv(odd);
    expect(csv.startsWith("\uFEFFSetting,Value\r\n")).toBe(true);
    const s = readSettingsSheet(parseCsv(csv.replace(/^\uFEFF/, "")));
    expect(s.errors).toEqual([]);
    expect(s.rows).toHaveLength(14);
    const plan = planSettingsImport(s.rows, odd);
    expect(plan.patch).toEqual({});
    expect(plan.rows.every((r) => r.changes.length === 0)).toBe(true);
  });
});

describe("lead time and terms", () => {
  it.each([
    ["Default lead time", "defaultLeadTimeText"],
    ["Lead time:", "defaultLeadTimeText"],
    ["Standard leadtime", "defaultLeadTimeText"],
    ["Quote terms", "quoteTerms"],
    ["Terms", "quoteTerms"],
    ["Terms & Conditions", "quoteTerms"],
    ["T&Cs", "quoteTerms"],
  ])("reads %s as %s", (label, field) => {
    expect(matchSettingLabel(label)).toEqual({ field });
  });

  it("refuses a lead time in days and payment terms alone, and says why", () => {
    for (const l of ["Lead time (days)", "Lead time per part", "Payment terms", "Terms of payment"])
      expect(matchSettingLabel(l)).toHaveProperty("refuse");
    expect(matchSettingLabel("Terms apply to all lines")).toBeNull();
  });

  it("keeps line breaks inside a terms cell and bounds the length", () => {
    expect(readTextCell("  Net 30\r\n  FOB our dock \n\n", 4000)).toEqual({
      ok: true,
      value: "Net 30\nFOB our dock",
    });
    expect(readTextCell("'=1+1 is not a formula", 200)).toEqual({
      ok: true,
      value: "=1+1 is not a formula",
    });
    expect(readTextCell("x".repeat(201), 200).ok).toBe(false);
  });

  it("reads quoted CSV text with commas, and refuses text an unquoted comma split", () => {
    const s = readSettingsSheet(
      parseCsv(
        [
          'Default lead time,"3-4 weeks ARO, rush on request"',
          "Quote terms,Net 30, FOB our dock",
        ].join("\n"),
      ),
    );
    expect(s.rows.map((r) => [r.field, r.value])).toEqual([
      ["defaultLeadTimeText", "3-4 weeks ARO, rush on request"],
    ]);
    expect(s.errors).toEqual([expect.objectContaining({ row: 2 })]);
    expect(s.errors[0]?.message).toContain("one cell");
  });

  it("(none) clears a text setting and is refused, with what to write, on a number", () => {
    const s = readSettingsSheet([
      ["Default lead time", "(none)"],
      ["Quote terms", "(Clear)"],
      ["Labor markup", "(none)"],
      ["Default quantities", "(none)"],
    ]);
    expect(s.rows.map((r) => [r.field, r.value])).toEqual([
      ["defaultLeadTimeText", null],
      ["quoteTerms", null],
    ]);
    expect(s.errors.map((e) => e.row)).toEqual([3, 4]);
    expect(s.errors[0]?.message).toContain('"0%"');
    const plan = planSettingsImport(s.rows, {
      ...current,
      defaultLeadTimeText: "2 weeks",
      quoteTerms: null,
    });
    expect(plan.errors).toEqual([]);
    expect(plan.patch).toEqual({ defaultLeadTimeText: null });
    expect(plan.rows.map((r) => r.changes)).toEqual([['"2 weeks" → (none)'], []]);
  });

  it("describes a text change on one line, cut short", () => {
    const s = readSettingsSheet([["Quote terms", `Net 30.\n${"All parts inspected. ".repeat(5)}`]]);
    const plan = planSettingsImport(s.rows, current);
    expect(plan.patch.quoteTerms?.startsWith("Net 30.\nAll parts")).toBe(true);
    const change = plan.rows[0]?.changes[0] ?? "";
    expect(change.startsWith('(none) → "Net 30. All parts inspected.')).toBe(true);
    expect(change.endsWith('…"')).toBe(true);
  });

  it("exports lead time and terms, multi-line and empty, and reads them back unchanged", () => {
    for (const odd of [
      {
        ...current,
        defaultLeadTimeText: "3-4 weeks ARO",
        quoteTerms: 'Net 30\nFOB our dock, "as is"',
      },
      { ...current, defaultLeadTimeText: "-2 days from PO", quoteTerms: null },
      { ...current, defaultLeadTimeText: null, quoteTerms: "=Net 30" },
    ]) {
      const csv = exportSettingsCsv(odd);
      const s = readSettingsSheet(parseCsv(csv.replace(/^\uFEFF/, "")));
      expect(s.errors).toEqual([]);
      expect(s.rows).toHaveLength(14);
      expect(planSettingsImport(s.rows, odd).patch).toEqual({});
    }
    expect(exportSettingsCsv(current)).toContain("Quote terms,(none)");
  });
});

describe("settings in the shop's currency", () => {
  it("reads a minimum line charge marked in the shop's currency", () => {
    const s = readSettingsSheet([["Minimum line charge (€)", "150,00 €"]], "EUR");
    expect(s.errors).toEqual([]);
    expect(s.rows[0]).toMatchObject({ field: "minimumLineCents", value: 15_000 });
  });
  it("refuses one marked in another currency, by its label or its value", () => {
    const byValue = readSettingsSheet([["Minimum line charge", "$150"]], "EUR");
    expect(byValue.rows).toEqual([]);
    expect(byValue.errors[0]?.message).toMatch(/but the rate card is in EUR/);
    const byLabel = readSettingsSheet([["Minimum line charge (USD)", "150"]], "GBP");
    expect(byLabel.rows).toEqual([]);
    expect(byLabel.errors[0]?.message).toMatch(/USD but the rate card is in GBP/);
  });
});

describe("default fallout", () => {
  it.each([
    ["Default fallout", "defaultFalloutBps"],
    ["Fallout %", "defaultFalloutBps"],
    ["Reject rate", "defaultFalloutBps"],
    ["Expected yield loss", "defaultFalloutBps"],
  ])("maps %s", (label, field) => {
    expect(matchSettingLabel(label)).toEqual({ field });
  });

  it.each([
    ["Yield", /97% yield is 3% fallout/],
    ["Scrap %", /kerf and drop/],
    ["Scrap", /kerf and drop/],
  ])("refuses %s with what to write", (label, reason) => {
    const m = matchSettingLabel(label);
    expect(m && "refuse" in m && m.refuse).toMatch(reason);
  });

  it("reads a percentage, 0 and (none) as no default, and refuses over 50%", () => {
    expect(readFalloutCell("3%")).toEqual({ ok: true, value: 300 });
    expect(readFalloutCell("2.5")).toEqual({ ok: true, value: 250 });
    expect(readFalloutCell("0")).toEqual({ ok: true, value: null });
    expect(readFalloutCell("60%")).toMatchObject({
      ok: false,
      error: expect.stringMatching(/over 50%/),
    });
    expect(readFalloutCell("0.03")).toMatchObject({ ok: false });
    const s = readSettingsSheet([
      ["Default fallout", "(none)"],
      ["Labor markup", "15%"],
    ]);
    expect(s.errors).toEqual([]);
    expect(s.rows.find((r) => r.field === "defaultFalloutBps")?.value).toBeNull();
  });

  it("plans the change and exports it so it reads back unchanged", () => {
    const s = readSettingsSheet([["Default fallout", "3%"]]);
    const plan = planSettingsImport(s.rows, current);
    expect(plan.patch).toEqual({ defaultFalloutBps: 300 });
    expect(plan.rows[0]?.changes).toEqual(["(none) → 3%"]);
    const withFallout = { ...current, defaultFalloutBps: 250 };
    const csv = exportSettingsCsv(withFallout);
    expect(csv).toContain("Default fallout,2.5%");
    const back = readSettingsSheet(parseCsv(csv.replace(/^\uFEFF/, "")));
    expect(planSettingsImport(back.rows, withFallout).patch).toEqual({});
  });
});

describe("work order series", () => {
  it.each([
    ["Work order prefix", "workOrderPrefix"],
    ["WO prefix:", "workOrderPrefix"],
    ["Job number prefix", "workOrderPrefix"],
    ["Count work orders from", "workOrderStart"],
    ["Next work order #", "workOrderStart"],
    ["Starting job number", "workOrderStart"],
    ["First WO", "workOrderStart"],
  ])("%s -> %s", (label, field) => {
    expect(matchSettingLabel(label)).toEqual({ field });
  });

  it("refuses a label that does not say prefix or start, and says why", () => {
    const m = matchSettingLabel("Work order number");
    expect(m && "refuse" in m && m.refuse).toContain('"Count work orders from"');
  });

  it("reads a prefix and a start, zeros kept, and refuses what the editor would", () => {
    expect(readWorkOrderPrefixCell(" WO- ")).toEqual({ ok: true, value: "WO-" });
    expect(readWorkOrderPrefixCell("-WO").ok).toBe(false);
    expect(readWorkOrderPrefixCell("A".repeat(17)).ok).toBe(false);
    expect(readWorkOrderStartCell("0001")).toEqual({ ok: true, value: "0001" });
    expect(readWorkOrderStartCell("'0001")).toEqual({ ok: true, value: "0001" });
    expect(readWorkOrderStartCell("5,000")).toEqual({ ok: true, value: "5000" });
    expect(readWorkOrderStartCell("5000.0")).toEqual({ ok: true, value: "5000" });
    expect(readWorkOrderStartCell("WO-5000").ok).toBe(false);
    expect(readWorkOrderStartCell("1".repeat(16)).ok).toBe(false);
  });

  it("plans the series, and (none) clears it", () => {
    const s = readSettingsSheet([
      ["Work order prefix", "26-"],
      ["Count work orders from", "0001"],
    ]);
    expect(s.errors).toEqual([]);
    const plan = planSettingsImport(s.rows, current);
    expect(plan.patch).toEqual({ workOrderPrefix: "26-", workOrderStart: "0001" });
    const set = { ...current, workOrderPrefix: "26-", workOrderStart: "0001" };
    const cleared = readSettingsSheet([
      ["Work order prefix", "(none)"],
      ["Count work orders from", "(none)"],
    ]);
    expect(planSettingsImport(cleared.rows, set).patch).toEqual({
      workOrderPrefix: null,
      workOrderStart: null,
    });
  });

  it("keeps the width when a spreadsheet app dropped the leading zeros, and says so", () => {
    const set = { ...current, workOrderPrefix: "WO-", workOrderStart: "0001" };
    const s = readSettingsSheet([["Count work orders from", "1"]]);
    const plan = planSettingsImport(s.rows, set);
    expect(plan.patch).toEqual({});
    expect(plan.rows[0]?.warnings[0]).toContain("read 1 as 0001");
    // A different count is a real change.
    const moved = planSettingsImport(
      readSettingsSheet([["Count work orders from", "500"]]).rows,
      set,
    );
    expect(moved.patch).toEqual({ workOrderStart: "500" });
  });

  it("exports the series so it reads back unchanged", () => {
    const set = { ...current, workOrderPrefix: "WO-", workOrderStart: "0001" };
    const csv = exportSettingsCsv(set);
    expect(csv).toContain("Work order prefix,WO-\r\nCount work orders from,0001");
    const back = readSettingsSheet(parseCsv(csv.replace(/^\uFEFF/, "")));
    expect(back.errors).toEqual([]);
    expect(planSettingsImport(back.rows, set).patch).toEqual({});
    expect(exportSettingsCsv(current)).toContain(
      "Work order prefix,(none)\r\nCount work orders from,(none)",
    );
  });
});

describe("email signature and follow-up template", () => {
  it.each([
    ["Email signature", "emailSignature"],
    ["Quote email signature:", "emailSignature"],
    ["Signature", "emailSignature"],
    ["Follow-up email template", "followUpTemplate"],
    ["Follow up message", "followUpTemplate"],
    ["Followup template", "followUpTemplate"],
    ["First follow-up email", "followUpTemplate"],
    ["Later follow-up email template", "followUpLaterTemplate"],
    ["Second follow-up message", "followUpLaterTemplate"],
    ["2nd follow up email", "followUpLaterTemplate"],
    ["Follow-up again template", "followUpLaterTemplate"],
  ])("%s -> %s", (label, field) => {
    expect(matchSettingLabel(label)).toEqual({ field });
  });

  it("refuses the reminder days, which are set on the quote log", () => {
    const m = matchSettingLabel("Follow-up days");
    expect(m && "refuse" in m && m.refuse).toContain('"Follow-up email template"');
  });

  it("plans both, cleans the template as the editor does, and (none) clears them", () => {
    const s = readSettingsSheet([
      ["Email signature", "Dana Reyes\nAcme Machine | 555-0100"],
      ["Follow-up email template", "Hi {contact},\n\n  Any word on {quote}?   \n\n"],
    ]);
    expect(s.errors).toEqual([]);
    const plan = planSettingsImport(s.rows, current);
    expect(plan.errors).toEqual([]);
    expect(plan.patch).toEqual({
      emailSignature: "Dana Reyes\nAcme Machine | 555-0100",
      followUpTemplate: "Hi {contact},\n\n  Any word on {quote}?",
    });
    const set = {
      ...current,
      emailSignature: "Dana",
      followUpTemplate: "Hi {contact}",
    };
    const cleared = readSettingsSheet([
      ["Email signature", "(none)"],
      ["Follow-up email template", "(none)"],
    ]);
    expect(planSettingsImport(cleared.rows, set).patch).toEqual({
      emailSignature: null,
      followUpTemplate: null,
    });
  });

  it("refuses a template with a placeholder the form cannot fill, naming it", () => {
    const s = readSettingsSheet([["Follow-up email template", "Hi {name}, about {quote}"]]);
    expect(s.errors).toEqual([]);
    const plan = planSettingsImport(s.rows, current);
    expect(plan.patch).toEqual({});
    expect(plan.errors[0]?.message).toContain("{name}");
  });

  it("refuses a signature over 1,000 characters", () => {
    const s = readSettingsSheet([["Email signature", "x".repeat(1001)]]);
    expect(s.errors[0]?.message).toContain("up to 1000");
  });

  it("exports both so they read back unchanged, a '-- ' signature and commas included", () => {
    const set = {
      ...current,
      emailSignature: "-- \nDana Reyes, estimator\nAcme Machine",
      followUpTemplate: "Hi {contact},\n\n  Checking on {quote}, sent {sent}.\n\n{sender}\n{shop}",
    };
    const csv = exportSettingsCsv(set);
    expect(csv).toContain('Email signature,"\'-- \nDana Reyes, estimator\nAcme Machine"');
    const back = readSettingsSheet(parseCsv(csv.replace(/^\uFEFF/, "")));
    expect(back.errors).toEqual([]);
    const plan = planSettingsImport(back.rows, set);
    expect(plan.errors).toEqual([]);
    expect(plan.patch).toEqual({});
    expect(exportSettingsCsv(current)).toContain(
      "Email signature,(none)\r\nFollow-up email template,(none)\r\nLater follow-up email template,(none)",
    );
  });

  it("reads, cleans, refuses and clears the later template on its own", () => {
    const s = readSettingsSheet([
      ["Follow-up email template", "Hi {contact}, any word on {quote}?"],
      ["Later follow-up email template", "Hi {contact},\n\n  Checking in again on {quote}.  \n\n"],
    ]);
    expect(s.errors).toEqual([]);
    const plan = planSettingsImport(s.rows, current);
    expect(plan.errors).toEqual([]);
    expect(plan.patch).toEqual({
      followUpTemplate: "Hi {contact}, any word on {quote}?",
      followUpLaterTemplate: "Hi {contact},\n\n  Checking in again on {quote}.",
    });
    const typo = planSettingsImport(
      readSettingsSheet([["Later follow-up email template", "Hi {contct}"]]).rows,
      current,
    );
    expect(typo.patch).toEqual({});
    expect(typo.errors[0]?.message).toContain("Later follow-up email template");
    expect(typo.errors[0]?.message).toContain("{contct}");
    const set = { ...current, followUpLaterTemplate: "Hi again {contact}" };
    const cleared = readSettingsSheet([["Later follow-up email template", "(none)"]]);
    expect(planSettingsImport(cleared.rows, set).patch).toEqual({ followUpLaterTemplate: null });
  });

  it("exports the later template so it reads back unchanged", () => {
    const set = {
      ...current,
      followUpTemplate: "Hi {contact}, any word on {quote}?",
      followUpLaterTemplate:
        "Hi {contact},\n\n  Checking in again on {quote}, sent {sent}.\n\n{sender}",
    };
    const csv = exportSettingsCsv(set);
    expect(csv).toContain("Later follow-up email template,");
    const back = readSettingsSheet(parseCsv(csv.replace(/^\uFEFF/, "")));
    expect(back.errors).toEqual([]);
    expect(back.rows.map((r) => r.field)).toContain("followUpLaterTemplate");
    const plan = planSettingsImport(back.rows, set);
    expect(plan.errors).toEqual([]);
    expect(plan.patch).toEqual({});
  });
});
