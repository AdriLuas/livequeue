import { defineApp } from "convex/server";
import { v } from "convex/values";
import staticHosting from "@convex-dev/static-hosting/convex.config";

// Declaring the variable gives a typed `env.WORKOS_CLIENT_ID` and makes
// deploys fail early if it is not set on the Convex deployment.
// With a Convex-managed WorkOS team this is provisioned automatically;
// with a standard WorkOS team set it via:
//   npx convex env set WORKOS_CLIENT_ID <client_id from WorkOS dashboard>
const app = defineApp({
  env: {
    WORKOS_CLIENT_ID: v.string(),
  },
});

// Serve the built frontend from Convex itself (convex.site) so the app has
// a public URL without a separate hosting account.
app.use(staticHosting, { httpPrefix: "/" });

export default app;
