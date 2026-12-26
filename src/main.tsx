import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AuthKitProvider, useAuth } from "@workos-inc/authkit-react";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithAuthKit } from "@convex-dev/workos";
import "./index.css";
import { DemoApp, RealApp } from "./App.tsx";

/**
 * Env-gated boot:
 * - VITE_CONVEX_URL + VITE_WORKOS_CLIENT_ID present → real app
 *   (Convex realtime + WorkOS AuthKit identity).
 * - Either missing → clearly-labelled local demo mode, so the UI can be
 *   previewed before Convex/WorkOS accounts exist. Demo mode never talks
 *   to a backend and must not be presented as the real app.
 */
const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;
const workosClientId = import.meta.env.VITE_WORKOS_CLIENT_ID as
  | string
  | undefined;
const workosRedirectUri =
  (import.meta.env.VITE_WORKOS_REDIRECT_URI as string | undefined) ||
  `${window.location.origin}/callback`;

const missing: string[] = [];
if (!convexUrl) missing.push("VITE_CONVEX_URL");
if (!workosClientId) missing.push("VITE_WORKOS_CLIENT_ID");

const root = createRoot(document.getElementById("root")!);

if (convexUrl && workosClientId) {
  const convex = new ConvexReactClient(convexUrl);
  root.render(
    <StrictMode>
      <AuthKitProvider
        clientId={workosClientId}
        redirectUri={workosRedirectUri}
        onRedirectCallback={({ state }) => {
          const returnTo =
            state && typeof state === "object" && "returnTo" in state
              ? (state as { returnTo?: unknown }).returnTo
              : undefined;
          if (typeof returnTo === "string") {
            try {
              const url = new URL(returnTo, window.location.origin);
              if (url.origin === window.location.origin) {
                window.history.replaceState(
                  null,
                  "",
                  url.pathname + url.search,
                );
                return;
              }
            } catch {
              // Malformed returnTo — fall through to home.
            }
          }
          window.history.replaceState(null, "", "/");
        }}
      >
        <ConvexProviderWithAuthKit client={convex} useAuth={useAuth}>
          <RealApp />
        </ConvexProviderWithAuthKit>
      </AuthKitProvider>
    </StrictMode>,
  );
} else {
  root.render(
    <StrictMode>
      <DemoApp missing={missing} />
    </StrictMode>,
  );
}
