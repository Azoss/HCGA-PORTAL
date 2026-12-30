# HCGA Portal

Internal service portal for Human Capital & General Affairs at a mining jobsite. Employees send HC and GA requests and follow their status. Room Reservation, Meals and Site In/Out stay in their existing systems and open through links.

Built with TanStack Start, affectUI, Cloudflare Workers, D1 and R2, Bun, and Ultracite with Biome.

## Run locally

1. `bun install`
2. Copy `.dev.vars.example` to `.dev.vars` and set a long random `PIN_PEPPER`.
3. Download Satoshi from https://www.fontshare.com/fonts/satoshi and save `Satoshi-Variable.woff2` in `public/fonts/`. Its licence doesn't allow the file in a public repository. Without it, the portal uses the system font.
4. `bun run db:reset` creates the local database with made-up people.
5. `bun run dev`, then open http://localhost:3000.

Demo accounts (local only) use PIN `246810`: employee `10001`, HC PIC `20001`, GA PIC `20002`, GL for HC and GA `30001`, GL for GA only `30002`, administrator `90001`.

## Decisions

- Sign-in uses NRP and PIN, not Cloudflare Access, because Access identifies people by email.
- A GL is responsible for HC, GA or both. Administrators can't read requests.
- Resolved requests close after 14 days without a reply.
- Cleaning and Supplies go straight to their default PIC. The GL assigns everything else.
- `@cloudflare/vite-plugin` stays on version 1, because version 2 can't deploy with Wrangler.
- Categories and target days are placeholders until HCGA confirms them.

## Not finished yet

- [ ] End-to-end tests with agent-browser (none exist yet)
- [ ] About 30 remaining `bun run check` findings
- [ ] Download Satoshi automatically at build time
- [ ] Board: fit five columns on a laptop; larger touch targets on phones
- [ ] History: show which PIC was assigned
- [ ] Glossary and decision records in `docs/`
- [ ] Cloudflare deployment: database, photo storage, `PIN_PEPPER` secret, first administrator (`scripts/create-admin.ts`)
- [ ] Compare with the existing Apps Script app, whose code wasn't available
