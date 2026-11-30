// Sign-up links people type or guess. Our pages link to `/signup`, but the other products use
// `/sign-up` (Job Shop Quote) or `/?signup` (PayApps): on 2026-11-30 `/sign-up` here showed "Page
// not found." and `/?signup` opened Sign in. Both become `/signup`, keeping the rest of the query
// (`from=` names the page that sent the visit). A `?signup` of 0, false or no is left alone, as
// PayApps reads it. Pure, on router paths (after the base path); `entry.ts` applies it before the
// router reads the address.

const wantsSignup = (q: URLSearchParams): boolean => {
  if (!q.has("signup")) return false;
  const v = (q.get("signup") ?? "").trim().toLowerCase();
  return !(v === "0" || v === "false" || v === "no");
};

export function signupEntryPath(path: string, search: string, hash = ""): string | null {
  const q = new URLSearchParams(search);
  const alias = /^\/sign-up\/?$/i.test(path) || /^\/signup\/$/i.test(path);
  if (!alias && !(path === "/" && wantsSignup(q))) return null;
  q.delete("signup");
  const rest = q.toString();
  return `/signup${rest ? `?${rest}` : ""}${hash}`;
}
