// Imported first by main.tsx, so it runs before the router module reads the address: a guessed
// sign-up address (`/sign-up`, `/?signup`) is replaced by `/signup` (lib/signup-entry.ts), under
// the build's base path.
import { appPath, routerPath } from "./lib/base-path";
import { signupEntryPath } from "./lib/signup-entry";

const to = signupEntryPath(
  routerPath(window.location.pathname),
  window.location.search,
  window.location.hash,
);
if (to) window.history.replaceState(window.history.state, "", appPath(to));
