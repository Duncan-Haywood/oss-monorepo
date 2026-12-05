// The routing request schemas (POST and PATCH /routings), validated by the worker. Apart from
// routings.ts so the Routings page does not download zod for them
// (docs/history/jobshop-quote-schemas-perf-2026-12-01.md).
import { z } from "zod";
import { costInputsSchema } from "./costing-schema";

const operationsSchema = costInputsSchema.shape.operations;
const finishingSchema = costInputsSchema.shape.finishing;

const name = z.string().trim().min(1).max(80);
const family = z.string().trim().max(80).nullable();

/** POST /routings. A routing needs at least one operation; finishing is optional. */
export const routingCreateSchema = z
  .object({
    name,
    partFamily: family.default(null),
    operations: operationsSchema.unwrap().min(1),
    finishing: finishingSchema,
  })
  .strict();
export type RoutingCreate = z.infer<typeof routingCreateSchema>;

/**
 * PATCH /routings/:id: any of the create fields. `ifUpdatedAt` (the `updatedAt` the editor loaded)
 * makes the save refuse with 409 when someone else changed the routing in the meantime, instead of
 * silently overwriting their edit.
 */
export const routingPatchSchema = z
  .object({
    name: name.optional(),
    partFamily: family.optional(),
    operations: operationsSchema.unwrap().min(1).optional(),
    finishing: finishingSchema.unwrap().optional(),
    ifUpdatedAt: z.iso.datetime().optional(),
  })
  .strict();
export type RoutingPatch = z.infer<typeof routingPatchSchema>;
