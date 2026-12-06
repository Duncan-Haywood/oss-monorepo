// Imported first by main.tsx, so it runs before the router module reads the address: a guessed
// sign-up path (`/signup`, `/sign-up`) is replaced by the one the app answers (lib/signup-entry.ts).
import { signupEntryUrl } from "./lib/signup-entry";

const to = signupEntryUrl(window.location.pathname, window.location.search, window.location.hash);
if (to) window.history.replaceState(window.history.state, "", to);
