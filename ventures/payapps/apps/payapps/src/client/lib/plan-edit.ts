// Edits a takeoff plan kept on an estimate inside the suite, instead of re-saving it from the takeoff
// page and choosing the file again: the walls' lengths, their windows and doors (moved, resized,
// added, removed), walls added or removed, the stud spacing and the stud length. These are what a
// change order on a house usually moves. Everything else in the plan (roof, floor, siding, headers,
// stock, prices) is carried through untouched; the raw JSON stays editable for the rest.
//
// The form holds what the person typed ("44'", "44' 6\"", "534"); `applyPlanForm` writes inches
// only where a value moved, so an untouched "12' 6\"" string in the file stays as it was, and lists
// each change in words for the change order's description.
// @ts-expect-error TS7016: engine.mjs is plain JavaScript; an engine.d.mts beside it would hide its
// other exports from the copied modules that import it under @ts-check (venture typecheck, 2026-12-02).
import * as engine from "../vendor/takeoff/engine.mjs";

const { formatLength, parseLength } = engine as {
  /** "12' 6\"", "150", "3.2 m" to inches; NaN when it is not a length. */
  parseLength: (text: string | number) => number;
  /** Inches as feet-inches to the nearest 1/16: 150.5 -> 12' 6-1/2". */
  formatLength: (inches: number) => string;
};

export interface FormOpening {
  /** Index in the source wall's openings; undefined for an opening added here. */
  src?: number;
  kind: "window" | "door";
  label: string;
  offset: string;
  width: string;
  height: string;
}
export interface FormWall {
  /** Index in the source plan's walls; undefined for a wall added here. */
  src?: number;
  id: string;
  length: string;
  openings: FormOpening[];
}
export interface PlanForm {
  studSpacing: string;
  studLength: string;
  walls: FormWall[];
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);

/** A plan value as the form shows it: feet-inches for a number, the file's own text for a string. */
const shown = (v: unknown): string =>
  typeof v === "number" && Number.isFinite(v) ? formatLength(v) : typeof v === "string" ? v : "";
const inches = (v: unknown): number =>
  typeof v === "number" ? v : typeof v === "string" ? parseLength(v) : Number.NaN;
const same = (a: number, b: number) => Math.abs(a - b) < 1 / 32;

/** The form for a plan's JSON text, or why it cannot be edited here. */
export function planForm(
  text: string,
): { ok: true; form: PlanForm } | { ok: false; error: string } {
  let plan: unknown;
  try {
    plan = JSON.parse(text);
  } catch {
    return { ok: false, error: "The kept plan is not JSON." };
  }
  if (!isObj(plan) || !Array.isArray(plan.walls))
    return { ok: false, error: 'The kept plan has no "walls" list.' };
  return {
    ok: true,
    form: {
      // the engine's defaults when the plan leaves them out (engine.mjs samplePlan)
      studSpacing: shown(plan.studSpacing ?? 16),
      studLength: shown(plan.studLength ?? 92.625),
      walls: plan.walls.map((w, i) => {
        const wall = isObj(w) ? w : {};
        const ops = Array.isArray(wall.openings) ? wall.openings : [];
        return {
          src: i,
          id: typeof wall.id === "string" ? wall.id : `Wall ${i + 1}`,
          length: shown(wall.length),
          openings: ops.map((o, j) => {
            const op = isObj(o) ? o : {};
            return {
              src: j,
              kind: op.kind === "door" ? "door" : "window",
              label: typeof op.label === "string" ? op.label : "",
              offset: shown(op.offset),
              width: shown(op.width),
              height: shown(op.height),
            };
          }),
        };
      }),
    },
  };
}

/** A new window for the form: 36" x 48" at the wall's start, for the person to place. */
export const newOpening = (kind: "window" | "door" = "window"): FormOpening => ({
  kind,
  label: "",
  offset: `2'`,
  width: `36"`,
  height: kind === "door" ? `82-1/2"` : `48"`,
});

const openingName = (o: { kind: string; label?: unknown }) =>
  `${o.kind}${typeof o.label === "string" && o.label ? ` "${o.label}"` : ""}`;
const ft = (n: number) => formatLength(n);

export type PlanEditResult =
  | { ok: true; text: string; changes: string[] }
  | { ok: false; errors: string[] };

/**
 * The plan's JSON text with the form's edits written in, and each change in words. Refuses a length
 * that does not read (with the wall and field named), an empty or repeated wall name, and a wall
 * with no length. The takeoff itself checks the rest (an opening past the wall's end, and so on)
 * when the edited plan is re-run.
 */
export function applyPlanForm(text: string, form: PlanForm): PlanEditResult {
  const plan = JSON.parse(text) as Json;
  const srcWalls = (plan.walls as unknown[]).map((w) => (isObj(w) ? w : {}));
  const errors: string[] = [];
  const changes: string[] = [];
  const read = (v: string, what: string, min: number): number => {
    const n = parseLength(v.trim());
    if (!v.trim() || !Number.isFinite(n)) errors.push(`${what}: "${v}" is not a length.`);
    else if (n < min) errors.push(`${what}: ${ft(n)} is too small.`);
    return n;
  };
  // A new opening needs a header the takeoff knows (unless the plan sizes them from a header
  // table): it takes the header of the plan's narrowest opening at least as wide, else the widest.
  const allOps = srcWalls
    .flatMap((w) => (Array.isArray(w.openings) ? w.openings : []))
    .filter(isObj)
    .filter((o) => typeof o.header === "string" && Number.isFinite(inches(o.width)))
    .sort((a, b) => inches(a.width) - inches(b.width));
  const headerFor = (width: number): Json | null => {
    if (Array.isArray(plan.headerTable) || !allOps.length) return null;
    const o = allOps.find((x) => inches(x.width) >= width - 1 / 32) ?? allOps[allOps.length - 1];
    return o
      ? { header: o.header, ...(o.headerPlies !== undefined && { headerPlies: o.headerPlies }) }
      : null;
  };

  const out: Json = { ...plan };
  const top: [keyof PlanForm & string, string, number, number][] = [
    ["studSpacing", "Stud spacing", 8, 16],
    ["studLength", "Stud length", 24, 92.625],
  ];
  for (const [key, label, min, dflt] of top) {
    const v = form[key] as string;
    const n = read(v, label, min);
    const was = key in plan ? inches(plan[key]) : dflt;
    if (Number.isFinite(n) && !(Number.isFinite(was) && same(n, was))) {
      out[key] = n;
      changes.push(`${label} ${Number.isFinite(was) ? ft(was) : shown(plan[key])} to ${ft(n)}`);
    }
  }

  const ids = new Set<string>();
  const walls: Json[] = [];
  for (const fw of form.walls) {
    const id = fw.id.trim();
    if (!id) errors.push("A wall has no name.");
    else if (ids.has(id)) errors.push(`Two walls are named "${id}".`);
    ids.add(id);
    const name = id || "A wall";
    const src = fw.src === undefined ? undefined : srcWalls[fw.src];
    // a new wall takes the first wall's stud and plate so it frames like the house's other walls
    const like = srcWalls[0] ?? {};
    const w: Json = src
      ? { ...src }
      : {
          ...(like.stud !== undefined && { stud: like.stud }),
          tees: [],
          openings: [],
        };
    const lengthIn = read(fw.length, `${name}, length`, 12);
    if (src) {
      if (src.id !== id && id) {
        changes.push(`${String(src.id ?? "Wall")} renamed ${id}`);
      }
      const was = inches(src.length);
      if (Number.isFinite(lengthIn) && !(Number.isFinite(was) && same(lengthIn, was))) {
        w.length = lengthIn;
        changes.push(
          `${name} wall ${Number.isFinite(was) ? ft(was) : shown(src.length)} to ${ft(lengthIn)}`,
        );
      }
    } else if (Number.isFinite(lengthIn)) {
      w.length = lengthIn;
      changes.push(`${name} wall added, ${ft(lengthIn)}`);
    }
    w.id = id;

    const srcOps =
      src && Array.isArray(src.openings) ? src.openings.map((o) => (isObj(o) ? o : {})) : [];
    const kept = new Set<number>();
    const ops: Json[] = [];
    for (const fo of fw.openings) {
      const so = fo.src === undefined ? undefined : srcOps[fo.src];
      const what = `${name}, ${openingName({ kind: fo.kind, label: fo.label.trim() })}`;
      const nums = {
        offset: read(fo.offset, `${what} offset`, 0),
        width: read(fo.width, `${what} width`, 1),
        height: read(fo.height, `${what} height`, 1),
      };
      if (so && fo.src !== undefined) {
        kept.add(fo.src);
        const o: Json = { ...so };
        const moved: string[] = [];
        for (const k of ["offset", "width", "height"] as const) {
          const was = inches(so[k]);
          if (Number.isFinite(nums[k]) && !(Number.isFinite(was) && same(nums[k], was))) {
            o[k] = nums[k];
            moved.push(`${k} ${Number.isFinite(was) ? ft(was) : shown(so[k])} to ${ft(nums[k])}`);
          }
        }
        if (fo.kind !== so.kind) {
          o.kind = fo.kind;
          moved.push(`now a ${fo.kind}`);
        }
        if (fo.label.trim() !== (typeof so.label === "string" ? so.label : "")) {
          if (fo.label.trim()) o.label = fo.label.trim();
          else delete o.label;
        }
        if (moved.length)
          changes.push(`${name}: ${openingName(so as { kind: string })} ${moved.join(", ")}`);
        ops.push(o);
      } else {
        const h = Number.isFinite(nums.width) ? headerFor(nums.width) : null;
        const o: Json = {
          kind: fo.kind,
          ...(fo.label.trim() && { label: fo.label.trim() }),
          ...nums,
          ...h,
        };
        changes.push(
          `${name}: ${openingName(o as { kind: string })} added, ${ft(nums.width)} x ${ft(nums.height)} at ${ft(nums.offset)}${h ? ` (${String(h.header)} header)` : ""}`,
        );
        ops.push(o);
      }
    }
    srcOps.forEach((so, j) => {
      if (!kept.has(j)) changes.push(`${name}: ${openingName(so as { kind: string })} removed`);
    });
    w.openings = ops;
    walls.push(w);
  }
  const keptWalls = new Set(form.walls.map((w) => w.src).filter((i) => i !== undefined));
  srcWalls.forEach((sw, i) => {
    if (!keptWalls.has(i)) changes.push(`${String(sw.id ?? `Wall ${i + 1}`)} wall removed`);
  });
  if (!form.walls.length) errors.push("The plan needs at least one wall.");
  if (errors.length) return { ok: false, errors };
  out.walls = walls;
  return { ok: true, text: JSON.stringify(out, null, 2), changes };
}
