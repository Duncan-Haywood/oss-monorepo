// Shared harness for the scripts/ CLI tests: spawns a script with a clean env, and optionally
// preloads a fetch stub so Paddle is never reached.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts");
export const SCRIPT = join(SCRIPTS, "paddle-checkout-page.ts");
// Made-up sandbox-shaped key, joined from parts so secret scanners do not read it as a leak.
export const SDBX = [
  "pdl",
  "sdbx",
  "apikey",
  "01hzzzzzzzzzzzzzzzzzzzzzzz",
  "SECRETPARTsdbx0123",
].join("_");

/** A fetch stub: GET /products answers `products`; every other call answers `other`. */
export function stub(products: number, other: number): string {
  const src = `globalThis.fetch = async (input) => {
    const path = new URL(String(input instanceof Request ? input.url : input)).pathname;
    const status = path === "/products" ? ${products} : ${other};
    return new Response(JSON.stringify({ data: [], error: { code: "stub", detail: "stub" } }), {
      status, headers: { "content-type": "application/json" } });
  };`;
  return `data:text/javascript,${encodeURIComponent(src)}`;
}

export function run(
  args: string[],
  env: Record<string, string> = {},
  preload?: string,
  script = SCRIPT,
) {
  const r = spawnSync(
    process.execPath,
    [...(preload ? ["--import", preload] : []), script, ...args],
    {
      encoding: "utf8",
      env: { PATH: process.env.PATH ?? "", ...env },
      timeout: 20_000,
    },
  );
  return { code: r.status, out: r.stdout, err: r.stderr };
}

/**
 * A fetch stub that acts like an empty Paddle catalog that accepts writes: lists answer no items,
 * a probe's empty-body POST answers 400 (permission passed), and a real create echoes its body back
 * as an active item. With `dropPriceTags`, created prices come back without custom_data, so the
 * sync cannot find their ids afterwards (a Paddle account that loses the tags).
 */
export function catalogStub(opts: { dropPriceTags?: boolean } = {}): string {
  const src = `let n = 0;
  globalThis.fetch = async (input, init = {}) => {
    const path = new URL(String(input instanceof Request ? input.url : input)).pathname;
    const method = init.method ?? "GET";
    const json = (status, body) => new Response(JSON.stringify(body), {
      status, headers: { "content-type": "application/json" } });
    if (method === "GET") return json(200, { data: [], meta: { pagination: { has_more: false } } });
    if (init.body === "{}") return json(400, { error: { code: "bad_request", detail: "stub" } });
    const body = JSON.parse(String(init.body));
    const id = (path === "/products" ? "pro_" : "pri_") + String(++n).padStart(4, "0");
    const item = { ...body, id, status: "active" };
    if (path === "/prices" && ${opts.dropPriceTags ? "true" : "false"}) item.custom_data = null;
    return json(201, { data: item });
  };`;
  return `data:text/javascript,${encodeURIComponent(src)}`;
}
