// Red team 2026-12-01: a typed roof or floor `sheet` was never checked. `sheet: { length: 0 }` (or width 0, or
// negative) looped forever cutting courses, a text size threw from the optimizer, a negative price went into the
// cost lines, and `trusses: { spacing: 0 }` filled an array until it threw. Every bad value is now refused with
// a message, quickly. The second test is the class guard: every `...Price` field a settings typedef declares is
// named in its module's validation, so a new priced field cannot ship unchecked (siding's nailBoxPrice did).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { layoutRoof, sampleRoof, validateRoof } from "./roof.mjs";
import { layoutFloor, sampleFloor, validateFloor } from "./floor.mjs";
import { samplePlan } from "./engine.mjs";

const BAD_SHEETS = [{ length: 0 }, { width: 0 }, { length: -96 }, { width: -48 }, { length: "96" }, { width: 1 }, { length: 1e6 }, { price: -5 }, { price: "abc" }, { kerf: -1 }, { clipPrice: -1 }, { edgeNailSpacing: 0 }, { fieldNailSpacing: -12 }, { nailBox: -1 }, { clips: "yes" }, [], "sheet"];

test("a bad roof or floor sheet is refused at once, never hangs or throws", () => {
  const p = samplePlan();
  for (const sheet of BAD_SHEETS) {
    const t = Date.now();
    const r = layoutRoof(/** @type {any} */ ({ ...sampleRoof(), sheet }), p);
    const f = layoutFloor(/** @type {any} */ ({ ...sampleFloor(), sheet }), p);
    assert.equal(r.ok, false, `roof ${JSON.stringify(sheet)}`);
    assert.equal(f.ok, false, `floor ${JSON.stringify(sheet)}`);
    assert.ok(validateRoof(/** @type {any} */ ({ ...sampleRoof(), sheet }), p).some((e) => /sheet/i.test(e)), `roof message ${JSON.stringify(sheet)}`);
    assert.ok(validateFloor(/** @type {any} */ ({ ...sampleFloor(), sheet }), p).some((e) => /sheet/i.test(e)), `floor message ${JSON.stringify(sheet)}`);
    assert.ok(Date.now() - t < 2000, `slow on ${JSON.stringify(sheet)}`);
  }
  // the usual sheets and the ones earlier tests type still pass
  for (const sheet of [{ width: 48, length: 96 }, { width: 48, length: 120 }, { nailBox: 0 }, { clips: true, clipPrice: 0.5 }, { edgeNailSpacing: 4, fieldNailSpacing: 8 }, { price: 0 }]) {
    assert.equal(layoutRoof({ ...sampleRoof(), sheet }, p).ok, true, `roof ${JSON.stringify(sheet)}`);
    assert.equal(layoutFloor({ ...sampleFloor(), sheet }, p).ok, true, `floor ${JSON.stringify(sheet)}`);
  }
});

test("a bad truss spacing or price is refused; floor fastener, adhesive and nail prices are checked", () => {
  const p = samplePlan();
  for (const trusses of [{ spacing: 0 }, { spacing: -24 }, { spacing: "24" }, { spacing: 24, price: -3 }, { price: "abc" }]) assert.equal(layoutRoof(/** @type {any} */ ({ ...sampleRoof(), trusses }), p).ok, false, JSON.stringify(trusses));
  assert.equal(layoutRoof({ ...sampleRoof(), trusses: { spacing: 24, price: 80 } }, p).ok, true);
  for (const k of ["fastenerPrice", "adhesivePrice", "joistNailPrice"]) for (const bad of [-1, "abc", NaN]) assert.ok(validateFloor(/** @type {any} */ ({ ...sampleFloor(), [k]: bad }), p).some((e) => e.includes(k)), `${k} ${bad}`);
  assert.deepEqual(validateFloor({ ...sampleFloor(), fastenerPrice: 40, adhesivePrice: 6, joistNailPrice: 35 }, p), []);
});

test("class guard: every ...Price field in a settings typedef is named in its module's validation", () => {
  const here = new URL(".", import.meta.url);
  const strip = (/** @type {string} */ s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
  // numfields.mjs holds the shared checks (textNumberErrors, sheetSettingErrors) every module may call
  const shared = strip(fs.readFileSync(new URL("numfields.mjs", here), "utf8"));
  const missing = [];
  for (const f of fs.readdirSync(here).filter((x) => x.endsWith(".mjs") && !x.includes(".test."))) {
    const raw = fs.readFileSync(new URL(f, here), "utf8");
    // comments name fields in backticks; only code counts as a check
    const code = strip(raw) + "\n" + shared;
    for (const td of raw.matchAll(/@typedef \{\{(.*)\}\} (\w+)/g)) {
      for (const [, k] of td[1].matchAll(/\b(\w+Price)\?: number/g)) {
        const named = new RegExp(`["'\`]${k}["'\`]`).test(code);
        const ranged = new RegExp(`\\.${k}\\b[^;\\n]{0,60}(>=|<=|<|>|isFinite)`).test(code);
        if (!named && !ranged) missing.push(`${f} ${td[2]}.${k}`);
      }
    }
  }
  assert.deepEqual(missing, [], "add each to the module's textNumberErrors list (or a range check)");
});
