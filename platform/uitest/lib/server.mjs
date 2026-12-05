// Getting the app up: a built-in static server for a directory, or the
// app's own start command (a full-stack app, an API plus a frontend) and a
// URL to poll until it answers.

import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { join, resolve, extname, sep, relative, isAbsolute } from 'node:path';

export const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm',
  '.csv': 'text/csv; charset=utf-8', '.pdf': 'application/pdf', '.map': 'application/json',
};

/** Map a request path to a file under root, or null if it escapes root. */
export function safePath(root, urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath.split('?')[0].split('#')[0]); } catch { return null; }
  const full = resolve(root, '.' + (p.startsWith('/') ? p : '/' + p));
  const base = resolve(root);
  return full === base || full.startsWith(base + sep) ? full : null;
}

/** Serve a directory on 127.0.0.1 at a free port. Resolves to { url, close }. */
export async function serveStatic(dir, { port = 0 } = {}) {
  const root = resolve(dir);
  if (!(await stat(root).catch(() => null))?.isDirectory()) throw new Error(`--serve: ${dir} is not a directory`);
  const server = createServer(async (req, res) => {
    const full = safePath(root, req.url || '/');
    if (!full) { res.writeHead(403).end(); return; }
    // Checked again where the file is read: the resolved path must not climb out of root.
    const rel = relative(root, full);
    if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) { res.writeHead(403).end(); return; }
    let file = full;
    try {
      const s = await stat(file).catch(() => null);
      if (s?.isDirectory()) {
        const [pathname] = req.url.split('?');
        if (!pathname.endsWith('/')) {
          // Relative to the request (`./name/`), so the redirect stays on this server whatever the path holds.
          const query = req.url.slice(pathname.length);
          res.writeHead(301, { location: `./${pathname.slice(pathname.lastIndexOf('/') + 1)}/${query}` }).end();
          return;
        }
        file = join(file, 'index.html');
      } else if (!s && !extname(file)) {
        // Pretty URLs: /pricing -> /pricing.html when it exists.
        if (await stat(file + '.html').catch(() => null)) file += '.html';
      }
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise(r => server.close(r)) };
}

/** Poll a URL until it answers below 500, or throw after timeoutMs. */
export async function waitForUrl(url, { timeoutMs = 60000, intervalMs = 500, fetch: f = globalThis.fetch, isAlive = () => true } = {}) {
  const until = Date.now() + timeoutMs;
  let last = 'no response';
  while (Date.now() < until) {
    if (!isAlive()) throw new Error(`the start command exited before ${url} answered`);
    try {
      const res = await f(url, { redirect: 'manual' });
      if (res.status < 500) return res.status;
      last = `HTTP ${res.status}`;
    } catch (err) { last = err.cause?.code || err.message; }
    await new Promise(r => setTimeout(r, intervalMs));
  }
  throw new Error(`${url} did not come up within ${Math.round(timeoutMs / 1000)}s (last: ${last})`);
}

/**
 * Split a start command into argv the way a POSIX shell would for a plain
 * command: whitespace separates words, '...' is literal, "..." allows \" and
 * \\, a backslash escapes the next character, and leading NAME=value words
 * become environment variables. Shell syntax (pipes, &&, ;, redirects, $
 * expansion, backticks, subshells) is refused rather than run, so the command
 * never reaches a shell: wrap anything more in a package.json script.
 * An array is taken as argv already split.
 */
export function parseCommand(cmd) {
  if (Array.isArray(cmd)) {
    if (!cmd.length || !cmd.every(a => typeof a === 'string')) throw new Error('start: an argv array needs at least one string');
    return { file: cmd[0], args: cmd.slice(1), env: {} };
  }
  const words = [];
  let word = null;
  const text = String(cmd);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "'") {
      const end = text.indexOf("'", i + 1);
      if (end < 0) throw new Error(`start: unterminated ' in ${JSON.stringify(text)}`);
      word = (word ?? '') + text.slice(i + 1, end);
      i = end;
    } else if (c === '"') {
      let j = i + 1, out = '';
      for (; j < text.length && text[j] !== '"'; j++) {
        if (text[j] === '\\' && (text[j + 1] === '"' || text[j + 1] === '\\')) out += text[++j];
        else if (text[j] === '$' || text[j] === '`') throw new Error(`start: ${text[j]} expansion needs a shell; put the command in a package.json script and start that`);
        else out += text[j];
      }
      if (j >= text.length) throw new Error(`start: unterminated " in ${JSON.stringify(text)}`);
      word = (word ?? '') + out;
      i = j;
    } else if (c === '\\') {
      if (i + 1 >= text.length) throw new Error('start: trailing backslash');
      word = (word ?? '') + text[++i];
    } else if (c === ' ' || c === '\t') {
      if (word !== null) words.push(word);
      word = null;
    } else if ('|&;<>()`$\n\r'.includes(c)) {
      throw new Error(`start: ${JSON.stringify(c)} is shell syntax and the start command runs without a shell; put it in a package.json script (e.g. "npm run dev") and start that`);
    } else {
      word = (word ?? '') + c;
    }
  }
  if (word !== null) words.push(word);
  const env = {};
  while (words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) {
    const w = words.shift();
    const eq = w.indexOf('=');
    env[w.slice(0, eq)] = w.slice(eq + 1);
  }
  if (!words.length) throw new Error(`start: no command in ${JSON.stringify(text)}`);
  return { file: words[0], args: words.slice(1), env };
}

/** Run the app's start command (no shell) in its own process group; resolves to { close, output }. */
export function startCommand(cmd, { cwd = process.cwd(), env = process.env } = {}) {
  const argv = parseCommand(cmd);
  const child = spawn(argv.file, argv.args, { shell: false, cwd, env: { ...env, ...argv.env }, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  const output = [];
  const keep = chunk => { output.push(String(chunk)); if (output.length > 200) output.shift(); };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  let exited = false;
  child.on('exit', () => { exited = true; });
  // A missing program (ENOENT) emits 'error', never 'exit'.
  child.on('error', err => { exited = true; keep(`could not start ${argv.file}: ${err.message}\n`); });
  return {
    isAlive: () => !exited,
    output: () => output.join('').slice(-4000),
    async close() {
      if (exited) return;
      try { process.platform === 'win32' ? child.kill() : process.kill(-child.pid, 'SIGTERM'); } catch { /* already gone */ }
      await new Promise(r => { const t = setTimeout(r, 3000); child.once('exit', () => { clearTimeout(t); r(); }); });
    },
  };
}
