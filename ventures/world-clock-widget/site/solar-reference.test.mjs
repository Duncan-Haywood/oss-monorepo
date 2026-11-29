// solar.mjs checked against an algorithm its author did not write: the NOAA
// solar calculator equations in tests/noaa-reference.mjs (not deployed) (quality audit 2026-11-09,
// ventures/world-clock-widget, defects 1 and 2). Before this file the only
// reference test allowed 20 minutes either way, so a zenith of 90.33 in place
// of 90.83 (a 2 to 13 minute error) passed every test.
import { test } from "node:test";
import assert from "node:assert/strict";

import { CITIES, daylightMinutes, isDaylight, solarEvent } from "./solar.mjs";
import { noaaEvent } from "./tests/noaa-reference.mjs";

// The 15th of every month plus both solstices, at midday UTC.
const DATES = [
  ...Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, i, 15, 12))),
  new Date(Date.UTC(2026, 5, 21, 12)),
  new Date(Date.UTC(2026, 11, 21, 12)),
];

// Measured on 2026-11-29 over these dates and the 40 catalogue cities: at most
// 1.01 min apart below 60 degrees latitude and 1.62 min at Reykjavik (64.1 N),
// where the Almanac's coarser solar position matters most. The README's claim
// is "roughly a minute outside the polar circles"; the bounds sit just above
// what was measured, and the zenith mutant moves them to 5.45 and 13.1 min.
const toleranceMinutes = (city) => (Math.abs(city.latitude) < 60 ? 1.5 : 2.5);

test("every city's sunrise and sunset agree with the NOAA equations to within the stated accuracy", () => {
  const misses = [];
  for (const city of CITIES) {
    for (const date of DATES) {
      for (const event of ["sunrise", "sunset"]) {
        const ours = solarEvent(event, city, date);
        assert.ok(ours, `${city.id} ${event} ${date.toISOString()} should exist`);
        const ref = noaaEvent(event, ours.getTime(), city.latitude, city.longitude);
        const minutes = Math.abs(ours - ref) / 60000;
        if (minutes > toleranceMinutes(city)) {
          misses.push(`${city.id} ${event} ${date.toISOString().slice(0, 10)}: ${minutes.toFixed(2)} min`);
        }
      }
    }
  }
  assert.deepEqual(misses, []);
});

test("daylight length agrees with NOAA for every city at both solstices, Reykjavik's midnight sunset included", () => {
  // The equinox-only invariant test elsewhere skips the case where sunset falls
  // after local midnight; this one checks daylight where that happens.
  for (const city of CITIES) {
    for (const date of [new Date(Date.UTC(2026, 5, 21, 12)), new Date(Date.UTC(2026, 11, 21, 12))]) {
      const sunrise = noaaEvent("sunrise", solarEvent("sunrise", city, date).getTime(), city.latitude, city.longitude);
      // The sunset that ends that sunrise's day: the nearest one to sunrise + 12 h.
      const sunset = noaaEvent("sunset", sunrise.getTime() + 12 * 3600000, city.latitude, city.longitude);
      const refMinutes = (sunset - sunrise) / 60000;
      const ours = daylightMinutes(city, date);
      assert.ok(ours > 0 && ours <= 1440, `${city.id}: daylight ${ours}`);
      assert.ok(
        Math.abs(ours - refMinutes) <= 2 * toleranceMinutes(city) + 1,
        `${city.id} ${date.toISOString().slice(0, 10)}: ${ours} min vs NOAA ${refMinutes.toFixed(1)}`,
      );
    }
  }
});

test("Reykjavik at the June solstice is dark only between its after-midnight sunset and its sunrise", () => {
  const city = CITIES.find((c) => c.id === "reykjavik");
  const day = new Date(Date.UTC(2026, 5, 21, 12));
  const sunset = solarEvent("sunset", city, day); // ~00:04 local (UTC+0)
  const sunrise = solarEvent("sunrise", city, day); // ~02:55
  assert.ok(sunset < sunrise);
  const minute = 60000;
  assert.equal(isDaylight(city, new Date(sunset.getTime() - minute)), true);
  assert.equal(isDaylight(city, new Date(sunset.getTime() + minute)), false);
  assert.equal(isDaylight(city, new Date(sunrise.getTime() - minute)), false);
  assert.equal(isDaylight(city, new Date(sunrise.getTime() + minute)), true);
  assert.equal(isDaylight(city, new Date(Date.UTC(2026, 5, 21, 23, 30))), true);
});
