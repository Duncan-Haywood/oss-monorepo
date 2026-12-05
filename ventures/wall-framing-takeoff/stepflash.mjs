// @ts-check
// Step flashing pieces along a wall that a sloped shingle roof runs up: a lower roof's rake
// against a taller wall, a dormer's cheek walls, the sides of a chimney.
//
// One piece goes in under each shingle course the wall crosses. The run is measured along the
// slope (the plan run x sqrt(1 + (pitch/12)^2)), and the courses are the shingle's exposure
// apart. Where the courses fall against the run matters:
//   - a run that starts at the eave (a lower roof against a sidewall) starts on a course line,
//     so it crosses ceil(slope / exposure) courses; with `starter` one more piece goes over the
//     starter course at the eave (a typed choice: read your shingle's instructions);
//   - a run that starts part way up the roof (a dormer cheek, a chimney side) can start anywhere
//     in a course, so it crosses ceil(slope / exposure) or one more, depending on where the
//     courses fall. The engine orders the larger number, which is always enough.
// Headwall (apron) flashing, kickout flashing, counterflashing, a chimney's cricket and the
// box or bundle a supplier sells pieces in are not counted here.

/** @param {number} pitch rise in 12 */
export const slopeFactor = (pitch) => Math.sqrt(1 + (pitch / 12) ** 2);

const EPS = 1e-9;

/**
 * Courses whose band [b - exposure, b) touches the open run (0, L), where the butt lines b sit
 * at phase + k * exposure. Phase 0 puts a butt line on the run's bottom end.
 * @param {number} L slope length, in @param {number} exposure in @param {number} [phase] in, 0 <= phase < exposure
 */
export function coursesCrossed(L, exposure, phase = 0) {
  if (!(L > EPS)) return 0;
  // the lowest band touching (0, L) ends at the first butt line above 0
  const first = phase > EPS ? phase : exposure;
  if (first >= L - EPS) return 1;
  return 1 + Math.ceil((L - first) / exposure - EPS);
}

/**
 * Pieces for one wall run.
 * @param {{ plan?: number, slope?: number, pitch?: number, exposure?: number, fromEave?: boolean, starter?: boolean }} run
 *   `plan` the run in plan (in) with `pitch`, or `slope` the run along the slope (in). `fromEave`
 *   runs start on a course line (and add the starter piece when `starter` is not false);
 *   others take the worst case over where the courses fall.
 */
export function stepFlashing(run) {
  const exposure = run.exposure ?? 5.625;
  const L = run.slope ?? (run.plan ?? 0) * slopeFactor(run.pitch ?? 0);
  if (run.fromEave) {
    const pieces = coursesCrossed(L, exposure, 0) + (run.starter === false ? 0 : 1);
    return { slope: L, pieces, min: pieces, max: pieces };
  }
  let min = Infinity, max = 0;
  for (let i = 0; i < 64; i++) {
    const n = coursesCrossed(L, exposure, (i / 64) * exposure);
    min = Math.min(min, n); max = Math.max(max, n);
  }
  return { slope: L, pieces: max, min, max };
}
