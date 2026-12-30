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

### From your computer

1. Sign in: `bunx wrangler login`
2. Create the production secret: `echo "PIN_PEPPER=$(openssl rand -hex 32)" > .production.vars`. Git ignores this file. Keep a copy in a password manager, because without it every PIN stops working.
3. Release: `bun --env-file=.production.vars run release`

The last command creates the database and photo storage, creates the tables, deploys, and prints the portal's address. On an empty database it also creates the administrator with NRP `90001` and prints a temporary PIN. Set `FIRST_ADMIN_NRP` in `.production.vars` to use another NRP. Sign in and change the PIN straight away, then add accounts, default PICs and system links in Settings.

For later releases, run `bun run release`.

### From the Cloudflare dashboard

1. In Workers & Pages, create an application from this GitHub repository and name it `hcga-portal`.
2. Set the build command to `bun run build` and the deploy command to `bun scripts/release.ts`.
3. Add a build secret named `PIN_PEPPER` with a long random value, and keep a copy in a password manager.
4. The build's API token can't change databases by default. Under My Profile, API Tokens, add the account permission D1, Edit, to that token, then retry the build.

The temporary administrator PIN appears in the build log. Every later push to `main` releases a new version.

## Before real use

- Categories and target days are placeholders until HCGA confirms them.
- Times are shown in WIB (Asia/Jakarta). Change `src/lib/format.ts` if the site uses another zone.
- The existing Apps Script app hasn't been compared with this portal, because its code wasn't available.
