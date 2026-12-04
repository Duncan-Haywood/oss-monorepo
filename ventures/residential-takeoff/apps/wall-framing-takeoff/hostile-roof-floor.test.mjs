import { test } from "node:test";
import assert from "node:assert/strict";
import { samplePlan } from "./engine.mjs";
import { validateRoof, sampleRoof } from "./roof.mjs";
import { validateFloor, sampleFloor } from "./floor.mjs";

const plan = () => samplePlan();

test("roof: numeric fields typed as text are refused (a string overhang once concatenated and hung the layout)", () => {
  for (const k of ["width", "length", "pitch", "overhang", "gableOverhang", "spacing"]) {
    const errs = validateRoof({ ...sampleRoof(), [k]: "10" }, plan());
    assert.ok(errs.some((e) => e.includes(k) && e.includes("number")), k);
  }
});

test("roof: rafter spacing under 4 in is refused", () => {
  assert.ok(validateRoof({ ...sampleRoof(), spacing: 1e-9 }, plan()).length > 0);
});

test("floor: joist spacing must be a number of at least 4 in (1e-9 threw Invalid array length)", () => {
  for (const v of [1e-9, "16", 3, null]) assert.ok(validateFloor({ ...sampleFloor(), spacing: v }, plan()).length > 0, String(v));
  assert.deepEqual(validateFloor(sampleFloor(), plan()), []);
});

test("floor: blockingRows must be a whole number 0 to 20 (1e12 hung the layout)", () => {
  for (const v of [1e12, -1, 1.5, "2"]) assert.ok(validateFloor({ ...sampleFloor(), blockingRows: v }, plan()).some((e) => e.includes("blockingRows")), String(v));
  assert.deepEqual(validateFloor({ ...sampleFloor(), blockingRows: 2 }, plan()), []);
});

test("roof: a cross wing's numeric fields typed as text are refused (red team 2026-12-04: a text width and projection passed and listed 2980 valley jacks, not 10)", () => {
  const good = { width: 144, projection: 240 };
  assert.deepEqual(validateRoof({ ...sampleRoof(), wing: good }, plan()), []);
  for (const k of ["width", "projection", "pitch", "at"]) {
    for (const which of ["wing", "wing2"]) {
      const wings = which === "wing" ? { wing: { ...good, [k]: "144" } }
        : { wing: { ...good, at: 120 }, wing2: { ...good, at: 120, side: "left", [k]: "144" } };
      const errs = validateRoof({ ...sampleRoof(), ...wings }, plan());
      assert.ok(errs.some((e) => e.includes(`${which}.${k}`) && e.includes("number")), `${which}.${k}: ${errs.join(" | ")}`);
    }
  }
  for (const bad of [5, "wing", [good]]) {
    assert.ok(validateRoof({ ...sampleRoof(), wing: bad }, plan()).some((e) => /wing.*object/i.test(e)), JSON.stringify(bad));
  }
});

test("roof: length is held to 4 ft to 200 ft at both ends (red team 2026-12-04: the upper bound had no test)", () => {
  const has = (r) => validateRoof(r, plan()).some((e) => e.startsWith("Roof length"));
  assert.equal(has({ ...sampleRoof(), length: 2400 }), false);
  assert.equal(has({ ...sampleRoof(), length: 2401 }), true);
  assert.equal(has({ ...sampleRoof(), length: 48 }), false);
  assert.equal(has({ ...sampleRoof(), length: 47 }), true);
});
