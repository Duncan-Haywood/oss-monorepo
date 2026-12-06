import { describe, expect, it } from "vitest";
import { MAX_LINE_OPERATIONS as TRAVELER_MAX_OPERATIONS } from "./api";
import { type CostInputs, costInputsSchema, emptyCostInputs } from "./costing";
import { applyRouting } from "./routing-apply";
import {
  lineMatchesRouting,
  MAX_LINE_FINISHING,
  MAX_LINE_OPERATIONS,
  moveItem,
  type RoutingDto,
  recordedRoutings,
  recordRouting,
  routingCreateSchema,
  routingDraftFrom,
  routingFromInputs,
  routingNameKey,
  routingPatchFrom,
  routingPatchSchema,
  sameRoutingRecord,
  sortRoutings,
  withoutRouting,
} from "./routings";

const op = (machineId: string, label = "", setupMinutes = 30, cycleMinutesPerPart = 4) => ({
  machineId,
  label,
  setupMinutes,
  cycleMinutesPerPart,
});

const line = (): CostInputs => ({
  ...emptyCostInputs([10, 50]),
  material: { materialId: "mat_6061", blank: null, partsPerStock: 4 },
  operations: [op("m_saw", "Op 05 saw", 10, 1)],
  finishing: [{ opId: "f_deburr" }],
  extras: [{ label: "Cert of conformance", perPartCents: 0, lotCents: 2500 }],
});

const routing = {
  operations: [op("m_vmc", "Op 10 mill", 60, 12), op("m_lathe", "Op 20 turn", 45, 6)],
  finishing: [{ opId: "f_anodize" }, { opId: "f_deburr" }],
};

describe("applyRouting", () => {
  it("replace swaps operations and finishing and keeps quantities, material and extras", () => {
    const before = line();
    const r = applyRouting(before, routing, "replace");
    if (!r.ok) throw new Error(r.message);
    expect(r.inputs.operations).toEqual(routing.operations);
    expect(r.inputs.finishing).toEqual([{ opId: "f_anodize" }, { opId: "f_deburr" }]);
    expect(r.inputs.quantities).toEqual([10, 50]);
    expect(r.inputs.material).toEqual(before.material);
    expect(r.inputs.extras).toEqual(before.extras);
    expect(before).toEqual(line()); // the input is not mutated
  });

  it("append adds operations after the line's and finishing it lacks, once", () => {
    const r = applyRouting(line(), routing, "append");
    if (!r.ok) throw new Error(r.message);
    expect(r.inputs.operations.map((o) => o.label)).toEqual([
      "Op 05 saw",
      "Op 10 mill",
      "Op 20 turn",
    ]);
    expect(r.inputs.finishing).toEqual([{ opId: "f_deburr" }, { opId: "f_anodize" }]);
  });

  it("copies only the operation fields, never stray keys from a stored routing", () => {
    const stored = {
      operations: [{ ...op("m_vmc"), machine: "Haas VF-2", retired: true }],
      finishing: [{ opId: "f_anodize", name: "Anodize", retired: false }],
    };
    const r = applyRouting(line(), stored, "replace");
    if (!r.ok) throw new Error(r.message);
    expect(r.inputs.operations[0]).toEqual(op("m_vmc"));
    expect(r.inputs.finishing[0]).toEqual({ opId: "f_anodize" });
  });

  it("refuses to pass the engine's operation limit instead of truncating", () => {
    const full = { ...line(), operations: Array.from({ length: 29 }, () => op("m_vmc")) };
    const r = applyRouting(full, routing, "append");
    expect(r).toEqual({
      ok: false,
      message: `A line can have at most ${MAX_LINE_OPERATIONS} operations; this would make 31`,
    });
    expect(applyRouting(full, routing, "replace").ok).toBe(true);
  });

  it("refuses to pass the engine's finishing limit instead of truncating", () => {
    const finishing = Array.from({ length: MAX_LINE_FINISHING - 1 }, (_, i) => ({ opId: `f${i}` }));
    const full = { ...line(), finishing };
    const r = applyRouting(full, routing, "append");
    // f_deburr is not among f0..f18, so both of the routing's steps are new: 19 + 2 = 21.
    expect(r).toEqual({
      ok: false,
      message: `A line can have at most ${MAX_LINE_FINISHING} finishing steps; this would make 21`,
    });
    expect(applyRouting(full, routing, "replace").ok).toBe(true);
  });

  it("refuses, rather than passes on, a result the engine would reject for another reason", () => {
    // A line whose own inputs no longer parse (no quantity breaks) cannot take a routing either:
    // the editor must not be handed inputs the pricing engine refuses.
    const bad = { ...line(), quantities: [] };
    expect(costInputsSchema.safeParse(bad).success).toBe(false);
    expect(applyRouting(bad, routing, "replace")).toEqual({
      ok: false,
      message: "The routing does not fit this line's inputs",
    });
  });

  it("names a limit only when the result passes it, not when it sits exactly at it", () => {
    // Exactly at both limits, but the line itself does not parse (no quantity breaks): the refusal
    // is the general one, not a limit the result does not break.
    const atLimits = {
      ...line(),
      quantities: [],
      operations: Array.from({ length: MAX_LINE_OPERATIONS - 2 }, () => op("m_vmc")),
      finishing: Array.from({ length: MAX_LINE_FINISHING - 2 }, (_, i) => ({ opId: `f${i}` })),
    };
    expect(applyRouting(atLimits, routing, "append")).toEqual({
      ok: false,
      message: "The routing does not fit this line's inputs",
    });
  });

  it("the routing limits match the engine's", () => {
    const ok = (n: number, f: number) =>
      costInputsSchema.safeParse({
        ...line(),
        operations: Array.from({ length: n }, () => op("m")),
        finishing: Array.from({ length: f }, (_, i) => ({ opId: `f${i}` })),
      }).success;
    expect(ok(MAX_LINE_OPERATIONS, MAX_LINE_FINISHING)).toBe(true);
    expect(ok(MAX_LINE_OPERATIONS + 1, 0)).toBe(false);
    expect(ok(1, MAX_LINE_FINISHING + 1)).toBe(false);
    // api.ts keeps its own copy for the traveler's ops-done counts; a line's last op must fit it.
    expect(TRAVELER_MAX_OPERATIONS).toBe(MAX_LINE_OPERATIONS);
  });
});

describe("routing schemas", () => {
  it("needs a name and at least one operation; trims the name; finishing defaults to none", () => {
    expect(routingCreateSchema.safeParse({ name: "  ", operations: [op("m")] }).success).toBe(
      false,
    );
    expect(routingCreateSchema.safeParse({ name: "Bracket", operations: [] }).success).toBe(false);
    expect(
      routingCreateSchema.safeParse({ name: "B".repeat(80), operations: [op("m")] }).success,
    ).toBe(true);
    expect(
      routingCreateSchema.safeParse({ name: "B".repeat(81), operations: [op("m")] }).success,
    ).toBe(false);
    expect(routingCreateSchema.parse({ name: "  Bracket ", operations: [op("m")] })).toEqual({
      name: "Bracket",
      partFamily: null,
      operations: [op("m")],
      finishing: [],
    });
    expect(
      routingCreateSchema.safeParse({ name: "B", operations: [op("m")], price: 1 }).success,
    ).toBe(false);
  });

  it("patch accepts any subset, and not an empty operation list", () => {
    expect(routingPatchSchema.parse({ partFamily: null })).toEqual({ partFamily: null });
    expect(routingPatchSchema.safeParse({ operations: [] }).success).toBe(false);
  });
});

describe("helpers", () => {
  it("routingFromInputs copies operations and finishing only", () => {
    const inputs = line();
    const r = routingFromInputs(inputs);
    expect(r).toEqual({ operations: inputs.operations, finishing: inputs.finishing });
    const first = r.operations[0];
    if (first) first.label = "changed";
    expect(inputs.operations[0]?.label).toBe("Op 05 saw");
  });

  it("name keys ignore case and spacing", () => {
    expect(routingNameKey("  6061  bracket ")).toBe(routingNameKey("6061 Bracket"));
  });

  it("sorts the line's part family first, then by name", () => {
    const items = [
      { name: "Turned shaft", partFamily: "Shafts" },
      { name: "bracket B", partFamily: "brackets" },
      { name: "Bracket A", partFamily: "Brackets" },
      { name: "Anodized plate", partFamily: null },
    ];
    expect(sortRoutings(items, " BRACKETS").map((r) => r.name)).toEqual([
      "Bracket A",
      "bracket B",
      "Anodized plate",
      "Turned shaft",
    ]);
    expect(sortRoutings(items).map((r) => r.name)).toEqual([
      "Anodized plate",
      "Bracket A",
      "bracket B",
      "Turned shaft",
    ]);
  });
});

describe("editing a routing in place", () => {
  const dto: RoutingDto = {
    id: "rtg_1",
    name: "6061 bracket",
    partFamily: "Brackets",
    operations: [
      {
        machineId: "m_mill",
        label: "Op 10",
        setupMinutes: 60,
        cycleMinutesPerPart: 12,
        machine: "Haas VF-2",
        retired: false,
      },
      {
        machineId: "m_saw",
        label: "",
        setupMinutes: 5,
        cycleMinutesPerPart: 1,
        machine: "Saw",
        retired: true,
      },
    ],
    finishing: [{ opId: "f_anod", name: "Anodize", retired: false }],
    createdAt: "2026-11-25T10:00:00.000Z",
    updatedAt: "2026-11-25T11:00:00.000Z",
  };

  it("drafts the routing without rate-card names and sends nothing when nothing changed", () => {
    const draft = routingDraftFrom(dto);
    expect(draft.operations[1]).toEqual({
      machineId: "m_saw",
      label: "",
      setupMinutes: 5,
      cycleMinutesPerPart: 1,
    });
    expect(draft.finishing).toEqual([{ opId: "f_anod" }]);
    expect(routingPatchFrom(dto, draft)).toBeNull();
    // Whitespace around the name and an unchanged family are not changes.
    expect(routingPatchFrom(dto, { ...draft, name: " 6061 bracket  " })).toBeNull();
  });

  it("sends only the changed fields, with the loaded updatedAt", () => {
    const draft = routingDraftFrom(dto);
    const cycle = draft.operations.map((o, i) => (i === 0 ? { ...o, cycleMinutesPerPart: 10 } : o));
    const patch = routingPatchFrom(dto, { ...draft, operations: cycle });
    expect(patch).toEqual({ operations: cycle, ifUpdatedAt: dto.updatedAt });
    expect(routingPatchSchema.safeParse(patch).success).toBe(true);

    expect(routingPatchFrom(dto, { ...draft, partFamily: "  " })).toEqual({
      partFamily: null,
      ifUpdatedAt: dto.updatedAt,
    });
    expect(routingPatchFrom(dto, { ...draft, name: "Bracket v2", finishing: [] })).toEqual({
      name: "Bracket v2",
      finishing: [],
      ifUpdatedAt: dto.updatedAt,
    });
    // Reordering operations is a change.
    expect(
      routingPatchFrom(dto, { ...draft, operations: moveItem(draft.operations, 0, 1) })?.operations,
    ).toEqual([draft.operations[1], draft.operations[0]]);
  });

  it("moves an item one place and leaves the ends alone", () => {
    expect(moveItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(moveItem(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
    // An index off either end (a stale row index after a delete) changes nothing.
    expect(moveItem(["a", "b", "c"], -1, 1)).toEqual(["a", "b", "c"]);
    expect(moveItem(["a", "b", "c"], 3, -1)).toEqual(["a", "b", "c"]);
    const src = ["a", "b"];
    moveItem(src, 0, 1);
    expect(src).toEqual(["a", "b"]);
  });

  it("knows when a line already matches its routing", () => {
    const line = { operations: routingDraftFrom(dto).operations, finishing: [{ opId: "f_anod" }] };
    expect(lineMatchesRouting(line, dto)).toBe(true);
    expect(
      lineMatchesRouting({ ...line, finishing: [{ opId: "f_anod" }, { opId: "f_anod" }] }, dto),
    ).toBe(true);
    expect(lineMatchesRouting({ ...line, finishing: [] }, dto)).toBe(false);
    expect(
      lineMatchesRouting(
        {
          ...line,
          operations: line.operations.map((o) => ({
            ...o,
            setupMinutes: (o.setupMinutes ?? 0) + 1,
          })),
        },
        dto,
      ),
    ).toBe(false);
  });
});

describe("a line's routing record", () => {
  it("replace keeps only the routing used; append adds it once after the others", () => {
    expect(recordRouting(null, "r1", "replace")).toEqual(["r1"]);
    expect(recordRouting(["r1", "r2"], "r3", "replace")).toEqual(["r3"]);
    expect(recordRouting(null, "r1", "append")).toEqual(["r1"]);
    expect(recordRouting(["r1"], "r2", "append")).toEqual(["r1", "r2"]);
    expect(recordRouting(["r1", "r2"], "r1", "append")).toEqual(["r1", "r2"]);
  });

  it("tells no record from an empty one", () => {
    expect(sameRoutingRecord(null, null)).toBe(true);
    expect(sameRoutingRecord(null, [])).toBe(false);
    expect(sameRoutingRecord(["a", "b"], ["a", "b"])).toBe(true);
    expect(sameRoutingRecord(["a", "b"], ["b", "a"])).toBe(false);
  });
});

describe("the routing record shown on a line", () => {
  const routings = [
    { id: "r1", name: "Plate", partFamily: "Plates" },
    { id: "r2", name: "Bracket", partFamily: null },
  ];

  it("names the recorded routings in the record's order, today's names", () => {
    expect(recordedRoutings(["r2", "r1"], routings)).toEqual([
      { id: "r2", name: "Bracket", partFamily: null },
      { id: "r1", name: "Plate", partFamily: "Plates" },
    ]);
  });

  it("marks a routing deleted since with no name, and lists a repeat once", () => {
    expect(recordedRoutings(["gone", "r1", "gone"], routings)).toEqual([
      { id: "gone", name: null, partFamily: null },
      { id: "r1", name: "Plate", partFamily: "Plates" },
    ]);
  });

  it("lists nothing for no record and for an empty one", () => {
    expect(recordedRoutings(null, routings)).toEqual([]);
    expect(recordedRoutings([], routings)).toEqual([]);
  });

  it("takes one routing off the record; the last one leaves an empty record, not null", () => {
    expect(withoutRouting(["r1", "r2"], "r1")).toEqual(["r2"]);
    const cleared = withoutRouting(["r1"], "r1");
    expect(cleared).toEqual([]);
    // Empty differs from no record: the line now counts under "No saved routing".
    expect(sameRoutingRecord(cleared, null)).toBe(false);
    expect(withoutRouting(null, "r1")).toBeNull();
    expect(withoutRouting(["r2"], "r1")).toEqual(["r2"]);
  });
});
