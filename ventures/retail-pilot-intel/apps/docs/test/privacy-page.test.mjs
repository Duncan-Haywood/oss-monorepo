// Guards the privacy page's Italian workplace-camera section (quality audits
// 2026-11-19 and 2026-11-28: art. 4 of the Statuto dei Lavoratori was missing,
// though a door camera that can see staff needs a union agreement or the
// labour inspectorate's authorisation before it is switched on).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const page = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", "src", "pages", "PrivacyPage.tsx"),
  "utf8",
);

test("privacy page names Statuto dei Lavoratori art. 4 and both routes to lawful installation", () => {
  assert.match(page, /Statuto\s+dei Lavoratori, art\. 4/);
  assert.match(page, /RSU or RSA/);
  assert.match(page, /Ispettorato Nazionale del Lavoro/);
  assert.match(page, /before the camera is switched\s+on/);
});
