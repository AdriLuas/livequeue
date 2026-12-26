import { defineApp } from "convex/server";
import { v } from "convex/values";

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

export default app;
