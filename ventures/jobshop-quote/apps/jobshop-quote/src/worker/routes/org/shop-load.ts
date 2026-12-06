// Shop load and lead time. Mounted under /api/orgs/:orgId behind requireOrg("viewer"): any member
// reads the load and a quote's lead time; estimators save a won quote's job; admins set a
// machine's hours a day and the days the shop is closed.
import {
  addClosedDaysSchema,
  calendarDaySchema,
  jobOpsDoneSchema,
  machineHoursSchema,
  opTimeClockSchema,
  routingClockedSchema,
  shiftStartSchema,
  shopJobSchema,
} from "@shared/api";
import { Hono } from "hono";
import { badRequest } from "../../lib/errors";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import { clockOpTime, deleteOpTimeEntry, getOpTime } from "../../services/quotes/op-time";
import { getRoutingClocked, saveRoutingClocked } from "../../services/quotes/routing-clocked";
import {
  addClosedDays,
  deleteClosedDay,
  getQuoteJob,
  getQuoteLeadTime,
  getShopLoad,
  parseExtraDays,
  saveQuoteJob,
  setJobOpsDone,
  setMachineHours,
  setShiftStart,
} from "../../services/quotes/shop-load";
import type { AppEnv } from "../../types";

export const shopLoadRoutes = new Hono<AppEnv>()
  .get("/", async (c) => c.json(await getShopLoad(c.var.ctx, c.var.tenant.orgId)))
  .put(
    "/machines/:machineId",
    requireRole("admin"),
    validate("json", machineHoursSchema),
    async (c) =>
      c.json(
        await setMachineHours(
          c.var.ctx,
          c.var.tenant.orgId,
          c.req.param("machineId"),
          c.req.valid("json").hoursPerDay,
        ),
      ),
  )
  .put("/shift-start", requireRole("admin"), validate("json", shiftStartSchema), async (c) =>
    c.json(await setShiftStart(c.var.ctx, c.var.tenant.orgId, c.req.valid("json").shiftStart)),
  )
  .post("/closed-days", requireRole("admin"), validate("json", addClosedDaysSchema), async (c) =>
    c.json(await addClosedDays(c.var.ctx, c.var.tenant.orgId, c.req.valid("json"))),
  )
  .delete("/closed-days/:day", requireRole("admin"), async (c) => {
    const day = c.req.param("day");
    if (!calendarDaySchema.safeParse(day).success) throw badRequest("use YYYY-MM-DD");
    return c.json(await deleteClosedDay(c.var.ctx, c.var.tenant.orgId, day));
  });

/** Mounted under /quotes, beside the quote routes. */
export const quoteJobRoutes = new Hono<AppEnv>()
  .get("/:quoteId/lead-time", async (c) =>
    c.json(
      await getQuoteLeadTime(
        c.var.ctx,
        c.var.tenant.orgId,
        c.req.param("quoteId"),
        parseExtraDays(c.req.query("extra")),
      ),
    ),
  )
  .get("/:quoteId/job", async (c) =>
    c.json(await getQuoteJob(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  .put("/:quoteId/job", requireRole("estimator"), validate("json", shopJobSchema), async (c) => {
    const t = c.var.tenant;
    return c.json(
      await saveQuoteJob(c.var.ctx, t.orgId, t.userId, c.req.param("quoteId"), c.req.valid("json")),
    );
  })
  // One part's operations done, from the traveler's QR code page; the rest of the job is kept.
  .put(
    "/:quoteId/job/ops-done",
    requireRole("estimator"),
    validate("json", jobOpsDoneSchema),
    async (c) => {
      const t = c.var.tenant;
      return c.json(
        await setJobOpsDone(
          c.var.ctx,
          t.orgId,
          t.userId,
          c.req.param("quoteId"),
          c.req.valid("json"),
        ),
      );
    },
  )
  // Time clock per operation: any member reads it; estimators clock and correct it.
  .get("/:quoteId/job/op-time", async (c) => {
    const t = c.var.tenant;
    return c.json(await getOpTime(c.var.ctx, t.orgId, t.userId, c.req.param("quoteId")));
  })
  .post(
    "/:quoteId/job/op-time",
    requireRole("estimator"),
    validate("json", opTimeClockSchema),
    async (c) => {
      const t = c.var.tenant;
      return c.json(
        await clockOpTime(
          c.var.ctx,
          t.orgId,
          t.userId,
          c.req.param("quoteId"),
          c.req.valid("json"),
        ),
      );
    },
  )
  // Clocked cycle times into the routings the job's lines were built from: any member reads what
  // would change; estimators save it.
  .get("/:quoteId/job/routing-clocked", async (c) =>
    c.json(await getRoutingClocked(c.var.ctx, c.var.tenant.orgId, c.req.param("quoteId"))),
  )
  .post(
    "/:quoteId/job/routing-clocked",
    requireRole("estimator"),
    validate("json", routingClockedSchema),
    async (c) =>
      c.json(
        await saveRoutingClocked(
          c.var.ctx,
          c.var.tenant.orgId,
          c.req.param("quoteId"),
          c.req.valid("json"),
        ),
      ),
  )
  .delete("/:quoteId/job/op-time/:entryId", requireRole("estimator"), async (c) => {
    const t = c.var.tenant;
    return c.json(
      await deleteOpTimeEntry(
        c.var.ctx,
        t.orgId,
        t.userId,
        c.req.param("quoteId"),
        c.req.param("entryId"),
      ),
    );
  });
