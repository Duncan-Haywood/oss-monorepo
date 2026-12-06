// RETIRED 2026-12-06: no Worker runs this file any more (the site is on AWS
// CloudFront; see README.md). It stays because build.test.mjs (APP_DIRS) and
// page-weight.mjs (SHARD_DIRS) still read its constants, and as the record of
// the routing that viewer-request.js (platform/aws/modules/static-site) replaced.
// The site Worker. Cloudflare's free plan deploys at most 20,000 static files
// per Worker and the site is past that, so it is split in two: this Worker
// serves most of it from its own assets, and the directories below live in
// a second Worker (shard/) reached by a service binding. Static files served
// straight from assets are free and unmetered; only requests under these
// directories run code, which counts toward the free plan's 100,000 a day.

/** Top-level directories served by the shard. wrangler.toml's
 *  run_worker_first must list the same ones (split.test.mjs checks). */
// changepoint-detector and hearth-and-horizon moved here on 2026-11-20: the
// site Worker reached 20,071 files and every deploy failed for five hours.
// The five after them moved on 2026-11-25 at 20,026 (deploys failing since
// 11:29 UTC): MIT-commons and story directories, none a for-profit product's
// page (portfolio/monetization/transition.py), so no paid page runs code.
export const SHARD_DIRS = [
  'research', 'writing', 'dev', 'changepoint-detector', 'hearth-and-horizon',
  'open-tennis-robots', 'chant-forge', 'saints-by-candlelight', 'open-house-plans', 'open-floor-robots',
  // 2026-11-30: the site Worker reached 20,177 files and every deploy failed at
  // split.mjs. These non-bet directories (about 1,300 files) moved here; the
  // bets' front doors stay on the site Worker, whose static files are unmetered.
  'league-schedule-generator', 'shift-roster-builder', 'sales-agent', 'clothing-design-studio', 'catholic-shorts', 'monastery-site', 'open-robot-mower',
];

/** The site's own domain, and the Worker's first address, which now sends
 *  every visitor there (owner, 2026-10-31: "this should also redirect").
 *  Static files on that address get a Refresh header from split.mjs's
 *  _headers rule, because they never run this code; requests that do run it
 *  get a real 301. */
export const SITE_ORIGIN = 'https://marisstella.app';
export const WORKERS_DEV_HOST = 'monorepo-projects-site.duncan-andrew-haywood.workers.dev';

/** Top-level directories served by another Worker on this account, by
 *  service binding name. Grant Autopilot lives at /grants/ (owner,
 *  2026-11-24: "move to the path and do redirect"); the request goes on
 *  unchanged, so the app sees /grants/... and serves its own prefix. Its old
 *  host, grants.marisstella.app, 301s here from that Worker. wrangler.toml's
 *  run_worker_first lists these too (split.test.mjs checks). */
export const APP_DIRS = Object.freeze({ grants: 'GRANTS' });

/** The service binding for a path under one of APP_DIRS, or null. */
export function appBinding(pathname) {
  for (const [d, binding] of Object.entries(APP_DIRS)) {
    if (pathname === `/${d}` || pathname.startsWith(`/${d}/`)) return binding;
  }
  return null;
}

/** Top-level directories renamed after launch, old name to new. Requests
 *  under the old name get a 301 to the same path under the new one, so links
 *  and search results already pointing there keep working. wrangler.toml's
 *  run_worker_first lists the old names (split.test.mjs checks), because the
 *  old paths have no static files left to serve. For Leya's store moved from
 *  /petal-and-wing/ on 2026-12-02 (owner: "change path to for-leya"). */
export const MOVED_DIRS = Object.freeze({ 'petal-and-wing': 'for-leya' });

/** The new path for a request under one of MOVED_DIRS, or null. */
export function movedPath(pathname) {
  for (const [from, to] of Object.entries(MOVED_DIRS)) {
    if (pathname === `/${from}` || pathname.startsWith(`/${from}/`)) {
      return `/${to}${pathname.slice(from.length + 1) || '/'}`;
    }
  }
  return null;
}

export function inShard(pathname) {
  return SHARD_DIRS.some((d) => pathname === `/${d}` || pathname.startsWith(`/${d}/`));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === WORKERS_DEV_HOST) {
      return Response.redirect(`${SITE_ORIGIN}${url.pathname}${url.search}`, 301);
    }
    const moved = movedPath(url.pathname);
    if (moved) return Response.redirect(`${SITE_ORIGIN}${moved}${url.search}`, 301);
    const app = appBinding(url.pathname);
    if (app && env[app]) return env[app].fetch(request);
    if (inShard(url.pathname)) return env.SHARD.fetch(request);
    return env.ASSETS.fetch(request);
  },
};
