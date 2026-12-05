// Sign-up links people type or guess. Our pages link to `/sign-up`, but the other products use
// `/signup` (CMMC Workspace, Seller Books) or `/?signup` (PayApps): on 2026-11-30 `/signup` here
// showed "Page not found." (a visitor reached it on 2026-11-28) and `/?signup` opened Sign in. Both
// become `/sign-up`, keeping the rest of the query (`from=` names the page that sent the visit).
// A `?signup` of 0, false or no is left alone, as PayApps reads it. Pure; `entry.ts` applies it
// before the router reads the address.

const wantsSignup = (q: URLSearchParams): boolean => {
  if (!q.has("signup")) return false;
  const v = (q.get("signup") ?? "").trim().toLowerCase();
  return !(v === "0" || v === "false" || v === "no");
};

export function signupEntryUrl(pathname: string, search: string, hash = ""): string | null {
  const q = new URLSearchParams(search);
  const alias = /^\/signup\/?$/i.test(pathname) || /^\/sign-up\/$/i.test(pathname);
  if (!alias && !(pathname === "/" && wantsSignup(q))) return null;
  q.delete("signup");
  const rest = q.toString();
  return `/sign-up${rest ? `?${rest}` : ""}${hash}`;
}
