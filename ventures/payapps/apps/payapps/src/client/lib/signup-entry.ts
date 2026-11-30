// Sign-up links people type or guess. The marketing site and the free guides link to `/?signup`,
// but the other products use `/signup` (CMMC Workspace, Seller Books) or `/sign-up` (Job Shop Quote),
// and on 2026-11-30 both of those opened "Not Found" here, as a visitor to one product did on
// another's spelling. So `/signup` and `/sign-up` (with or without a trailing slash) become
// `/?signup`, keeping the rest of the query (`from=` names the page that sent the visit).
// Pure; `entry.ts` applies it before the router reads the address.

export function signupEntryUrl(pathname: string, search: string, hash = ""): string | null {
  if (!/^\/sign-?up\/?$/i.test(pathname)) return null;
  const q = new URLSearchParams(search);
  q.delete("signup");
  const rest = q.toString();
  return `/?signup${rest ? `&${rest}` : ""}${hash}`;
}
