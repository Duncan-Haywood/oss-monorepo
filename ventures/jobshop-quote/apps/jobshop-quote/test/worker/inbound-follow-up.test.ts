// A later email in an emailed RFQ's thread ("here's the STEP file") joins that RFQ instead of
// opening a second one: its files are added (a STEP reaches the part it names), its new text goes
// under the RFQ's body, and a redelivery is not added twice. Anyone outside the first sender's
// domain, mail that failed DMARC and replies to an archived RFQ still open a new RFQ.
import { env } from "cloudflare:workers";
import type { InboundEmailDto, RfqDetailDto, RfqDto } from "@shared/api";
import type { GeometryFeatures } from "@shared/geometry";
import { createAppContext, testFakes } from "@worker/context";
import { rfqs, user } from "@worker/db/schema";
import { receiveEmail } from "@worker/services/inbound";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { RFQ_EMAIL } from "../fixtures/rfq";
import { api, json, setupTenant, testDb } from "./helpers";

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const DANA = "dana.ortiz@example-robotics.test";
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

function message(opts: {
  messageId: string;
  from?: string;
  subject?: string;
  headers?: string[];
  text: string;
  step?: string;
}) {
  const lines = [
    `From: ${opts.from ?? `Dana Ortiz <${DANA}>`}`,
    "To: shop",
    `Subject: ${opts.subject ?? "RFQ - brackets and spacers"}`,
    `Message-ID: ${opts.messageId}`,
    ...(opts.headers ?? []),
    'Content-Type: multipart/mixed; boundary="b"',
    "",
    "--b",
    "Content-Type: text/plain; charset=utf-8",
    "",
    opts.text,
    ...(opts.step
      ? [
          "--b",
          `Content-Type: application/octet-stream; name="${opts.step}"`,
          `Content-Disposition: attachment; filename="${opts.step}"`,
          "Content-Transfer-Encoding: base64",
          "",
          b64("ISO-10303-21;"),
        ]
      : []),
    "--b--",
  ];
  return new TextEncoder().encode(lines.join("\r\n"));
}

const REPLY_TEXT = [
  "Hi, here is the STEP model for BRK-1001.",
  "",
  "On Tue, Nov 24, 2026 at 9:02 AM Dana Ortiz <dana.ortiz@example-robotics.test> wrote:",
  "> Please quote the attached parts.",
  "> BRK-1001 Rev B",
].join("\n");

const reply = (parent: string, messageId: string, extra: Partial<Parameters<typeof message>[0]>) =>
  message({
    messageId,
    subject: "Re: RFQ - brackets and spacers",
    headers: [`In-Reply-To: ${parent}`, `References: ${parent}`],
    text: REPLY_TEXT,
    ...extra,
  });

async function send(to: string, raw: Uint8Array, from = DANA, authenticationResults?: string) {
  return receiveEmail(createAppContext(env), {
    from,
    to,
    rawSize: raw.byteLength,
    raw,
    authenticationResults,
  });
}

async function shop() {
  const t = await setupTenant();
  const dto = await json<InboundEmailDto>(
    api(t.path("/inbound-email/rotate"), { method: "POST", as: t.userId }),
  );
  if (!dto.address) throw new Error("no address");
  return { t, address: dto.address };
}

const rfqCount = async (t: Awaited<ReturnType<typeof setupTenant>>) =>
  (await json<{ items: RfqDto[] }>(api(t.path("/rfqs"), { as: t.userId }))).items.length;

describe("a follow-up email in an RFQ's thread", () => {
  it("adds its STEP to the RFQ it answers, links it to the part, and keeps only the new text", async () => {
    const { t, address } = await shop();
    testFakes.geometry.set("BRK-1001.step", SOLID);
    const first = await send(
      address,
      message({ messageId: "<r1@example-robotics.test>", text: RFQ_EMAIL }),
    );
    if (!first.ok) throw new Error("refused");
    await json<RfqDetailDto>(
      api(t.path(`/rfqs/${first.rfqId}/extract`), { method: "POST", as: t.userId }),
    );

    const r = await send(
      address,
      reply("<r1@example-robotics.test>", "<r2@example-robotics.test>", { step: "BRK-1001.step" }),
    );
    expect(r).toEqual({ ok: true, rfqId: first.rfqId, duplicate: false, followUp: true });
    expect(await rfqCount(t)).toBe(1);

    const rfq = await json<RfqDetailDto>(api(t.path(`/rfqs/${first.rfqId}`), { as: t.userId }));
    expect(rfq.files.map((f) => f.fileName)).toEqual(["BRK-1001.step"]);
    const bracket = rfq.parts.find((p) => p.partNumber === "BRK-1001");
    expect(bracket?.geometryFileId).toBe(rfq.files[0]?.id);
    expect(rfq.bodyText.startsWith(RFQ_EMAIL.trim())).toBe(true);
    expect(rfq.bodyText).toContain(
      `--- Follow-up email from ${DANA} ---\nHi, here is the STEP model for BRK-1001.`,
    );
    expect(rfq.bodyText).not.toContain("wrote:");
    expect(rfq.intakeNotes).toContain(`Follow-up email from ${DANA} added: BRK-1001.step.`);

    // A redelivery of the follow-up is the same follow-up, added once.
    const again = await send(
      address,
      reply("<r1@example-robotics.test>", "<r2@example-robotics.test>", { step: "BRK-1001.step" }),
    );
    expect(again).toEqual({ ok: true, rfqId: first.rfqId, duplicate: true, followUp: true });
    const after = await json<RfqDetailDto>(api(t.path(`/rfqs/${first.rfqId}`), { as: t.userId }));
    expect(after.files).toHaveLength(1);
    expect(after.bodyText).toBe(rfq.bodyText);
  });

  it("finds the RFQ through an earlier follow-up, and a colleague at the same company counts", async () => {
    const { t, address } = await shop();
    const first = await send(
      address,
      message({ messageId: "<a1@example-robotics.test>", text: RFQ_EMAIL }),
    );
    if (!first.ok) throw new Error("refused");
    await send(address, reply("<a1@example-robotics.test>", "<a2@example-robotics.test>", {}));
    const colleague = "sam.lee@example-robotics.test";
    const r = await send(
      address,
      message({
        messageId: "<a3@example-robotics.test>",
        from: colleague,
        headers: ["In-Reply-To: <a2@example-robotics.test>"],
        text: "Add qty 200 to BRK-1001, please.",
      }),
      colleague,
    );
    expect(r).toMatchObject({ ok: true, rfqId: first.rfqId, followUp: true });
    expect(await rfqCount(t)).toBe(1);
  });

  it("opens a new RFQ for another company's reply, a DMARC failure or an archived RFQ", async () => {
    const { t, address } = await shop();
    const first = await send(
      address,
      message({ messageId: "<b1@example-robotics.test>", text: RFQ_EMAIL }),
    );
    if (!first.ok) throw new Error("refused");

    const stranger = "someone@other.test";
    const other = await send(
      address,
      reply("<b1@example-robotics.test>", "<b2@other.test>", { from: stranger }),
      stranger,
    );
    expect(other).toMatchObject({ ok: true, duplicate: false });
    expect(other.ok && other.rfqId).not.toBe(first.rfqId);
    expect(other.ok && "followUp" in other).toBe(false);

    const forged = await send(
      address,
      reply("<b1@example-robotics.test>", "<b3@example-robotics.test>", {}),
      DANA,
      "mx.cloudflare.net; spf=fail smtp.mailfrom=example-robotics.test; dkim=none; dmarc=fail header.from=example-robotics.test",
    );
    expect(forged.ok && forged.rfqId).not.toBe(first.rfqId);

    await testDb().update(rfqs).set({ status: "archived" }).where(eq(rfqs.id, first.rfqId));
    const late = await send(
      address,
      reply("<b1@example-robotics.test>", "<b4@example-robotics.test>", {}),
    );
    expect(late.ok && late.rfqId).not.toBe(first.rfqId);
    expect(await rfqCount(t)).toBe(4);
  });

  it("tells members who asked that a follow-up was added, not that a new RFQ arrived", async () => {
    const { t, address } = await shop();
    await json<InboundEmailDto>(
      api(t.path("/inbound-email/notify"), {
        method: "PUT",
        as: t.userId,
        json: { notify: true },
      }),
    );
    const ownerEmail =
      (await testDb().select().from(user).where(eq(user.id, t.userId)).get())?.email ?? "";
    const first = await send(
      address,
      message({ messageId: "<c1@example-robotics.test>", text: RFQ_EMAIL }),
    );
    if (!first.ok) throw new Error("refused");
    const before = testFakes.email.sent.length;
    await send(address, reply("<c1@example-robotics.test>", "<c2@example-robotics.test>", {}));
    const mine = testFakes.email.sent.slice(before).filter((m) => m.to.includes(ownerEmail));
    expect(mine).toHaveLength(1);
    expect(mine[0]?.subject).toBe("RFQ follow-up by email: Re: RFQ - brackets and spacers");
    expect(mine[0]?.text).toContain("was added to that RFQ");
    expect(mine[0]?.text).toContain(`/rfqs/${first.rfqId}`);
  });
});
