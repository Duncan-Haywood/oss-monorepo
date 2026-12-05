// src/client/vendor/takeoff/ is a copy of the residential takeoff's plan-to-material-list modules
// (scripts/sync-takeoff.mjs). This fails when the copy and the source differ, so a fix to the
// takeoff reaches the estimates page's re-run, and a hand edit to the copy is caught. The source
// tree is absent from the deploy workflow's checkout (ventures/payapps alone), so the check skips
// only there, as lien-deadline-parity.test.ts does; `payapps CI` checks out both trees.
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript script with no types
import { ENTRY, SOURCE, stale } from "../../scripts/sync-takeoff.mjs";

const inDeploy = (process.env.GITHUB_WORKFLOW ?? "").endsWith("-deploy");
const present = existsSync(`${SOURCE}/${ENTRY}`);
if (!present && !inDeploy) throw new Error(`takeoff parity: ${SOURCE}/${ENTRY} not found`);

describe.skipIf(!present)("the copied takeoff modules match their source", () => {
  it("every module planlist.mjs reaches is copied byte for byte, and nothing else", () => {
    expect(stale(), "run node apps/payapps/scripts/sync-takeoff.mjs").toEqual([]);
  });
});
