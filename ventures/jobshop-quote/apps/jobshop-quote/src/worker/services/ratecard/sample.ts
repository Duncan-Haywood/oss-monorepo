// The sample rate card (shared/sample-rate-card.ts): added in one batch to a shop whose rate card
// has no active machine and no active material, and retired in one step when the shop is done
// with it. Rows keep `isSample` until the shop edits them (services/ratecard, owned()).

import { matchFinishingOps, matchMaterial } from "@shared/extraction";
import {
  SAMPLE_FINISHING,
  SAMPLE_MACHINE_HOURS_PER_DAY,
  SAMPLE_MACHINES,
  SAMPLE_MATERIALS,
} from "@shared/sample-rate-card";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  finishingOps,
  machineCapacity,
  machines,
  materialPriceChanges,
  materials,
  rfqParts,
  rfqs,
} from "../../db/schema";
import { conflict } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { getRateCardDto } from "./index";

/**
 * Adds the sample machines, materials and finishes. Refused (409) once the shop has any active
 * machine or material of its own: the sample is a starting point, never mixed into a real card.
 * Then the sample RFQ's unconfirmed parts that found no material or finish (it was opened on an
 * empty card) are matched again, so they show the sample's rows without being read again. Real
 * RFQs are left alone: their parts are the estimator's to match.
 */
export async function addSampleRateCard(ctx: AppContext, orgId: string, byUserId: string) {
  const card = await getRateCardDto(ctx, orgId);
  if (card.machines.some((m) => m.active) || card.materials.some((m) => m.active)) {
    throw conflict(
      "The sample rate card is only for a shop with no machines or materials yet; this rate card already has some",
    );
  }
  const at = ctx.now();
  const machineRows = SAMPLE_MACHINES.map((m) => ({
    ...m,
    id: newId("mch"),
    orgId,
    isSample: true,
  }));
  const materialRows = SAMPLE_MATERIALS.map((m) => ({
    ...m,
    id: newId("mat"),
    orgId,
    isSample: true,
    priceSetAt: at,
  }));
  const finishingRows = SAMPLE_FINISHING.map((f) => ({
    ...f,
    id: newId("fin"),
    orgId,
    isSample: true,
  }));
  // A finish of the same name the shop already has (active) is kept, not doubled.
  const haveFinish = new Set(
    card.finishingOps.filter((f) => f.active).map((f) => f.name.trim().toLowerCase()),
  );
  const newFinishing = finishingRows.filter((f) => !haveFinish.has(f.name.toLowerCase()));
  await ctx.db.batch([
    ctx.db.insert(machines).values(machineRows),
    // One shift a day on each sample machine, so the sample quote's lead time can be planned.
    ctx.db.insert(machineCapacity).values(
      machineRows.map((m) => ({
        orgId,
        machineId: m.id,
        hoursPerDay: SAMPLE_MACHINE_HOURS_PER_DAY,
      })),
    ),
    ctx.db.insert(materials).values(materialRows),
    ctx.db.insert(materialPriceChanges).values(
      materialRows.map((m) => ({
        id: newId("mpc"),
        orgId,
        materialId: m.id,
        pricingBasis: m.pricingBasis,
        pricePerLbCents: m.pricePerLbCents,
        stockPriceCents: null,
        pricePerFootCents: null,
        pricePerCwtCents: null,
        pricePerMetreCents: null,
        source: "create" as const,
        supplier: null,
        priceListDate: null,
        byUserId,
        createdAt: at,
      })),
    ),
    ...(newFinishing.length > 0 ? [ctx.db.insert(finishingOps).values(newFinishing)] : []),
  ]);
  const rematched = await rematchSampleRfq(ctx, orgId);
  ctx.logger.info("ratecard.sample_added", { orgId, rematched });
  return {
    machines: machineRows.length,
    materials: materialRows.length,
    finishingOps: newFinishing.length,
    rematched,
  };
}

/** The sample RFQ's unconfirmed, read parts with no material or no finish, matched again. */
async function rematchSampleRfq(ctx: AppContext, orgId: string): Promise<number> {
  const sample = await ctx.db
    .select({ id: rfqs.id })
    .from(rfqs)
    .where(and(eq(rfqs.orgId, orgId), eq(rfqs.isSample, true)))
    .get();
  if (!sample) return 0;
  const parts = await ctx.db
    .select()
    .from(rfqParts)
    .where(
      and(
        eq(rfqParts.orgId, orgId),
        eq(rfqParts.rfqId, sample.id),
        eq(rfqParts.origin, "llm"),
        eq(rfqParts.confirmed, false),
      ),
    )
    .all();
  const card = await getRateCardDto(ctx, orgId);
  const activeMaterials = card.materials.filter((m) => m.active);
  const activeFinishing = card.finishingOps.filter((f) => f.active);
  const stmts = [];
  for (const p of parts) {
    const materialId = p.materialId ?? matchMaterial(p.materialText, activeMaterials);
    const finishingOpIds =
      p.finishingOpIds.length > 0
        ? p.finishingOpIds
        : matchFinishingOps(p.finishText, activeFinishing);
    if (materialId === p.materialId && finishingOpIds === p.finishingOpIds) continue;
    stmts.push(
      ctx.db
        .update(rfqParts)
        .set({ materialId, finishingOpIds })
        .where(
          and(
            eq(rfqParts.id, p.id),
            eq(rfqParts.orgId, orgId),
            // A part confirmed meanwhile is the estimator's.
            eq(rfqParts.confirmed, false),
          ),
        ),
    );
  }
  const [first, ...rest] = stmts;
  if (first) await ctx.db.batch([first, ...rest]);
  return stmts.length;
}

/**
 * Retires every active row still carrying a sample rate (rows the shop edited are its own and
 * stay). Retired, not deleted: a quote that used one keeps pricing, as with any retired row.
 */
export async function retireSampleRateCard(ctx: AppContext, orgId: string) {
  const off = { active: false };
  const results = await ctx.db.batch([
    ctx.db
      .update(machines)
      .set(off)
      .where(and(eq(machines.orgId, orgId), eq(machines.isSample, true), eq(machines.active, true)))
      .returning({ id: machines.id }),
    ctx.db
      .update(materials)
      .set(off)
      .where(
        and(eq(materials.orgId, orgId), eq(materials.isSample, true), eq(materials.active, true)),
      )
      .returning({ id: materials.id }),
    ctx.db
      .update(finishingOps)
      .set(off)
      .where(
        and(
          eq(finishingOps.orgId, orgId),
          eq(finishingOps.isSample, true),
          eq(finishingOps.active, true),
        ),
      )
      .returning({ id: finishingOps.id }),
  ]);
  const retired = results.reduce((n, r) => n + r.length, 0);
  ctx.logger.info("ratecard.sample_retired", { orgId, retired });
  return { retired };
}
