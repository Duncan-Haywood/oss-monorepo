// When the offline shell's service worker registers (lib/pwa.ts `registerAppWorker`): once per
// page, after load, and never in a browser without service workers. Layout calls it only for a
// signed-in user, so the sign-in page no longer downloads the whole build
// (docs/history/payapps-sw-after-sign-in-perf-2026-12-01.md).
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { registerAppWorker, resetAppWorkerForTests } from "./pwa";

function fakes(readyState: DocumentReadyState) {
  const registered: string[] = [];
  const listeners: Array<{ type: string; fn: () => void }> = [];
  const nav = {
    serviceWorker: {
      register: (url: string) => {
        registered.push(url);
        return Promise.resolve({});
      },
    },
  } as unknown as Pick<Navigator, "serviceWorker">;
  const win = {
    document: { readyState },
    addEventListener: (type: string, fn: () => void) => listeners.push({ type, fn }),
  } as unknown as Pick<Window, "addEventListener"> & { document: Pick<Document, "readyState"> };
  return { nav, win, registered, listeners };
}

describe("registerAppWorker", () => {
  beforeEach(() => resetAppWorkerForTests());

  it("registers /sw.js at once when the page has loaded", () => {
    const f = fakes("complete");
    expect(registerAppWorker(f.nav, f.win)).toBe(true);
    expect(f.registered).toEqual(["/sw.js"]);
  });

  it("waits for load when the page is still loading", () => {
    const f = fakes("interactive");
    registerAppWorker(f.nav, f.win);
    expect(f.registered).toEqual([]);
    expect(f.listeners.map((l) => l.type)).toEqual(["load"]);
    f.listeners[0]?.fn();
    expect(f.registered).toEqual(["/sw.js"]);
  });

  it("registers once per page, however often it is called", () => {
    const f = fakes("complete");
    registerAppWorker(f.nav, f.win);
    expect(registerAppWorker(f.nav, f.win)).toBe(false);
    expect(f.registered).toEqual(["/sw.js"]);
  });

  it("does nothing in a browser without service workers", () => {
    const f = fakes("complete");
    expect(registerAppWorker({} as Pick<Navigator, "serviceWorker">, f.win)).toBe(false);
    expect(registerAppWorker(f.nav, f.win)).toBe(true);
  });

  it("is not called from main.tsx, only from the layout once someone is signed in", () => {
    const main = readFileSync(new URL("../main.tsx", import.meta.url), "utf8");
    expect(main).not.toMatch(/serviceWorker\.register|registerAppWorker\(/);
    const layout = readFileSync(new URL("../components/layout.tsx", import.meta.url), "utf8");
    expect(layout).toMatch(/if \(signedInId && import\.meta\.env\.PROD\) registerAppWorker\(\);/);
  });
});
