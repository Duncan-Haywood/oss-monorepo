// Work order numbers (ROADMAP, the traveler entry's "Not done: a saved work order number"). A won
// quote becomes a job the floor knows by one number: on the traveler, the packing slip, shop load
// and the operation page a traveler's QR code opens. The shop types its own (the next one in its
// ERP or on its whiteboard), or the app gives the next after the shop's highest all-digit number,
// starting at 1001, with any leading zeros kept ("0099" is followed by "0100"). Pure; the worker
// assigns it (services/quotes/work-order.ts) and a unique index keeps one job per number.

import { z } from "zod";

export const FIRST_WORK_ORDER = 1001;
export const MAX_WORK_ORDER_LENGTH = 32;
/** All-digit numbers this long or shorter count toward the next number (safe integers). */
export const MAX_COUNTED_DIGITS = 15;

/** Letters, digits, and inside them spaces and . _ / # - ("WO-1042", "24-117", "J 5/3"). */
const PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9 ._/#-]*[A-Za-z0-9])?$/;

/** Trim and close up runs of spaces; null for blank. */
export function normalizeWorkOrder(raw: string | null | undefined): string | null {
  const s = (raw ?? "").replace(/\s+/g, " ").trim();
  return s === "" ? null : s;
}

/** Why a typed number is refused, or null when it is fine (after normalizeWorkOrder). */
export function workOrderError(s: string): string | null {
  if (s.length > MAX_WORK_ORDER_LENGTH) {
    return `A work order number is at most ${MAX_WORK_ORDER_LENGTH} characters`;
  }
  if (!PATTERN.test(s)) {
    return "A work order number is letters and digits, with spaces, dots, dashes, slashes, # or _ between them";
  }
  return null;
}

/** The number after `highest` (the shop's highest all-digit one), keeping its width. */
export function nextWorkOrder(highest: string | null): string {
  if (highest === null || !/^\d+$/.test(highest) || highest.length > MAX_COUNTED_DIGITS) {
    return String(FIRST_WORK_ORDER);
  }
  const next = String(Number(highest) + 1);
  return next.padStart(highest.length, "0");
}

/** The outcome form's field: blank means "give it the next number". */
export const workOrderInput = z
  .string()
  .nullable()
  .default(null)
  .transform((v, c) => {
    const s = normalizeWorkOrder(v);
    if (s === null) return null;
    const err = workOrderError(s);
    if (err) {
      c.addIssue({ code: "custom", message: err });
      return z.NEVER;
    }
    return s;
  });
