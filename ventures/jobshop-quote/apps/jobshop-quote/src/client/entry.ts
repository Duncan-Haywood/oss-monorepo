// Imported first by main.tsx, so it runs before the router module reads the address: a guessed
// sign-up address (`/signup`, `/?signup`) is replaced by `/sign-up` (lib/signup-entry.ts).
import { signupEntryUrl } from "./lib/signup-entry";

const to = signupEntryUrl(window.location.pathname, window.location.search, window.location.hash);
if (to) window.history.replaceState(window.history.state, "", to);
