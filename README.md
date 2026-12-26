# LiveQueue

**Realtime service queue for small desks — no paper tickets, no shouting names.**

Customers take a ticket from their phone and watch their position move live.
The operator calls the next number and every screen — public board, operator
console, and every customer's phone — updates instantly.

Built for **Build Break Week 2** (Convex + WorkOS). Live URL and public repo
links are added here at deploy time.

## How the stack is core, not decoration

- **Convex (realtime core).** Queue order, positions, now-serving, and
  no-show handling are Convex tables (`queues`, `tickets`). Every screen is a
  Convex live query subscription (`queueBoard`, `nowServing`, `myTicket`) —
  there is no polling and no refresh. Remove Convex and there is no product.
- **WorkOS AuthKit (identity/role core, Build Break partner).** Identity is
  load-bearing: one active ticket per signed-in customer (no queue spam),
  operator-only call/done/no-show (only the queue owner), and personal
  position tracking that follows your account. All of it is enforced in
  Convex mutations using the WorkOS JWT identity (`ctx.auth.getUserIdentity()`)
  — not by hiding buttons in the UI. Convex validates AuthKit JWTs via
  `convex/auth.config.ts` (custom JWT, RS256, WorkOS JWKS).

## Screens

- **Landing** — create a queue (operator) or join one by link/id (customer).
- **Public board** — now serving + next 5, made for a TV/monitor. Read-only,
  works signed out.
- **My ticket** — take a ticket, see live position ("3 people ahead",
  "You're up — go to Counter 2").
- **Operator console** — call next, mark done / no-show, open/close the
  queue, copy customer join link + public board link.

Join links look like `/?queue=<queueId>&view=customer` (or `view=board` /
`view=operator`).

## Run locally

```sh
npm install
npm run dev
```

With no env vars set, the app runs in a **clearly-labelled local demo mode**:
a browser-tab simulation of the queue flow (seeded "Campus Admin Desk",
simulate customers joining, call numbers). Demo mode is for previewing the UI
before accounts exist — it is not connected to Convex or WorkOS and is not
the real backend.

## Run the real app (Convex + WorkOS)

1. Create a Convex project and a WorkOS AuthKit application
   (Convex-managed WorkOS via `convex.json` in this repo is the fastest path;
   a standard WorkOS team also works).
2. Copy `.env.example` to `.env.local` and fill in:
   - `VITE_CONVEX_URL` — Convex deployment URL
   - `VITE_WORKOS_CLIENT_ID` — WorkOS client id (`client_...`)
   - `VITE_WORKOS_REDIRECT_URI` — e.g. `http://localhost:5173/callback`
     (must match a Redirect URI registered in WorkOS; also add your origin
     to WorkOS allowed origins/CORS)
3. Set the server-side env on the Convex deployment:
   ```sh
   npx convex env set WORKOS_CLIENT_ID <same client id>
   # Standard WorkOS team only (never expose this to the client):
   npx convex env set WORKOS_API_KEY <api key>
   ```
4. Start the backend and frontend:
   ```sh
   npx convex dev   # syncs schema/functions/auth config, regenerates convex/_generated
   npm run dev
   ```

> Note: `convex/_generated/*` in this repo is a hand-written, correctly-typed
> placeholder created before a Convex deployment existed, so the app
> typechecks offline. The first `npx convex dev` run regenerates it — commit
> the regenerated output.

## Deploy

- Backend: `npx convex deploy` (set `WORKOS_CLIENT_ID` on the prod deployment;
  use the prod WorkOS environment's client id).
- Frontend: any static host (Vercel planned). Set `VITE_CONVEX_URL`,
  `VITE_WORKOS_CLIENT_ID`, and `VITE_WORKOS_REDIRECT_URI`
  (`https://<your-domain>/callback`) in the host's env settings, and register
  that redirect URI + origin in WorkOS. `convex.json` already describes the
  dev/preview/prod AuthKit configuration for Convex-managed WorkOS.
- Never commit `.env*` (gitignored) or paste keys into chat/issues.
  `WORKOS_API_KEY` is server-side only — never a `VITE_` variable.

## Project layout

```
convex/
  schema.ts        queues + tickets tables and indexes
  queues.ts        mutations (createQueue, takeTicket, callNext, markDone,
                   markNoShow, setQueueOpen) + live queries (queueBoard,
                   nowServing, myTicket, getQueue, listMyQueues)
  auth.config.ts   WorkOS AuthKit JWT validation for Convex
  convex.config.ts typed WORKOS_CLIENT_ID deployment env
convex.json        AuthKit auto-provision config (dev/preview/prod)
src/
  main.tsx         env-gated boot: real app vs labelled local demo
  App.tsx          landing, board, customer, operator, demo simulation
  index.css        mobile-friendly styling
hackathon.md       Build Break build log
```

## Scripts

- `npm run dev` — Vite dev server
- `npm run build` — typecheck (`tsc -b`, includes `convex/`) + production build
- `npm run typecheck` — typecheck only
- `npm run preview` — preview the production build
