// Browser state for the installable app: whether the device is online, and Chrome/Edge/Android's
// install prompt (`beforeinstallprompt`) when the browser offers one. Safari and Firefox never fire
// it; there the browser's own "Add to Home Screen" menu works from the manifest.
import { useSyncExternalStore } from "react";

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** True unless the browser says it has no network. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/** The part of Chrome's BeforeInstallPromptEvent we use (not in TypeScript's DOM types). */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => {
  for (const l of listeners) l();
};

/** Start listening (once, from main.tsx) so a prompt fired before React mounts is kept. */
export function captureInstallPrompt(target: Window = window): void {
  target.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    notify();
  });
  target.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

function subscribeInstall(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** The pending install prompt, or null when the browser offers none (or it was used). */
export function useInstallPrompt(): InstallPromptEvent | null {
  return useSyncExternalStore(
    subscribeInstall,
    () => deferred,
    () => null,
  );
}

/** Show the browser's install dialog; the prompt can be used once, so it is dropped after. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const e = deferred;
  if (!e) return "unavailable";
  deferred = null;
  notify();
  await e.prompt();
  return (await e.userChoice).outcome;
}

let workerRequested = false;

/**
 * Register the service worker (pwa/service-worker.ts), once per page, after the page has loaded.
 * Called when someone is signed in (components/layout.tsx), not on every visit: installing it
 * downloads every script of the build (about 534 kB gzipped), which on the sign-in page competed
 * with the sign-up itself on a slow link, for a visitor who may never sign in. The offline shell
 * only helps someone signed in. A device that already has the worker keeps it whether or not this
 * runs, and the browser checks it for updates on each navigation
 * (docs/history/payapps-sw-after-sign-in-perf-2026-12-01.md).
 */
export function registerAppWorker(
  nav: Pick<Navigator, "serviceWorker"> | undefined = typeof navigator === "undefined"
    ? undefined
    : navigator,
  win: Pick<Window, "addEventListener"> & { document: Pick<Document, "readyState"> } = window,
): boolean {
  if (workerRequested || !nav || !("serviceWorker" in nav) || !nav.serviceWorker) return false;
  workerRequested = true;
  const register = () => {
    nav.serviceWorker.register("/sw.js").catch(() => {});
  };
  if (win.document.readyState === "complete") register();
  else win.addEventListener("load", register, { once: true });
  return true;
}

/** Tests only: forget that the worker was requested. */
export function resetAppWorkerForTests(): void {
  workerRequested = false;
}
