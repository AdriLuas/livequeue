# LiveQueue — Build Break Week 2 build log

**One-liner:** Realtime service queue for small desks — customers take a
ticket from their phone and watch their position move live; the operator
calls the next number and every screen updates instantly.

**Stack:** React + Vite + TypeScript · **Convex** (realtime core) ·
**WorkOS AuthKit** (identity/role core, Build Break partner)

**Deadline:** submit by 28 Dec 2026, 15:59 WITA (Week 2 close). Internal
target: submitted by 12:00 WITA.

## How Convex is core

The entire product is shared realtime state. Queue order, ticket positions,
now-serving, and no-show handling live in Convex tables (`queues`,
`tickets`). Every screen — public board, operator console, customer ticket —
is a Convex live query subscription (`queueBoard`, `nowServing`, `myTicket`),
so a mutation updates all connected clients with no refresh and no polling.
Fairness is enforced in Convex mutations: ticket numbers are issued
server-side in order, and a ticket can only be called when nobody else is
being served.

## How WorkOS AuthKit is core

Identity is load-bearing, not a login button bolted on:

- **One active ticket per signed-in customer** — prevents queue spam;
  re-tapping "Take ticket" returns your existing ticket.
- **Operator role** — only the queue owner can call next, mark done/no-show,
  or open/close the queue.
- **Personal position tracking** — your ticket and live position follow your
  account across devices.

All three are enforced in Convex mutations from the WorkOS JWT identity
(`ctx.auth.getUserIdentity()`), with Convex validating AuthKit tokens via
`convex/auth.config.ts` (custom JWT, RS256, WorkOS JWKS, `WORKOS_CLIENT_ID`
deployment env). The client uses `@workos-inc/authkit-react` +
`ConvexProviderWithAuthKit` from `@convex-dev/workos`, with `convex.json`
describing AuthKit configuration for dev/preview/prod.

## Log

### 26 Dec 2026 (WITA) — concept, partner pivot, full local build

- Verified Build Break Week 2 rules and submission form: no weekly theme;
  new app built during the week; Convex (pre-checked) + at least one partner
  required; live URL + public GitHub repo required; app image and demo video
  optional. Form fields: App name*, One-line summary*, Live URL*, Public
  GitHub repo*, App image (optional, <5MB, wide), Demo video (optional,
  ≤3 min), Built-with checkboxes, X/LinkedIn (optional), Teammate (optional).
- **Partner pivot:** the verified partner list (WorkOS, Firecrawl, Daytona,
  Treg, Photon, Composio, Mastra, AssemblyAI, Revyl, Supermemory, Entire,
  Sentry, Instabox, Hedra, Anchor Browser, Git Cafe) does **not** include
  Clerk, the originally planned identity partner. Switched the identity/role
  core to **WorkOS AuthKit** before writing any auth code — same product
  design (one ticket per user, operator-only mutations), partner-compliant.
- Chose LiveQueue: realtime queue board for campus offices / clinics /
  barbershops. Convex realtime and WorkOS identity are both genuinely core
  (see above), and the whole flow demos in 90 seconds.
- Built the app locally (Vite + React + TypeScript):
  - Convex schema (`queues`, `tickets` with status lifecycle
    waiting → called → done/no_show) and functions: `createQueue`,
    `takeTicket` (one-active-ticket rule), `callNext`, `markDone`,
    `markNoShow`, `setQueueOpen` (operator-only), live queries `queueBoard`,
    `nowServing`, `myTicket`, `getQueue`, `listMyQueues`.
  - WorkOS AuthKit wiring: `convex/auth.config.ts` (custom JWT vs WorkOS
    JWKS), typed `WORKOS_CLIENT_ID` in `convex/convex.config.ts`,
    `convex.json` AuthKit auto-provision config, `AuthKitProvider` +
    `ConvexProviderWithAuthKit` client, sign-in return-to join link.
  - Screens: landing (create/join), public board (now serving + next 5),
    customer ticket with live position, operator console with join/board
    links. Mobile-friendly; loading, empty, and error states throughout.
  - **Env-gated demo mode:** with no `VITE_CONVEX_URL` /
    `VITE_WORKOS_CLIENT_ID`, the app runs a clearly-labelled local
    simulation (seeded queue, simulate customers joining) so the UI can be
    previewed before accounts exist. Demo mode is explicitly not the real
    backend.
  - `convex/_generated/*` is a hand-written, correctly-typed placeholder so
    the app typechecks before a deployment exists; first `npx convex dev`
    regenerates it.
- Verified locally: `npm run build` (typecheck incl. `convex/` + Vite
  production build) passes; preview server serves the demo mode.
- Remaining gates (account owner): Convex project, WorkOS AuthKit app
  (or Convex-managed provisioning), public GitHub repo, frontend deploy,
  seed demo queue, submit form. No accounts created, nothing deployed or
  submitted yet.
- 26 Dec 2026 evening: Convex project `livequeue` (team jeocuan) created,
  dev + prod deployments live, WorkOS AuthKit Convex-managed provisioned for
  dev and prod. Frontend hosted on Convex static hosting:
  https://posh-cuttlefish-517.convex.site (prod backend
  posh-cuttlefish-517.convex.cloud). WorkOS prod redirect URI + CORS origin
  registered for that domain. Remaining: public GitHub repo, signed-in
  end-to-end test, submit form.
