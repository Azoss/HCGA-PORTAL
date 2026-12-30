/**
 * Puts the portal online: creates what is missing, updates the database, deploys,
 * and adds the first administrator to an empty database. Safe to run again.
 * Needs Wrangler access to Cloudflare. The first release also needs PIN_PEPPER.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $, write } from "bun";
import { hashPin, randomPin } from "../src/server/pin";

const DATABASE = "hcga-portal";
const BUCKET = "hcga-portal-photos";
const { FIRST_ADMIN_NRP: nrp = "90001", PIN_PEPPER: pepper } = process.env;

const exists = async (command: ReturnType<typeof $>) =>
  (await command.quiet().nothrow()).exitCode === 0;

await $`bunx wrangler whoami`.quiet();
if (!(await exists($`bunx wrangler d1 info ${DATABASE}`))) {
  await $`bunx wrangler d1 create ${DATABASE}`;
}
if (!(await exists($`bunx wrangler r2 bucket info ${BUCKET}`))) {
  await $`bunx wrangler r2 bucket create ${BUCKET}`;
}
await $`bunx wrangler d1 migrations apply DB --remote`;

const folder = mkdtempSync(join(tmpdir(), "hcga-"));
try {
  const secrets = join(folder, "secrets.json");
  if (pepper) {
    await write(secrets, JSON.stringify({ PIN_PEPPER: pepper }));
  }
  await $`bunx wrangler deploy ${pepper ? ["--secrets-file", secrets] : []}`;
} finally {
  rmSync(folder, { recursive: true });
}

const query = (sql: string) =>
  $`bunx wrangler d1 execute DB --remote --json --command ${sql}`.quiet();
const [accounts] = (
  await query("SELECT COUNT(*) AS total FROM accounts")
).json() as [{ results: [{ total: number }] }];
if (accounts.results[0].total === 0) {
  if (!pepper) {
    throw new Error("Set PIN_PEPPER to create the first administrator.");
  }
  const pin = randomPin();
  const nrpText = nrp.replaceAll("'", "''");
  await query(
    `INSERT INTO accounts (nrp, name, department, role, pin_hash, created_at) VALUES ('${nrpText}', 'Portal Administrator', 'HCGA', 'admin', '${await hashPin(pin, pepper)}', ${Date.now()})`
  );
  console.log(
    `First administrator: NRP ${nrp}, temporary PIN ${pin}. Sign in and change it now.`
  );
}
