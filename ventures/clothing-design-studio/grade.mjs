/**
 * One grade rule for the knit-top block: neck width and across-shoulder per
 * size, read by the pattern (`pattern.mjs` bodyBlock), the spec sheet the
 * tech pack prints (`spec.mjs`) and the neckband piece. Until 2026-11-23 the
 * pattern and the spec typed these figures separately: the 2026-11-22
 * quality audit found a sample sewn from the studio's own pattern failing the
 * studio's own spec on shoulder in 5 of 6 sizes and on neck in 5 of 6.
 *
 * How the figures are made:
 *  - Size M keeps the block's drafting ratios: half neck 0.09 x body chest
 *    (18 cm neck opening on a 100 cm chest), shoulder point 0.225 x body
 *    chest + 0.1 x the fit's ease from the fold.
 *  - Other sizes move from M by a grade per cm of body chest. The old block
 *    scaled everything with the chest (neck +1.44 cm and across-shoulder
 *    +3.6 cm per 8 cm chest step, about twice a menswear chart's steps, as
 *    the audit noted). The defaults below are neck +0.64 cm (about 1/4 inch),
 *    across-shoulder +1.76 cm and armhole depth +0.96 cm per 8 cm step (the
 *    old block took armhole depth as 0.235 of each size's chest, +1.88 cm a
 *    step, about twice a common knit grade) and the sleeve's bicep girth +2 cm
 *    per step (it was 0.34 x chest, +2.72 cm; graded alone, the armhole fix
 *    would have flattened the cap as the sizes grow; both added 2026-11-25): typical knit-top grade
 *    steps written from general knowledge, NOT any factory's or standard's
 *    grade rule. A factory's grade rule replaces them (`grade` option).
 *  - Thicker garments open the neck a little (crewneck +1 cm, hoodie +3 cm,
 *    the figures the spec sheet used before), so a sweatshirt band and a
 *    hood go over the head.
 */
import { BODY_CHEST_CM } from "./fit.mjs";

/** Grade per cm of body chest (cm), the whole width, not the half. */
export const GRADE_PER_CM_CHEST = Object.freeze({ neck: 0.08, shoulder: 0.22, armhole: 0.12, bicep: 0.25 });

/**
 * The narrowest armhole the block drafts: the gap from the shoulder point to
 * the side seam at the underarm (half chest - shoulder point), cm. A judgment
 * figure for a set-in knit sleeve, not a standard's. Until 2026-11-29 it was
 * 4 cm and capped each size alone, so at regular and slim fit XS and S stopped
 * at the floor and the across-shoulder steps into M ran 4.0 and 3.4 cm against
 * 1.76 cm above it (2026-11-28 re-audit, defect 0). Now the whole run grades
 * the shoulder evenly, steepened just enough for the smallest size to keep this
 * width (neckAndShoulder below). 3.25 cm is the narrowest at which every
 * garment, fit and size drafts simple (non-crossing) pieces: at 3 cm the
 * armhole's seam allowance folds over itself at XS.
 */
export const ARMHOLE_MIN_WIDTH_CM = 3.25;

/**
 * The steepest shoulder grade the run is raised to (cm across per cm of body
 * chest): 3.2 cm per 8 cm step, about 40% of the chest step, the steep end of
 * common knit grades (general knowledge, not a standard). Past it the run keeps
 * this grade and narrows every size's shoulder by the same amount instead, so
 * the steps stay even.
 */
export const SHOULDER_GRADE_MAX = 0.4;

/** Extra neck opening width by garment at every size (cm). */
export const NECK_EXTRA_CM = Object.freeze({ tee: 0, longsleeve: 0, crewneck: 1, hoodie: 3 });

/** Neckband: finished width (cm, folded) and length as a share of the neck seam it is stretched onto. */
export const NECKBAND = Object.freeze({ widthCm: { tee: 2, longsleeve: 2, crewneck: 2.5 }, ratio: 0.85 });

/**
 * Validate a grade override; returns the merged rule or throws.
 * @param {{neck?:number, shoulder?:number, armhole?:number, bicep?:number}} [over] cm of neck width / across shoulder / armhole depth / bicep girth per cm of body chest
 */
export function gradeRule(over = {}) {
  const r = { ...GRADE_PER_CM_CHEST };
  for (const [k, v] of Object.entries(over || {})) {
    if (!(k in r)) throw new Error(`Unknown grade "${k}" (neck, shoulder, armhole or bicep).`);
    if (!(typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 0.6)) throw new Error(`Grade for ${k} must be 0 to 0.6 cm per cm of chest.`);
    r[k] = v;
  }
  return r;
}

/** Body chest of the size the grade starts from (the chart's M, else its middle size). */
export function anchorChest(sizeChart = BODY_CHEST_CM) {
  if (sizeChart.M > 0) return sizeChart.M;
  const v = Object.values(sizeChart).filter(x => x > 0).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 100;
}

/**
 * Neck and shoulder for one size.
 * @param {{bodyChest:number, chest:number}} g one size from fit.mjs garmentMeasurements
 * @returns {{halfNeckCm:number, neckWidthCm:number, shoulderPointCm:number, acrossShoulderCm:number, armholeDepthCm:number, flatBicepCm:number, shoulderGradePerCm:number, shoulderGradeRaised:boolean, shoulderNarrowedCm:number}}
 *   flatBicepCm is the sleeve's bicep laid flat (M keeps 0.17 x body chest + 0.1 x ease)
 *   armholeDepthCm is measured down from the high point (M keeps 0.235 x body chest + 0.1 x ease)
 *   shoulderPointCm is from the fold. With the typical grade (no `shoulder` in `grade`), the shoulder grade
 *   for the whole run is raised to the least even step that leaves the run's smallest size an armhole
 *   ARMHOLE_MIN_WIDTH_CM wide (shoulderGradePerCm, shoulderGradeRaised), at most SHOULDER_GRADE_MAX; past
 *   that every size's across shoulder is narrowed by the same shoulderNarrowedCm. A factory's own shoulder grade is
 *   kept as given; pattern.mjs then caps any size that runs out of room at the half chest - the floor.
 */
export function neckAndShoulder(g, { garment = "tee", sizeChart = BODY_CHEST_CM, grade } = {}) {
  const r = gradeRule(grade);
  const m = anchorChest(sizeChart), d = g.bodyChest - m, ease = g.chest - g.bodyChest;
  const halfNeckCm = 0.09 * m + (NECK_EXTRA_CM[garment] ?? 0) / 2 + (r.neck / 2) * d;
  const sp0 = 0.225 * m + 0.1 * ease;
  let shoulder = r.shoulder, shift = 0;
  if (!(grade && "shoulder" in grade)) {
    const smallest = Math.min(...Object.values(sizeChart).filter(x => x > 0));
    if (smallest < m) {
      // half chest of the smallest size, as fit.mjs rounds it (flat width to 0.1 cm, halved)
      const q0 = Math.round((smallest + ease) / 2 * 10) / 10 / 2;
      const room = q0 - ARMHOLE_MIN_WIDTH_CM;              // furthest the smallest size's shoulder point may sit from the fold
      const need = 2 * (sp0 - room) / (m - smallest);
      if (need > shoulder) shoulder = Math.min(SHOULDER_GRADE_MAX, Math.ceil(need * 1e4) / 1e4);
      shift = Math.max(0, sp0 - (shoulder / 2) * (m - smallest) - room);
    }
  }
  const shoulderPointCm = sp0 - shift + (shoulder / 2) * d;
  const armholeDepthCm = 0.235 * m + 0.1 * ease + r.armhole * d;
  const flatBicepCm = 0.17 * m + 0.1 * ease + (r.bicep / 2) * d; // laid flat: half the girth
  return { halfNeckCm, neckWidthCm: 2 * halfNeckCm, shoulderPointCm, acrossShoulderCm: 2 * shoulderPointCm, armholeDepthCm, flatBicepCm,
    shoulderGradePerCm: shoulder, shoulderGradeRaised: shoulder > r.shoulder + 1e-12, shoulderNarrowedCm: 2 * shift };
}
