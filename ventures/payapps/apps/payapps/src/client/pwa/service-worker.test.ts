import { describe, expect, it, vi } from "vitest";
import { buildVersion, precacheable, serviceWorkerSource, swRoute } from "./service-worker";

const O = "https://payapps.example";

describe("swRoute", () => {
  it("never touches the API, the checkout page, other origins or writes", () => {
    expect(swRoute(`${O}/api/me`, O, "GET", "cors")).toBe("network");
    expect(swRoute(`${O}/api`, O, "GET", "navigate")).toBe("network");
    expect(swRoute(`${O}/api/jobs/1/pay-apps/2/pdf`, O, "GET", "navigate")).toBe("network");
    expect(swRoute(`${O}/pay/org_1`, O, "GET", "navigate")).toBe("network");
    expect(swRoute(`${O}/pay`, O, "GET", "navigate")).toBe("network");
    expect(swRoute("https://cdn.paddle.com/paddle.js", O, "GET", "no-cors")).toBe("network");
    expect(swRoute(`${O}/assets/index-abc.js`, O, "POST", "cors")).toBe("network");
    expect(swRoute(`${O}/jobs/1`, O, "POST", "navigate")).toBe("network");
    expect(swRoute("not a url", O, "GET", "navigate")).toBe("network");
  });

  it("serves page loads network first with the shell as the offline fallback", () => {
    expect(swRoute(`${O}/`, O, "GET", "navigate")).toBe("shell");
    expect(swRoute(`${O}/jobs/abc?tab=sov`, O, "GET", "navigate")).toBe("shell");
    expect(swRoute(`${O}/sign/tok123`, O, "GET", "navigate")).toBe("shell");
    // A path that only starts with "api" or "pay" is an app route, not the API.
    expect(swRoute(`${O}/payapps-help`, O, "GET", "navigate")).toBe("shell");
  });

  it("serves the build's hashed files and icons from the cache", () => {
    expect(swRoute(`${O}/assets/index-abc.js`, O, "GET", "cors")).toBe("cache");
    expect(swRoute(`${O}/assets/index-abc.css`, O, "GET", "no-cors")).toBe("cache");
    expect(swRoute(`${O}/icons/icon-192.png`, O, "GET", "no-cors")).toBe("cache");
    expect(swRoute(`${O}/favicon.svg`, O, "GET", "no-cors")).toBe("cache");
    expect(swRoute(`${O}/manifest.webmanifest`, O, "GET", "cors")).toBe("cache");
  });

  it("leaves OCR files, the worker itself and anything else to the network", () => {
    expect(swRoute(`${O}/ocr/core/tesseract-core-lstm.wasm.js`, O, "GET", "cors")).toBe("network");
    expect(swRoute(`${O}/sw.js`, O, "GET", "same-origin")).toBe("network");
    expect(swRoute(`${O}/robots.txt`, O, "GET", "cors")).toBe("network");
  });
});

describe("precache list and version", () => {
  it("keeps scripts, styles and images and drops OCR, maps and HTML", () => {
    expect(precacheable("assets/index-abc.js")).toBe(true);
    expect(precacheable("assets/index-abc.css")).toBe(true);
    expect(precacheable("assets/logo-abc.svg")).toBe(true);
    expect(precacheable("ocr/worker.min.js")).toBe(false);
    expect(precacheable("ocr/lang/eng.traineddata.gz")).toBe(false);
    expect(precacheable("assets/index-abc.js.map")).toBe(false);
    expect(precacheable("index.html")).toBe(false);
    expect(precacheable(".vite/manifest.json")).toBe(false);
  });

  it("changes the version when a file changes, and not with the order", () => {
    const a = buildVersion(["/assets/a-1.js", "/assets/b-1.css"]);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(buildVersion(["/assets/b-1.css", "/assets/a-1.js"])).toBe(a);
    expect(buildVersion(["/assets/a-2.js", "/assets/b-1.css"])).not.toBe(a);
  });
});

// Run the generated worker against a fake service-worker global.
function loadWorker(files: string[]) {
  const handlers: Record<string, (e: unknown) => void> = {};
  const stored = new Map<string, Map<string, Response>>();
  const keyOf = (r: Request | string) => (typeof r === "string" ? new URL(r, O).href : r.url);
  const caches = {
    open: vi.fn(async (name: string) => {
      if (!stored.has(name)) stored.set(name, new Map());
      const m = stored.get(name) as Map<string, Response>;
      return {
        addAll: async (urls: string[]) => {
          for (const u of urls) m.set(keyOf(u), new Response(`cached ${u}`));
        },
        put: async (r: Request | string, res: Response) => {
          m.set(keyOf(r), res);
        },
      };
    }),
    keys: async () => [...stored.keys()],
    delete: async (name: string) => stored.delete(name),
    match: async (r: Request | string, opts?: { cacheName?: string }) => {
      const m = opts?.cacheName ? stored.get(opts.cacheName) : undefined;
      return m?.get(keyOf(r)) ?? undefined;
    },
  };
  const self = {
    location: { origin: O },
    addEventListener: (type: string, fn: (e: unknown) => void) => {
      handlers[type] = fn;
    },
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}) },
  };
  const fetchMock = vi.fn<(r: Request) => Promise<Response>>();
  new Function("self", "caches", "fetch", "Response", serviceWorkerSource(files))(
    self,
    caches,
    fetchMock,
    Response,
  );
  async function dispatch(type: string, extra: Record<string, unknown> = {}) {
    let waited: Promise<unknown> | undefined;
    let responded: Promise<Response> | undefined;
    handlers[type]?.({
      ...extra,
      waitUntil: (p: Promise<unknown>) => {
        waited = p;
      },
      respondWith: (p: Promise<Response>) => {
        responded = p;
      },
    });
    await waited;
    return responded;
  }
  const request = (path: string, mode = "cors", method = "GET") =>
    ({ url: `${O}${path}`, method, mode }) as unknown as Request;
  return { stored, dispatch, request, fetchMock, self };
}

describe("the generated worker", () => {
  const files = ["assets/index-abc.js", "assets/index-abc.css", "ocr/worker.min.js", "index.html"];

  it("caches the shell and the build's files on install, then drops older caches", async () => {
    const w = loadWorker(files);
    w.stored.set("payapps-old", new Map());
    w.stored.set("someone-else", new Map());
    await w.dispatch("install");
    const [name] = [...w.stored.keys()].filter(
      (k) => k.startsWith("payapps-") && k !== "payapps-old",
    );
    const cached = [...(w.stored.get(name as string)?.keys() ?? [])];
    expect(cached).toContain(`${O}/`);
    expect(cached).toContain(`${O}/assets/index-abc.js`);
    expect(cached).toContain(`${O}/icons/icon-192.png`);
    expect(cached.some((u) => u.includes("/ocr/") || u.endsWith("index.html"))).toBe(false);
    await w.dispatch("activate");
    expect([...w.stored.keys()].sort()).toEqual([name, "someone-else"].sort());
    expect(w.self.clients.claim).toHaveBeenCalled();
  });

  it("does not answer API requests, so the browser fetches them as usual", async () => {
    const w = loadWorker(files);
    await w.dispatch("install");
    expect(await w.dispatch("fetch", { request: w.request("/api/me") })).toBeUndefined();
    expect(w.fetchMock).not.toHaveBeenCalled();
  });

  it("falls back to the cached shell when a page load fails offline", async () => {
    const w = loadWorker(files);
    await w.dispatch("install");
    w.fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const res = await w.dispatch("fetch", { request: w.request("/jobs/1", "navigate") });
    expect(await res?.text()).toBe("cached /");
  });

  it("serves a cached hashed file without the network", async () => {
    const w = loadWorker(files);
    await w.dispatch("install");
    const res = await w.dispatch("fetch", { request: w.request("/assets/index-abc.js") });
    expect(await res?.text()).toBe("cached /assets/index-abc.js");
    expect(w.fetchMock).not.toHaveBeenCalled();
  });
});
