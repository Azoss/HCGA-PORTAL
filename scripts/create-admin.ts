/**
 * Prints the SQL that adds the first administrator to a new database.
 * Usage: PIN_PEPPER=... bun scripts/create-admin.ts <nrp> "<full name>" > admin.sql
 * Run it with the same PIN_PEPPER the deployed Worker uses.
 */
import { hashPin, randomPin } from "../src/server/pin";

const [nrp, name] = process.argv.slice(2);
const pepper = process.env.PIN_PEPPER;
if (!(nrp && name && pepper)) {
  throw new Error("Provide PIN_PEPPER, an NRP and a full name.");
}
const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
const pin = randomPin();
console.log(
  `INSERT INTO accounts (nrp, name, department, role, pin_hash, created_at) VALUES (${quote(nrp)}, ${quote(name)}, 'HCGA', 'admin', ${quote(await hashPin(pin, pepper))}, ${Date.now()});`
);
console.error(
  `Temporary PIN: ${pin}. It must be changed at the first sign-in.`
);
