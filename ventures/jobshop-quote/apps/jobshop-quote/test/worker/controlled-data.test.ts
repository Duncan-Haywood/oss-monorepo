// Controlled data on an RFQ (src/shared/controlled-data.ts): CUI and export-control markings are
// listed on the RFQ, keep it away from the AI reader, and the marked file or email text can be
// removed; DFARS/CMMC flow-downs are listed as checks and change nothing else.
import type { RfqDetailDto } from "@shared/api";
import { CONTROLLED_RULES_NOTE } from "@shared/controlled-data";
import { testFakes } from "@worker/context";
import { RULES_NOTE } from "@worker/services/rfq";
import { afterEach, describe, expect, it } from "vitest";
import { DRAWING_TEXT, RFQ_EMAIL } from "../fixtures/rfq";
import { addMember, api, json, setupTenant } from "./helpers";

afterEach(() => {
  testFakes.rfqReader = null;
  testFakes.llmHandlers.clear();
});

const CUI_DRAWING = `CUI//SP-CTI\n${DRAWING_TEXT}\nDISTRIBUTION STATEMENT D`;

async function makeRfq(
  t: Awaited<ReturnType<typeof setupTenant>>,
  body: string,
  files: [string, string][],
) {
  const form = new FormData();
  form.set("subject", "RFQ - brackets");
  form.set("bodyText", body);
  for (const [name, text] of files) {
    form.append("files", new File([text], name, { type: "text/plain" }));
  }
  return json<RfqDetailDto>(
    api(t.path("/rfqs"), { method: "POST", as: t.userId, body: form }),
    201,
  );
}

describe("controlled data on an RFQ", () => {
  it("lists nothing on an ordinary RFQ", async () => {
    const t = await setupTenant();
    const rfq = await makeRfq(t, RFQ_EMAIL, [["BRK-1001.txt", DRAWING_TEXT]]);
    expect(rfq.controlled).toEqual([]);
  });

  it("keeps a CUI-marked RFQ away from the model and lets the file be removed", async () => {
    testFakes.llmHandlers.set("rfq.extract", () => {
      throw new Error("the model was called on a CUI-marked RFQ");
    });
    const t = await setupTenant();
    const rfq = await makeRfq(t, RFQ_EMAIL, [["BRK-1001.txt", CUI_DRAWING]]);
    expect(rfq.reader).toBe("ai");
    const file = rfq.files[0];
    expect(rfq.controlled.map((m) => [m.rule, m.severity, m.source.fileId])).toEqual([
      ["cui-banner", "stop", file?.id],
      ["distribution", "stop", file?.id],
    ]);

    const ex = await json<RfqDetailDto>(
      api(t.path(`/rfqs/${rfq.id}/extract`), { method: "POST", as: t.userId }),
    );
    expect(ex.extractionWarnings[0]).toBe(CONTROLLED_RULES_NOTE);
    expect(ex.allowance.counted).toBe(0);
    expect(ex.parts.map((p) => p.partNumber)).toContain("BRK-1001");

    // A viewer cannot remove it; an estimator can, and the bytes go with the row.
    const viewer = await addMember(t.orgId, "viewer");
    const denied = await api(t.path(`/rfqs/${rfq.id}/files/${file?.id}`), {
      method: "DELETE",
      as: viewer,
    });
    expect(denied.status).toBe(403);
    const after = await json<RfqDetailDto>(
      api(t.path(`/rfqs/${rfq.id}/files/${file?.id}`), { method: "DELETE", as: t.userId }),
    );
    expect(after.files).toEqual([]);
    expect(after.controlled).toEqual([]);
    const dl = await api(t.path(`/rfqs/${rfq.id}/files/${file?.id}/download`), { as: t.userId });
    expect(dl.status).toBe(404);
    const again = await api(t.path(`/rfqs/${rfq.id}/files/${file?.id}`), {
      method: "DELETE",
      as: t.userId,
    });
    expect(again.status).toBe(404);
  });

  it("clears marked email text", async () => {
    const t = await setupTenant();
    const rfq = await makeRfq(t, `ITAR controlled.\n${RFQ_EMAIL}`, []);
    expect(rfq.controlled[0]).toMatchObject({ rule: "itar", source: { kind: "body" } });
    const after = await json<RfqDetailDto>(
      api(t.path(`/rfqs/${rfq.id}/body-text`), { method: "DELETE", as: t.userId }),
    );
    expect(after.bodyText).toBe("");
    expect(after.controlled).toEqual([]);
    expect(after.subject).toBe("RFQ - brackets");
  });

  it("lists DFARS and CMMC flow-downs as checks and still reads with AI", async () => {
    const t = await setupTenant();
    const rfq = await makeRfq(
      t,
      `${RFQ_EMAIL}\nDFARS 252.204-7021 applies. Supplier must hold CMMC Level 2.`,
      [["BRK-1001.txt", DRAWING_TEXT]],
    );
    expect(rfq.controlled.map((m) => [m.label, m.severity])).toEqual([
      ["DFARS 252.204-7021 (CMMC)", "check"],
      ["CMMC Level 2", "check"],
    ]);
    const ex = await json<RfqDetailDto>(
      api(t.path(`/rfqs/${rfq.id}/extract`), { method: "POST", as: t.userId }),
    );
    expect(ex.extractionWarnings).not.toContain(CONTROLLED_RULES_NOTE);
    expect(ex.extractionWarnings).not.toContain(RULES_NOTE);
  });

  it("keeps the ordinary rules note when AI is off", async () => {
    testFakes.rfqReader = "rules";
    const t = await setupTenant();
    const rfq = await makeRfq(t, RFQ_EMAIL, [["BRK-1001.txt", CUI_DRAWING]]);
    const ex = await json<RfqDetailDto>(
      api(t.path(`/rfqs/${rfq.id}/extract`), { method: "POST", as: t.userId }),
    );
    expect(ex.extractionWarnings[0]).toBe(RULES_NOTE);
  });
});
