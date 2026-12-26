import type { AuthConfig } from "convex/server";
import { env } from "./_generated/server";

// WorkOS AuthKit is the identity provider (Build Break partner). Convex
// validates AuthKit JWTs (RS256) against WorkOS JWKS for this client id.
// Both issuer forms are listed because AuthKit tokens can be issued by the
// user-management issuer or the SSO issuer depending on flow.
const clientId = env.WORKOS_CLIENT_ID;

export default {
  providers: [
    {
      type: "customJwt",
      issuer: "https://api.workos.com/",
      algorithm: "RS256",
      jwks: `https://api.workos.com/sso/jwks/${clientId}`,
      applicationID: clientId,
    },
    {
      type: "customJwt",
      issuer: `https://api.workos.com/user_management/${clientId}`,
      algorithm: "RS256",
      jwks: `https://api.workos.com/sso/jwks/${clientId}`,
    },
  ],
} satisfies AuthConfig;
