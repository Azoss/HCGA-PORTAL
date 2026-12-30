# HCGA Portal

Internal service portal for Human Capital & General Affairs at a mining jobsite. Employees send HC and GA requests and follow their status. Room Reservation, Meals and Site In/Out stay in their existing systems and open through links.

Built with TanStack Start, affectUI, Cloudflare Workers, D1 and R2, Bun, and Ultracite with Biome. Terms are defined in [GLOSSARY.md](GLOSSARY.md) and decisions in [docs/adr](docs/adr).

## Run locally

1. `bun install`
2. Copy `.dev.vars.example` to `.dev.vars` and set a long random `PIN_PEPPER`.
3. `bun run db:reset` creates the local database with made-up people. It erases earlier local data.
4. `bun run dev`, then open http://localhost:3000.

Demo accounts use PIN `246810` and exist only locally:

| NRP          | Role                             |
| ------------ | -------------------------------- |
| 10001, 10002 | Employee                         |
| 10003        | Employee who must change the PIN |
| 20001        | PIC for HC                       |
| 20002        | PIC for GA                       |
| 30001        | GL for HC and GA                 |
| 30002        | GL for GA only                   |
| 90001        | Administrator                    |

The first build downloads the Satoshi font from Fontshare, because its licence doesn't allow the file in a public repository.

## Check changes

- `bun run check` runs Ultracite, and `bun run fix` applies safe fixes.
- `bun run typecheck` checks types.
- `bun run test:e2e` builds the portal and tests it in real browsers with agent-browser. It uses port 3100 and its own temporary database. On a new computer, run `bunx agent-browser install` once first.

## Deploy to Cloudflare

Use made-up employees only until the portal runs in the company's Cloudflare account with IT approval. R2 must be turned on in the Cloudflare dashboard first.

1. Sign in: `bunx wrangler login`
2. Create the database: `bunx wrangler d1 create hcga-portal`. Add the `database_id` it prints to the entry in `wrangler.jsonc`.
3. Create the photo storage: `bunx wrangler r2 bucket create hcga-portal-photos`
4. Create the production secret: `echo "PIN_PEPPER=$(openssl rand -hex 32)" > .production.vars`. Git ignores this file. Keep a copy in a password manager, because without it every PIN stops working.
5. Create the tables: `bun run db:remote`
6. Deploy: `bun run deploy --secrets-file .production.vars`. It prints the portal's address.
7. Create the first administrator, with your own NRP and name:
   `bun --env-file=.production.vars scripts/create-admin.ts 90001 "Full Name" > admin.sql`
   This shows a temporary PIN. Then run `bunx wrangler d1 execute DB --remote --file admin.sql` and delete `admin.sql`.
8. Sign in, choose a new PIN, then add accounts, default PICs and system links in Settings.

For later releases, run `bun run db:remote` and then `bun run deploy`.

## Before real use

- Categories and target days are placeholders until HCGA confirms them.
- Times are shown in WIB (Asia/Jakarta). Change `src/lib/format.ts` if the site uses another zone.
- The existing Apps Script app hasn't been compared with this portal, because its code wasn't available.
