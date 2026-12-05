/**
 * Which form the sign-in screen opens on. Links from the marketing site ("Start free") point at
 * `/signup`; the SPA shell serves every path, so without this they would land on "Sign in".
 * `?mode=signup` does the same on any path, and so does `?signup` (2026-11-30): PayApps' links use
 * `/?signup`, and a visitor who carries that habit here opened Sign in. A `?signup` of 0, false or
 * no is left alone, as PayApps reads it.
 */
export function authModeFromLocation(pathname: string, search = ""): "in" | "up" {
  if (/^\/(signup|sign-up)\/?$/i.test(pathname)) return "up";
  const q = new URLSearchParams(search);
  if (q.get("mode") === "signup") return "up";
  if (!q.has("signup")) return "in";
  const v = (q.get("signup") ?? "").trim().toLowerCase();
  return v === "0" || v === "false" || v === "no" ? "in" : "up";
}
