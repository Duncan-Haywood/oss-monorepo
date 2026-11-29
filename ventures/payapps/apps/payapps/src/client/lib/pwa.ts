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
