// First: a guessed sign-up path becomes `/?signup` before the router reads the address (entry.ts).
import "./entry";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { captureInstallPrompt } from "./lib/pwa";
import { queryClient } from "./lib/query";
import { browserStore, rememberSignupSource } from "./lib/signup-source";
import { router } from "./router";
import "./styles.css";

// Which of our pages sent this visit (`?signup&from=...`), kept until sign-in (lib/signup-source.ts).
rememberSignupSource(window.location.search, browserStore());

// Installable app: the install prompt is captured from the start. The offline shell's service
// worker (pwa/service-worker.ts) registers once someone is signed in (components/layout.tsx,
// lib/pwa.ts `registerAppWorker`), so a visitor on the sign-in page does not download the whole app.
captureInstallPrompt();

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
