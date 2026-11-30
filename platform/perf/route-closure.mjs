#!/usr/bin/env node
// What each lazily loaded route of a built Vite app downloads: for every chunk the entry loads with
// import(`./x.js`), the gzip -9 bytes of its static import closure (the entry and everything it
// statically imports, recursively, included), and the chunks it adds beyond the entry's own.
// Two payapps perf passes (2026-11-30) computed this by hand; it answers "which page drags in
// which other page" in a second, without a source-map build.
//
//   node platform/perf/route-closure.mjs <dist/client/assets> [route ...] [--json]
//
// Routes are chunk names without their hash ("org", "pay-app"). Before and after: run it on each
// build and compare the rows (the totals line counts every .js file, lazy or not).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

export function routeClosures(dir) {
  const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
  const src = Object.fromEntries(files.map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
  const gz = Object.fromEntries(files.map((f) => [f, gzipSync(src[f], { level: 9 }).length]));
  const staticDeps = (f) =>
    [...src[f].matchAll(/(?:import|export)\s*(?:[\w*{}\s,$]*?from\s*)?["'`]\.\/([\w.-]+\.js)["'`]/g)]
      .map((m) => m[1])
      .filter((d) => d in src);
  const closure = (roots) => {
    const seen = new Set();
    const stack = [...roots];
    while (stack.length) {
      const f = stack.pop();
      if (seen.has(f)) continue;
      seen.add(f);
      stack.push(...staticDeps(f));
    }
    return seen;
  };
  const bytes = (set) => [...set].reduce((s, f) => s + gz[f], 0);
  const name = (f) => f.replace(/-[\w-]{8}\.js$/, '').replace(/\.js$/, '');
  const entry = files.find((f) => /^index-.*\.js$/.test(f)) ?? files.find((f) => /^index\.js$/.test(f));
  if (!entry) throw new Error(`no index-*.js entry chunk in ${dir}`);
  const base = closure([entry]);
  const lazy = [...new Set([...src[entry].matchAll(/import\(["'`]\.\/([\w.-]+\.js)["'`]\)/g)].map((m) => m[1]))]
    .filter((f) => f in src)
    .sort();
  const routes = lazy.map((f) => {
    const c = closure([entry, f]);
    return { route: name(f), gzBytes: bytes(c), adds: [...c].filter((x) => !base.has(x)).map(name) };
  });
  return {
    entry: { gzBytes: bytes(base), files: base.size },
    routes,
    total: { gzBytes: bytes(new Set(files)), files: files.length },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const [dir, ...want] = args.filter((a) => a !== '--json');
  if (!dir) {
    console.error('usage: route-closure.mjs <dist assets dir> [route ...] [--json]');
    process.exit(2);
  }
  const r = routeClosures(dir);
  const rows = want.length ? r.routes.filter((x) => want.includes(x.route)) : r.routes;
  if (json) console.log(JSON.stringify({ ...r, routes: rows }, null, 2));
  else {
    console.log(`(entry)\t${r.entry.gzBytes}`);
    for (const x of rows) console.log(`${x.route}\t${x.gzBytes}\t${x.adds.join(' ')}`);
    console.log(`total\t${r.total.gzBytes}\t${r.total.files} files`);
  }
}
