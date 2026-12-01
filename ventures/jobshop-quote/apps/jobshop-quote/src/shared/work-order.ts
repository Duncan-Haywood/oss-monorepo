// Work order numbers (ROADMAP, the traveler entry's "Not done: a saved work order number"). A won
// quote becomes a job the floor knows by one number: on the traveler, the packing slip, shop load
// and the operation page a traveler's QR code opens. The shop types its own (the next one in its
// ERP or on its whiteboard), or the app gives the next after the shop's highest all-digit number,
// starting at 1001, with any leading zeros kept ("0099" is followed by "0100"). Pure; the worker
// assigns it (services/quotes/work-order.ts) and a unique index keeps one job per number.
//
// A shop can set its own series (shop settings, ROADMAP "work-order-prefix"): a prefix written in
// front of the count ("WO-", "26-") and the number to count from ("5000", "0001"). The next number is
// then the prefix and one more than the highest number the shop has with that prefix and only
// digits after it, or the number to count from when that is higher (a new year's series, or a jump
// past the numbers an old system used). Numbers with another prefix, or typed with letters after
// the prefix, do not move the count.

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

/**
 * The longest prefix a shop can set: it and the number after the highest counted one (up to one
 * digit longer than counted) still fit in one work order.
 */
export const MAX_WORK_ORDER_PREFIX_LENGTH = MAX_WORK_ORDER_LENGTH - MAX_COUNTED_DIGITS - 1;

/** A shop's work order series (shop settings); null fields keep the default (no prefix, from 1001). */
export interface WorkOrderSeries {
  prefix: string | null;
  /** All digits, leading zeros kept ("0001" counts 0001, 0002, ...). */
  start: string | null;
}

export const DEFAULT_SERIES: WorkOrderSeries = { prefix: null, start: null };

const PREFIX_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ._/#-]*$/;

/**
 * The number after `highest` (the digits after the series' prefix on the shop's highest counted
 * work order, or null when it has none), keeping its width, with the prefix in front. A set start
 * wins when it is higher, and gives its width when it is wider.
 */
export function nextWorkOrder(
  highest: string | null,
  series: WorkOrderSeries = DEFAULT_SERIES,
): string {
  const prefix = series.prefix ?? "";
  const counted =
    highest !== null && /^\d+$/.test(highest) && highest.length <= MAX_COUNTED_DIGITS
      ? highest
      : null;
  const start = series.start;
  if (counted === null) return prefix + (start ?? String(FIRST_WORK_ORDER));
  const after = String(Number(counted) + 1).padStart(counted.length, "0");
  if (start !== null && Number(start) > Number(after)) return prefix + start;
  return prefix + after.padStart(start?.length ?? 0, "0");
}

/** Why a prefix is refused, or null when it is fine (after normalizeWorkOrder). */
export function workOrderPrefixError(s: string): string | null {
  if (s.length > MAX_WORK_ORDER_PREFIX_LENGTH) {
    return `A work order prefix is at most ${MAX_WORK_ORDER_PREFIX_LENGTH} characters`;
  }
  if (!PREFIX_PATTERN.test(s)) {
    return "A work order prefix starts with a letter or digit, then letters, digits, spaces, dots, dashes, slashes, # or _";
  }
  return null;
}

/** Settings field: the prefix; blank is none. Trailing spaces are kept out ("WO " reads "WO"). */
export const workOrderPrefixInput = z
  .string()
  .nullable()
  .transform((v, c) => {
    const s = normalizeWorkOrder(v);
    if (s === null) return null;
    const err = workOrderPrefixError(s);
    if (err) {
      c.addIssue({ code: "custom", message: err });
      return z.NEVER;
    }
    return s;
  });

/** Settings field: the number to count from, digits only; blank is the default (1001). */
export const workOrderStartInput = z
  .string()
  .nullable()
  .transform((v, c) => {
    const s = (v ?? "").trim();
    if (s === "") return null;
    if (!/^\d+$/.test(s) || s.length > MAX_COUNTED_DIGITS) {
      c.addIssue({
        code: "custom",
        message: `The work order to count from is digits only, at most ${MAX_COUNTED_DIGITS} of them`,
      });
      return z.NEVER;
    }
    return s;
  });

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
