# PayApps: the service worker waits for sign-in (perf, 2026-12-01)

Item 1 of the "not changed" list in `payapps-project-page-perf-2026-11-30.md`: the service worker
registered on every page load, sign-in page included, and its install precaches every script,
style and icon of the build. A visitor who came to look at the sign-up page downloaded the whole
app in the background while signing up.

## Reading (before)

`pnpm build` in `ventures/payapps/apps/payapps` on main at `ac2819129`; a small Node server served
`dist/client` (any unknown path: `index.html`), answered `/api/me` with 401 (signed out) or a
signed-in user, and recorded every request it served with the gzip -9 size of its body, so the
service worker's own fetches are counted. Chromium (Playwright) opened `/`, waited for `load`
plus 6 s, and read `navigator.serviceWorker.getRegistration()`. The script is in the run record's
notes; it is a few dozen lines and was not committed.

| build  | visitor    | requests | bytes (gz) | worker registered |
|--------|------------|---------:|-----------:|-------------------|
| before | signed out |       83 |    706,594 | yes               |
| before | signed in  |       84 |    706,712 | yes               |
| after  | signed out |    **7** | **126,779**| no                |
| after  | signed in  |       84 |    706,791 | yes               |

The signed-out first visit drops by 579,815 bytes gz (82%) and 76 requests. A signed-in visit is
unchanged: the worker installs the same files as before, a few seconds after the sign-in answer.

## Change

- `src/client/lib/pwa.ts`: `registerAppWorker()` registers `/sw.js` once per page, after `load`
  (at once if the page has already loaded), and does nothing without service-worker support.
- `src/client/components/layout.tsx` calls it in an effect when `me` has a user and the build is
  production; `main.tsx` no longer registers on every load.
- `src/client/lib/pwa-worker.test.ts` pins the helper (after load, once, no support) and that
  `main.tsx` does not register and the layout registers only for a signed-in user.
- `README.md`'s by-hand check says to sign in first.

## Why the offline behaviour holds

- The offline shell only helps someone signed in: a signed-out visitor offline cannot sign in.
- A device that already has the worker keeps it; the browser checks for an update on each
  navigation in scope whether or not the page calls `register` again.
- A cold start with no signal on a device that installed the worker while signed in: the worker
  serves the shell, `me` fails as a network error, and the app shows the offline banner.
  Checked with the same harness: signed in, wait for `serviceWorker.ready`, go offline, reload:
  the page rendered with "You are offline. Pages do not load until the connection is back."
- The install button reads Chrome's `beforeinstallprompt`, captured from the start as before.
  Current Chrome does not need a service worker for installability, so the sign-in page can
  still offer it; older Chrome offers it after sign-in.

## Verification

`pnpm typecheck`, `pnpm test:unit` and `biome check` on the changed files (output in the run
record's notes); the before and after readings above.

## Not changed (ranked, for the next run)

1. **The signed-in install still downloads all ~685 kB gz of assets**, every page of every role.
   Precaching only the routes a role can open, or the shell plus visited routes (runtime cache
   already does the rest), would cut it further; it changes what opens offline, so the offline
   daily report and T&M flows need checking.
2. **The project page still loads the cash report chunk** for `LienDeadlinePanel`
   (`public-jobs.ts`, 118 kB of state rule tables). Item 2 of the 2026-11-30 list, unchanged.
3. **Prefetch on intent** (the 2026-11-27 list's item 1) is still open.
