// Only the happy-dom files (React components) need jest-dom's matchers and
// Testing Library's cleanup. The pure-logic files (36 of 56) run in Node and
// skip both: importing @testing-library/react loads react-dom into each of
// them, which was about a fifth of the suite's wall time.
import { afterEach } from "vitest";

if (typeof document !== "undefined") {
  await import("@testing-library/jest-dom/vitest");
  const { cleanup, configure } = await import("@testing-library/react");
  // findBy*/waitFor default to 1 s. On a cold first run with four workers a
  // mocked fetch plus a React re-render overran that once (sov-import,
  // 2026-11-25); the assertions are unchanged, they may just wait longer.
  configure({ asyncUtilTimeout: 3000 });
  // Files share one worker and its window (isolate: false). A test that navigates it (a real
  // anchor click on a download link) leaves every later file on that URL: on 2026-11-30 a
  // download test left "blob:x" and the unsubscribe page's tests, which read window.location,
  // failed the deploy. So the test that navigates fails here, by name, and the URL is put back.
  const home = window.location.href;
  afterEach(() => {
    cleanup();
    const href = window.location.href;
    if (new URL(href, home).origin !== new URL(home).origin) {
      (window as unknown as { happyDOM: { setURL(u: string): void } }).happyDOM.setURL(home);
      throw new Error(
        `This test navigated the shared window to ${href}. Stub the click, e.g. ` +
          `vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {}).`,
      );
    }
  });
}
