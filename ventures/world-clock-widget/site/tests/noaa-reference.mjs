// An independent sunrise/sunset reference for the tests: the NOAA Global
// Monitoring Laboratory solar calculator equations (after Meeus, Astronomical
// Algorithms, 2nd ed.), which share no code or method with the Almanac for
// Computers algorithm in solar.mjs. Times are for the sun's upper limb at the
// standard 90.833 degree zenith, iterated so the solar position is taken at
// the event itself. Test-only: nothing on the page imports this file.

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

function solarAt(ms) {
  const jd = ms / 86400000 + 2440587.5;
  const t = (jd - 2451545) / 36525;
  const l0 = (((280.46646 + t * (36000.76983 + t * 0.0003032)) % 360) + 360) % 360;
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c =
    Math.sin(rad(m)) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(rad(2 * m)) * (0.019993 - 0.000101 * t) +
    Math.sin(rad(3 * m)) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const lambda = l0 + c - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(rad(omega));
  const declination = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda))));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const eqTime =
    4 *
    deg(
      y * Math.sin(2 * rad(l0)) -
        2 * e * Math.sin(rad(m)) +
        4 * e * y * Math.sin(rad(m)) * Math.cos(2 * rad(l0)) -
        0.5 * y * y * Math.sin(4 * rad(l0)) -
        1.25 * e * e * Math.sin(2 * rad(m)),
    );
  return { declination, eqTime };
}

/** Sunrise or sunset nearest `approxMs` (a UTC instant), or null when the sun
 * neither rises nor sets that day. */
export function noaaEvent(event, approxMs, latitude, longitude) {
  let ms = approxMs;
  for (let i = 0; i < 5; i += 1) {
    const { declination, eqTime } = solarAt(ms);
    const cosH =
      Math.cos(rad(90.833)) / (Math.cos(rad(latitude)) * Math.cos(rad(declination))) -
      Math.tan(rad(latitude)) * Math.tan(rad(declination));
    if (cosH < -1 || cosH > 1) return null;
    const h = deg(Math.acos(cosH));
    const noonMinutes = 720 - 4 * longitude - eqTime;
    const eventMinutes = event === "sunrise" ? noonMinutes - 4 * h : noonMinutes + 4 * h;
    const dayStart = Math.floor(ms / 86400000) * 86400000;
    let next = dayStart + eventMinutes * 60000;
    // Keep the event on the day nearest the current estimate.
    while (next - ms > 43200000) next -= 86400000;
    while (ms - next > 43200000) next += 86400000;
    if (Math.abs(next - ms) < 1000) return new Date(next);
    ms = next;
  }
  return new Date(ms);
}
