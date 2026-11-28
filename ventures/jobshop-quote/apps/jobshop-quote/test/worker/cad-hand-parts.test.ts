// Hand-entered parts get their CAD file's measurements: a STEP/DXF is linked when a part number is
// typed, when the file is uploaded after the parts, or when the estimator picks it on the part.
// Before this, a file was linked only at extraction or "Measure", so with AI reading off (parts
// entered by hand) the quote never got the CAD blank.

import type { QuoteDetailDto, RfqDetailDto } from "@shared/api";
import type { GeometryFeatures } from "@shared/geometry";
import { testFakes } from "@worker/context";
import { describe, expect, it } from "vitest";
import { api, json, seedRateCard, setupTenant } from "./helpers";

const SOLID: GeometryFeatures = {
  format: "step",
  volumeIn3: 1.5,
  boundingBoxIn: { xIn: 3.9, yIn: 1, zIn: 0.5 },
  surfaceAreaIn2: null,
  holes: [],
  flat: null,
  confidence: { boundingBox: "high", volume: "high", holes: "high" },
  flags: [],
  source: "fake",
};
const step = (name: string) => new File(["ISO-10303-21;"], name);
type Tenant = Awaited<ReturnType<typeof setupTenant>>;

async function newRfq(t: Tenant, files: File[] = []) {
  const form = new FormData();
  form.set("bodyText", "Please quote the attached parts.");
  for (const f of files) form.append("files", f);
  return json<RfqDetailDto>(
    api(t.path("/rfqs"), { method: "POST", as: t.userId, body: form }),
    201,
  );
}
const addPart = (t: Tenant, rfqId: string) =>
  json<RfqDetailDto>(
    api(t.path(`/rfqs/${rfqId}/parts`), {
      method: "POST",
      as: t.userId,
      json: { quantities: [] },
    }),
    201,
  );
const patchPart = (t: Tenant, rfqId: string, partId: string, body: object) =>
  api(t.path(`/rfqs/${rfqId}/parts/${partId}`), { method: "PATCH", as: t.userId, json: body });
async function uploadMore(t: Tenant, rfqId: string, files: File[]) {
  const form = new FormData();
  for (const f of files) form.append("files", f);
  return json<RfqDetailDto>(
    api(t.path(`/rfqs/${rfqId}/files`), { method: "POST", as: t.userId, body: form }),
  );
}

describe("CAD files for hand-entered parts", () => {
  it("links a file when the part number is typed, and the quote gets the CAD blank", async () => {
    const t = await setupTenant();
    const rates = await seedRateCard(t);
    testFakes.geometry.set("BRK-1001-revB.step", SOLID);
    testFakes.geometry.set("SPC-220.step", SOLID);
    const rfq = await newRfq(t, [step("BRK-1001-revB.step"), step("SPC-220.step")]);
    await addPart(t, rfq.id);
    const two = await addPart(t, rfq.id);
    // Two parts, two files, no part numbers yet: nothing to go by.
    expect(two.parts.map((p) => p.geometryFileId)).toEqual([null, null]);
    const [a, b] = two.parts;
    const brkFile = rfq.files.find((f) => f.fileName.startsWith("BRK"));
    const saved = await json<RfqDetailDto>(
      patchPart(t, rfq.id, a?.id ?? "", {
        partNumber: "BRK-1001",
        materialId: rates.al,
        quantities: [10],
        confirmed: true,
      }),
    );
    expect(saved.parts.find((p) => p.id === a?.id)?.geometryFileId).toBe(brkFile?.id);
    expect(saved.parts.find((p) => p.id === b?.id)?.geometryFileId).toBeNull();

    const q = await json<QuoteDetailDto>(
      api(t.path("/quotes"), { method: "POST", as: t.userId, json: { rfqId: rfq.id } }),
      201,
    );
    expect(q.lines[0]?.inputs.material?.blank).not.toBeNull();
  });

  it("links a file uploaded after the part was entered; a single part takes the single file", async () => {
    const t = await setupTenant();
    testFakes.geometry.set("drawing-model.step", SOLID);
    const rfq = await newRfq(t);
    const withPart = await addPart(t, rfq.id);
    const part = withPart.parts[0];
    await json(patchPart(t, rfq.id, part?.id ?? "", { partNumber: "PLT-7" }));
    const after = await uploadMore(t, rfq.id, [step("drawing-model.step")]);
    expect(after.files).toHaveLength(1);
    expect(after.parts[0]?.geometryFileId).toBe(after.files[0]?.id);
  });

  it("keeps the estimator's choice, including none", async () => {
    const t = await setupTenant();
    testFakes.geometry.set("BRK-1001.step", SOLID);
    testFakes.geometry.set("BRK-1001-alt.step", SOLID);
    const rfq = await newRfq(t, [step("BRK-1001.step"), step("BRK-1001-alt.step")]);
    const part = (await addPart(t, rfq.id)).parts[0];
    const pid = part?.id ?? "";
    const alt = rfq.files.find((f) => f.fileName.includes("alt"));
    // Picked by hand in the same save as the part number: the pick wins over the name match.
    const picked = await json<RfqDetailDto>(
      patchPart(t, rfq.id, pid, { partNumber: "BRK-1001", geometryFileId: alt?.id }),
    );
    expect(picked.parts[0]?.geometryFileId).toBe(alt?.id);
    // "None", then a save with the same part number: stays none.
    await json(patchPart(t, rfq.id, pid, { geometryFileId: null }));
    const again = await json<RfqDetailDto>(
      patchPart(t, rfq.id, pid, { partNumber: "BRK-1001", notes: "no model, drawing only" }),
    );
    expect(again.parts[0]?.geometryFileId).toBeNull();
  });

  it("refuses a file that is not this RFQ's, or not measured", async () => {
    const t = await setupTenant();
    testFakes.geometry.set("OWN-1.step", SOLID);
    const rfq = await newRfq(t, [step("OWN-1.step"), new File(["notes"], "notes.txt")]);
    const part = (await addPart(t, rfq.id)).parts[0];
    const other = await setupTenant();
    testFakes.geometry.set("THEIRS-1.step", SOLID);
    const theirs = await newRfq(other, [step("THEIRS-1.step")]);
    const res = await patchPart(t, rfq.id, part?.id ?? "", {
      geometryFileId: theirs.files[0]?.id,
    });
    expect(res.status).toBe(400);
    const txt = rfq.files.find((f) => f.fileName === "notes.txt");
    expect((await patchPart(t, rfq.id, part?.id ?? "", { geometryFileId: txt?.id })).status).toBe(
      400,
    );
  });
});
