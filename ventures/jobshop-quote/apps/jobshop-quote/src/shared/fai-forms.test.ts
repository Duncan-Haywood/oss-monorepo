import { describe, expect, it } from "vitest";
import { draftCharacteristics } from "./fai-characteristics";
import {
  draftForms,
  type Form2Row,
  form2Key,
  formsCsv,
  keepForm2Entries,
  normSpec,
  placeOutsideServices,
  readCode,
  readDrawingNumber,
  readForm2,
  withRateCardCodes,
} from "./fai-forms";
import { form2SaveSchema } from "./fai-forms-schema";

const DRAWING = `DWG NO: BRK-1001 REV B
MATERIAL: 6061-T6 ALUMINUM PLATE PER AMS 4027
FINISH: ANODIZE PER MIL-A-8625 TYPE II CLASS 2, BLACK
UNLESS OTHERWISE SPECIFIED: .XXX ±.005
INTERPRET PER ASME Y14.5-2009
NOTES:
1. BREAK SHARP EDGES .010 MAX
2. FLUORESCENT PENETRANT INSPECT PER ASTM E1417 TYPE I METHOD A SENSITIVITY 2
3. PRESSURE TEST TO 300 PSI, NO LEAKS
4. TYP 4X R.03
3.250 ±.005`;

describe("normSpec", () => {
  it("writes each family one way", () => {
    expect(normSpec("ams2700")).toBe("AMS 2700");
    expect(normSpec("SAE AMS-2759/1")).toBe("AMS 2759/1");
    expect(normSpec("AMS-QQ-P-416")).toBe("AMS-QQ-P-416");
    expect(normSpec("astm-b209")).toBe("ASTM B209");
    expect(normSpec("mil-prf-8625")).toBe("MIL-PRF-8625");
    // A one-letter family after AMS gets the hyphen too, so its process family still matches.
    expect(normSpec("ams h-6875")).toBe("AMS-H-6875");
  });
});

describe("readCode", () => {
  it("reads type, class and method after the spec", () => {
    expect(readCode("PER MIL-A-8625 TYPE II CLASS 2, BLACK")).toBe("Type II, Class 2");
    expect(readCode("AMS 2700 METHOD 1 TY 6")).toBe("Method 1, Type 6");
  });
  it("does not read TYP as a type", () => {
    expect(readCode("TYP 4X R.03")).toBeNull();
  });
});

describe("readDrawingNumber", () => {
  it("reads the number and revision from the title block", () => {
    expect(readDrawingNumber(DRAWING)).toEqual({ number: "BRK-1001", revision: "B" });
    expect(readDrawingNumber("DRAWING NUMBER 12-3456\nREV: C")).toEqual({
      number: "12-3456",
      revision: "C",
    });
  });
  it("does not take a word with no digit as the number", () => {
    expect(readDrawingNumber("DWG NO: SEE TITLE").number).toBeNull();
  });
});

describe("readForm2", () => {
  const { rows, standards } = readForm2(DRAWING);

  it("lists the material with its specification, not plate stock as plating", () => {
    expect(rows[0]).toMatchObject({
      kind: "material",
      name: "6061-T6 Aluminum Plate",
      spec: "AMS 4027",
      line: 2,
      check: null,
    });
    expect(rows.some((r) => r.name === "Plate")).toBe(false);
  });

  it("lists each special process with its spec and code, in drawing order", () => {
    const procs = rows.filter((r) => r.kind === "special process");
    expect(procs.map((r) => [r.name, r.spec, r.code])).toEqual([
      ["Anodize", "MIL-A-8625", "Type II, Class 2"],
      ["Penetrant inspection", "ASTM E1417", "Type I, Method A, Sensitivity 2"],
    ]);
  });

  it("lists a functional test from a note, flagging the missing procedure", () => {
    const tests = rows.filter((r) => r.kind === "functional test");
    expect(tests).toHaveLength(1);
    expect(tests[0]).toMatchObject({ name: "Pressure test", spec: null, line: 9 });
    expect(tests[0]?.check).toContain("procedure number");
  });

  it("keeps drawing standards out of Form 2", () => {
    expect(standards).toEqual(["ASME Y14.5-2009"]);
    expect(rows.some((r) => r.spec?.startsWith("ASME"))).toBe(false);
  });

  it("flags a material with no specification instead of guessing one", () => {
    const r = readForm2("MATL: 17-4 PH STAINLESS H1150").rows;
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kind: "material", spec: null });
    expect(r[0]?.check).toContain("no specification");
  });

  it("names a process from its specification's family when the line has no process word", () => {
    const r = readForm2("5. PER AMS 2700 METHOD 1\n6. HT PER AMS 2759/3").rows;
    expect(r.map((x) => [x.name, x.spec])).toEqual([
      ["Passivate", "AMS 2700"],
      ["Heat treat", "AMS 2759/3"],
    ]);
  });

  it("names each family on the list, the single-letter AMS and MIL forms included", () => {
    const r = readForm2(
      "4. PER AMS 2403\n5. PER MIL-S-13165\n6. PER AMS H-6875\n7. PER AMS-H-6875",
    ).rows;
    expect(r.map((x) => [x.name, x.spec])).toEqual([
      ["Nickel plate", "AMS 2403"],
      ["Shot peen", "MIL-S-13165"],
      ["Heat treat", "AMS-H-6875"],
    ]);
  });

  it("keeps the line's more specific process word over its spec's general family", () => {
    // MIL-A-8625 covers every anodize type; "HARD ANODIZE" on the line says which (red team
    // 2026-11-30: the row read "Anodize", so a quote's "Hard anodize" vendor step became a second,
    // spec-less row flagged as not on the drawing).
    const r = readForm2("FINISH: HARD ANODIZE PER MIL-A-8625 TYPE III CLASS 1").rows;
    expect(r.map((x) => [x.name, x.spec, x.code])).toEqual([
      ["Hard anodize", "MIL-A-8625", "Type III, Class 1"],
    ]);
    const d = draftForms({
      text: "FINISH: HARD ANODIZE PER MIL-A-8625 TYPE III",
      fileName: "x.pdf",
      outsideServices: ["Hard anodize - Acme"],
    });
    expect(d.form2.map((x) => [x.name, x.spec, x.outsideService])).toEqual([
      ["Hard anodize", "MIL-A-8625", "Hard anodize - Acme"],
    ]);
    // A different process word on the line does not override the spec's family.
    expect(readForm2("NOTE 4: HEAT TREAT, THEN PASSIVATE PER AMS 2700").rows[0]?.name).toBe(
      "Passivate",
    );
  });

  it("drops the general Plate when a specific plating names the same line", () => {
    expect(readForm2("FINISH: ZINC PLATE").rows.map((x) => x.name)).toEqual(["Zinc plate"]);
    expect(readForm2("FINISH: PLATE").rows.map((x) => x.name)).toEqual(["Plate"]);
  });

  it("does not list a process word outside a call-up line", () => {
    expect(readForm2("TITLE: PLATE, MOUNTING").rows).toEqual([]);
  });
});

describe("draftForms", () => {
  const part = {
    partNumber: "BRK-1001",
    revision: "B",
    description: "Bracket, mounting",
    materialText: "6061-T6",
    finishText: "Black anodize, then passivate",
  };

  it("fills Form 1 from the part, the shop, the PO and the drawing; leaves the rest blank", () => {
    const d = draftForms({
      text: DRAWING,
      fileName: "BRK-1001.pdf",
      part,
      organizationName: "Acme Machine",
      poNumber: "PO-5521",
      quoteLabel: "Q-1042",
    });
    const f = Object.fromEntries(d.form1.map((x) => [x.label, x]));
    expect(f["Part Number"]?.value).toBe("BRK-1001");
    expect(f["Part Name"]?.value).toBe("Bracket, mounting");
    expect(f["Drawing Number"]).toMatchObject({ value: "BRK-1001", from: "drawing text" });
    expect(f["Organization Name"]?.value).toBe("Acme Machine");
    expect(f["PO Number"]).toMatchObject({ value: "PO-5521", from: "won quote Q-1042" });
    expect(f["Serial Number"]?.value).toBe("");
    expect(f["Supplier Code"]?.value).toBe("");
  });

  it("adds an RFQ finish the drawing did not call up, and numbers the rows", () => {
    const d = draftForms({ text: DRAWING, fileName: "BRK-1001.pdf", part });
    expect(d.form2.map((r) => r.no)).toEqual(d.form2.map((_, i) => i + 1));
    const pass = d.form2.find((r) => r.name === "Passivate");
    expect(pass).toMatchObject({ line: null, spec: null });
    expect(pass?.source).toContain("RFQ part finish");
    // Anodize is already on the drawing: not listed twice.
    expect(d.form2.filter((r) => r.name === "Anodize")).toHaveLength(1);
    // The drawing has a material row, so the RFQ's material is not added.
    expect(d.form2.filter((r) => r.kind === "material")).toHaveLength(1);
  });

  it("uses the RFQ's material when the drawing has none", () => {
    const d = draftForms({ text: "3.250 ±.005", fileName: "x.pdf", part });
    expect(d.form2[0]).toMatchObject({ kind: "material", spec: null, line: null });
    const f = Object.fromEntries(d.form1.map((x) => [x.label, x]));
    expect(f["PO Number"]?.value).toBe("");
    expect(f["Drawing Number"]).toMatchObject({ value: "BRK-1001", from: "RFQ part number" });
  });

  it("writes one CSV with Form 1's fields and Form 2's two tables, formulas defused", () => {
    const d = draftForms({
      text: `${DRAWING}\n=HYPERLINK("x")`,
      fileName: "BRK-1001.pdf",
      part: { ...part, description: "=cmd" },
    });
    const csv = formsCsv(d, "BRK-1001.pdf");
    const rows = csv.trimEnd().split("\r\n");
    expect(rows[0]).toBe("AS9102 Forms 1 and 2 draft");
    const chars = draftCharacteristics(DRAWING).characteristics;
    const mats = chars.filter((c) => c.kind === "material").length;
    expect(mats).toBeGreaterThan(0);
    expect(mats).toBeLessThan(chars.length);
    expect(formsCsv(d, "x.pdf", chars)).toContain(
      `Form 3,${chars.length} characteristics listed (${mats} material or process lines among them)`,
    );
    expect(rows).toContain("Part Name,'=cmd,RFQ part description");
    expect(rows).toContain("Drawing standards (not Form 2 rows),ASME Y14.5-2009");
    const head = rows.indexOf(
      "No.,Material or Process Name,Specification Number,Code,Special Process Supplier Code,Customer Approval Verification,Certificate of Conformance Number,Type,From,Drawing Text Line,Check,Outside Service on the Quote",
    );
    expect(head).toBeGreaterThan(0);
    expect(rows[head + 1]).toBe(
      "1,6061-T6 Aluminum Plate,AMS 4027,,,,,Material,MATERIAL: 6061-T6 ALUMINUM PLATE PER AMS 4027,2,,",
    );
    expect(rows.some((r) => r.startsWith("Form 2: functional testing"))).toBe(true);
  });
});

describe("outside services from the quote", () => {
  it("marks the drawing's row the vendor step performs, the general name covering the specific", () => {
    const d = draftForms({
      text: DRAWING,
      fileName: "BRK-1001.pdf",
      outsideServices: [
        "Anodize - Acme Plating",
        "Penetrant (Level 2 lab)",
        "anodize - acme plating",
      ],
    });
    const anodize = d.form2.find((r) => r.name === "Anodize");
    expect(anodize?.outsideService).toBe("Anodize - Acme Plating");
    expect(d.form2.find((r) => r.name === "Penetrant inspection")?.outsideService).toBe(
      "Penetrant (Level 2 lab)",
    );
    expect(d.form2.find((r) => r.kind === "material")?.outsideService).toBeUndefined();
    expect(d.form2).toHaveLength(readForm2(DRAWING).rows.length);
    expect(d.outsideUnplaced).toEqual([]);

    const row = (name: string): Omit<Form2Row, "no"> => ({
      kind: "special process" as const,
      name,
      spec: null,
      code: null,
      source: name,
      line: 1,
      check: null,
    });
    const rows = [row("Zinc plate"), row("Hard anodize")];
    placeOutsideServices(rows, ["Plating (outside)", "Anodize"]);
    expect(rows.find((r) => r.name === "Zinc plate")?.outsideService).toBe("Plating (outside)");
    expect(rows.find((r) => r.name === "Hard anodize")?.outsideService).toBe("Anodize");
  });

  it("adds a row with a check for a step the drawing did not call up, never a guessed spec", () => {
    const d = draftForms({
      text: DRAWING,
      fileName: "BRK-1001.pdf",
      outsideServices: ["Heat treat to H900", "Leak test (outside lab)", "Laser mark", "Plating"],
    });
    const ht = d.form2.find((r) => r.name === "Heat treat");
    expect(ht).toMatchObject({
      kind: "special process",
      spec: null,
      line: null,
      source: "Outside service on the quote: Heat treat to H900",
      outsideService: "Heat treat to H900",
    });
    expect(ht?.check).toMatch(/not read from the drawing/);
    expect(d.form2.find((r) => r.name === "Leak test")?.kind).toBe("functional test");
    // Processes stay before tests, numbered in order.
    expect(d.form2.map((r) => r.no)).toEqual(d.form2.map((_, i) => i + 1));
    const kinds = d.form2.map((r) => r.kind);
    expect(kinds.lastIndexOf("special process")).toBeLessThan(kinds.indexOf("functional test"));
    // A name that is no known process, and a bare "Plating" with no plated row, are listed, not placed.
    expect(d.outsideUnplaced).toEqual(["Laser mark", "Plating"]);
    const csv = formsCsv(d, "BRK-1001.pdf");
    expect(csv).toContain(
      "Outside services on the quote not placed on Form 2 (add any that is a special process),Laser mark; Plating",
    );
  });
});

describe("Form 2 entries", () => {
  const d = draftForms({ text: DRAWING, fileName: "BRK-1001.pdf" });
  const anodize = d.form2.find((r) => r.name === "Anodize");
  const test = d.form2.find((r) => r.kind === "functional test");

  it("keys a row by kind, name and spec, so an entry survives renumbering", () => {
    expect(anodize && form2Key(anodize)).toBe("special process|anodize|mil-a-8625");
    const more = draftForms({
      text: DRAWING,
      fileName: "BRK-1001.pdf",
      outsideServices: ["Shot peen"],
    });
    const again = more.form2.find((r) => r.name === "Anodize");
    expect(again && form2Key(again)).toBe(anodize && form2Key(anodize));
  });

  it("keeps only rows the draft has, trimmed, empty fields dropped", () => {
    if (!anodize || !test) throw new Error("fixture");
    const kept = keepForm2Entries(d.form2, {
      [form2Key(anodize)]: { supplierCode: " ACME-114 ", approval: "Yes", certNumber: "" },
      [form2Key(test)]: { procedure: "ATP-7", report: "  " },
      "special process|nitride|": { certNumber: "C-1" },
      [`material|6061-t6 aluminum plate|ams 4027`]: { certNumber: "  " },
    });
    expect(kept).toEqual({
      [form2Key(anodize)]: { supplierCode: "ACME-114", approval: "Yes" },
      [form2Key(test)]: { procedure: "ATP-7" },
    });
  });

  it("puts the entries in the CSV's Form 2 columns", () => {
    if (!anodize || !test) throw new Error("fixture");
    const csv = formsCsv(d, "BRK-1001.pdf", undefined, {
      [form2Key(anodize)]: { supplierCode: "ACME-114", approval: "Yes", certNumber: "=C-9931" },
      [form2Key(test)]: { procedure: "ATP-7", report: "AR-12" },
    });
    expect(csv).toContain(
      `${anodize.no},Anodize,MIL-A-8625,"Type II, Class 2",ACME-114,Yes,'=C-9931,`,
    );
    expect(csv).toContain(`${test.no},Pressure test,ATP-7,AR-12,`);
  });

  it("refuses unknown fields and over-long values", () => {
    expect(form2SaveSchema.safeParse({ entries: { k: { supplierCode: "A" } } }).success).toBe(true);
    expect(form2SaveSchema.safeParse({ entries: { k: { serial: "1" } } }).success).toBe(false);
    expect(
      form2SaveSchema.safeParse({ entries: { k: { certNumber: "x".repeat(121) } } }).success,
    ).toBe(false);
  });
});

describe("vendors and supplier codes from the rate card", () => {
  const d = draftForms({
    text: DRAWING,
    fileName: "BRK-1001.pdf",
    outsideServices: [
      { name: "Anodize", vendor: "Acme Plating", supplierCode: "SP-114" },
      { name: "Penetrant inspection", vendor: "NDT Labs", supplierCode: null },
      { name: "Heat treat", vendor: null, supplierCode: "HT-9" },
      { name: "Laser mark", vendor: "Mark Co", supplierCode: "LM-1" },
      "Pressure test",
    ],
  });
  const row = (name: string) => d.form2.find((r) => r.name === name);

  it("names the vendor with the step and carries the code to the special process row", () => {
    expect(row("Anodize")).toMatchObject({
      outsideService: "Anodize - Acme Plating",
      supplierCode: "SP-114",
    });
    // A step the drawing did not call up still gets its code on the added row.
    expect(row("Heat treat")).toMatchObject({ outsideService: "Heat treat", supplierCode: "HT-9" });
    // No code on the card: none on the row. A test has no supplier code column.
    expect(row("Penetrant inspection")?.supplierCode).toBeUndefined();
    expect(row("Pressure test")?.supplierCode).toBeUndefined();
    expect(d.outsideUnplaced).toEqual(["Laser mark - Mark Co"]);
  });

  it("fills the entry where none was typed, and a typed code wins", () => {
    const anod = row("Anodize") as Form2Row;
    const ht = row("Heat treat") as Form2Row;
    const filled = withRateCardCodes(d.form2, {
      [form2Key(anod)]: { certNumber: "C-77" },
      [form2Key(ht)]: { supplierCode: "CUST-HT-2" },
    });
    expect(filled[form2Key(anod)]).toEqual({ certNumber: "C-77", supplierCode: "SP-114" });
    expect(filled[form2Key(ht)]).toEqual({ supplierCode: "CUST-HT-2" });
    const csv = formsCsv(d, "BRK-1001.pdf", undefined, filled);
    const line = csv.split("\r\n").find((l) => l.includes(",Anodize,"));
    expect(line).toContain("SP-114,,C-77,Special process");
    expect(line).toContain("Anodize - Acme Plating");
  });

  it("joins two vendors' codes on one row, once each", () => {
    const rows = readForm2("FINISH: ANODIZE PER MIL-A-8625 TYPE II").rows;
    placeOutsideServices(rows, [
      { name: "Anodize", vendor: "Acme", supplierCode: "A1" },
      { name: "Anodize", vendor: "Beta", supplierCode: "B2" },
      { name: "Anodize", vendor: "Gamma", supplierCode: "A1" },
    ]);
    expect(rows[0]?.supplierCode).toBe("A1; B2");
    expect(rows[0]?.outsideService).toBe("Anodize - Acme; Anodize - Beta; Anodize - Gamma");
  });
});
