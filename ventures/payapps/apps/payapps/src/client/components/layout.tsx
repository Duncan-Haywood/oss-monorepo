import type { MeDto, PlanDto } from "@shared/api/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { ApiError, api } from "../lib/api";
import { launchNotice } from "../lib/launch-notice";
import {
  clearDeviceWork,
  browserStore as deviceStore,
  isNetworkFailure,
  readOutbox,
} from "../lib/outbox";
import { promptInstall, registerAppWorker, useInstallPrompt, useOnline } from "../lib/pwa";
import { browserStore, clearSignupSource, pendingSignupSource } from "../lib/signup-source";
import { AcceptLegal, LegalLinks } from "../pages/legal";
import { OutboxPanel } from "./outbox-panel";

export const meQuery = {
  queryKey: ["me"],
  queryFn: async () => {
    try {
      return await api<MeDto>("/api/me");
    } catch (e) {
      // A request that never reached the server (no signal on site) is not a sign-out: throwing
      // keeps the last answer, so the app, its drafts and the outbox stay with the same user.
      if (isNetworkFailure(e)) throw e;
      return null;
    }
  },
};

// Public, no session needed; the same list the Billing page and the marketing site read.
export const plansQuery = {
  queryKey: ["billing-plans"],
  queryFn: () => api<{ items: PlanDto[]; checkoutAvailable?: boolean }>("/api/billing/plans"),
  staleTime: 5 * 60_000,
};

export function Layout() {
  const me = useQuery(meQuery);
  const plans = useQuery(plansQuery);
  const qc = useQueryClient();
  const online = useOnline();
  const installPrompt = useInstallPrompt();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // A signed-in user who has not accepted the current documents sees the notice instead of the app;
  // the documents themselves stay readable, and an email's unsubscribe link always works.
  const mustAccept =
    me.data &&
    !me.data.legal.acceptedAt &&
    !pathname.startsWith("/legal/") &&
    pathname !== "/unsubscribe" &&
    !pathname.startsWith("/sign/");
  // The "Start free" link's page (lib/signup-source.ts), posted once the visitor is signed in.
  const signedInId = me.data?.user.id;
  useEffect(() => {
    if (!signedInId) return;
    const store = browserStore();
    const source = pendingSignupSource(store);
    if (!source) return;
    api("/api/me/signup-source", { method: "POST", body: { source } }).then(
      () => clearSignupSource(store),
      // A 400 (not a page name) is final; a network, auth, rate-limit or server error retries on
      // the next load, until the entry ages out of the window.
      (e) => e instanceof ApiError && e.status === 400 && clearSignupSource(store),
    );
  }, [signedInId]);
  // The offline shell's service worker, once someone is signed in: production builds only, so
  // `vite dev` and its hot reload never sit behind a cache (lib/pwa.ts, `registerAppWorker`).
  useEffect(() => {
    if (signedInId && import.meta.env.PROD) registerAppWorker();
  }, [signedInId]);
  const signOut = async () => {
    // Drafts and the outbox belong to whoever is signed in on this device; signing out forgets them.
    const unsent = readOutbox(deviceStore()).filter((i) => i.userId === signedInId).length;
    if (
      unsent > 0 &&
      !window.confirm(
        `${unsent === 1 ? "1 item" : `${unsent} items`} kept on this device has not reached the server. Signing out deletes ${unsent === 1 ? "it" : "them"}. Sign out anyway?`,
      )
    )
      return;
    await api("/api/auth/sign-out", { method: "POST", body: {} });
    clearDeviceWork(deviceStore());
    await qc.invalidateQueries();
  };
  return (
    <div className="min-h-screen">
      <div className="bg-amber-100 px-4 py-1 text-center text-xs text-amber-900">
        {launchNotice(plans.data)}
      </div>
      {!online && (
        <div role="status" className="bg-slate-800 px-4 py-1 text-center text-xs text-white">
          You are offline. Pages do not load until the connection is back. A new daily report or
          T&amp;M ticket saved now is kept on this device and sent when the signal returns.
        </div>
      )}
      {signedInId && <OutboxPanel userId={signedInId} />}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="shrink-0 text-lg font-bold">
            PayApps
          </Link>
          {installPrompt && (
            <button
              type="button"
              className="btn-secondary ml-auto shrink-0 whitespace-nowrap text-sm"
              onClick={() => void promptInstall()}
            >
              Install app
            </button>
          )}
          {me.data && (
            <div className="flex min-w-0 items-center gap-3 text-sm">
              <span className="min-w-0 truncate text-slate-600">{me.data.user.email}</span>
              <button
                type="button"
                className="btn-secondary shrink-0 whitespace-nowrap"
                onClick={signOut}
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        {mustAccept && me.data ? <AcceptLegal legal={me.data.legal} /> : <Outlet />}
      </main>
      <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-slate-500">
        <LegalLinks className="hover:underline" />
      </footer>
    </div>
  );
}
