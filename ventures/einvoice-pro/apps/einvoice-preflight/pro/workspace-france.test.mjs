// The convert screen's France helpers (2026-11-30, port-generate-creator). Proprietary (see ../LICENSE, part 2).
import assert from "node:assert/strict";
import { test } from "node:test";
import { FR_REQUIRED_NOTES } from "../generate.mjs";
import { FR_NOTE_DEFAULTS, convertRows, draftForBuild, withProfileDefaults } from "./web/workspace-lib.mjs";

test("the screen's default notes are the creator's", () => {
  assert.deepEqual({ ...FR_NOTE_DEFAULTS }, FR_REQUIRED_NOTES);
});

test("the France rows show only under the France profile; the SIREN rows always", () => {
  const groups = (profile) => convertRows({ draft: {}, profile }).map((g) => g.group);
  assert.ok(groups("france").includes("france"));
  assert.ok(!groups("en16931").includes("france"));
  const paths = convertRows({ draft: {}, profile: "xrechnung" }).flatMap((g) => g.rows.map((r) => r.path));
  assert.ok(paths.includes("seller.legal_id") && paths.includes("buyer.legal_id"));
});

test("withProfileDefaults pre-fills the notes under France only, keeping a note the PDF carried and a typed one", () => {
  assert.deepEqual(withProfileDefaults({ number: "1" }, "en16931"), { number: "1" });
  const d = withProfileDefaults({ notes: [{ subject: "pmd", text: "Taux légal" }], note_AAB: "Escompte 2 % à 10 jours" }, "france");
  assert.equal(d.note_PMD, "Taux légal");
  assert.equal(d.note_PMT, FR_NOTE_DEFAULTS.PMT);
  assert.equal(d.note_AAB, "Escompte 2 % à 10 jours");
});

test("draftForBuild folds the rows into coded notes under France and drops them elsewhere", () => {
  const screen = { billing_mode: "S1", notes: [{ subject: "REG", text: "RCS Lyon" }, { subject: "PMD", text: "old" }], note_PMD: "new", note_PMT: "40 €", note_AAB: "  " };
  const fr = draftForBuild(screen, "france");
  assert.deepEqual(fr.notes, [{ subject: "REG", text: "RCS Lyon" }, { subject: "PMD", text: "new" }, { subject: "PMT", text: "40 €" }]);
  assert.equal(fr.billing_mode, "S1");
  assert.ok(!Object.keys(fr).some((k) => k.startsWith("note_")));
  const de = draftForBuild(screen, "xrechnung");
  assert.equal(de.billing_mode, undefined);
  assert.deepEqual(de.notes, screen.notes);
  assert.ok(!Object.keys(de).some((k) => k.startsWith("note_")));
  assert.equal(screen.note_PMD, "new", "the screen's draft is not changed");
});
