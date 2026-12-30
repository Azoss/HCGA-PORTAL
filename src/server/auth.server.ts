import { env } from "cloudflare:workers";
import {
  deleteCookie,
  getCookie,
  setCookie,
} from "@tanstack/react-start/server";
import type { Role, Unit, Viewer } from "@/lib/domain";
import { UserError } from "./errors";
import { hashPin, randomToken, sha256, verifyPin } from "./pin";

const COOKIE = "__Host-hcga-session";
const COOKIE_OPTIONS = {
  httpOnly: true,
  path: "/",
  sameSite: "lax",
  secure: true,
} as const;
const SESSION_MS = 12 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
/** One message for every cause, so nobody can probe which NRPs exist. */
const SIGN_IN_FAILED =
  "That NRP and PIN don't match, or the account is locked. After 5 wrong PINs, wait 15 minutes or ask HCGA for help.";
const DUMMY_HASH = `${"0".repeat(32)}:${"0".repeat(64)}`;

interface AccountRow {
  covers_ga: number;
  covers_hc: number;
  department: string;
  id: number;
  must_change_pin: number;
  name: string;
  nrp: string;
  phone: string;
  role: Role;
}

export function unitsOf(row: { covers_ga: number; covers_hc: number }) {
  const units: Unit[] = [];
  if (row.covers_hc) {
    units.push("HC");
  }
  if (row.covers_ga) {
    units.push("GA");
  }
  return units;
}

export async function readViewer(): Promise<Viewer | null> {
  const token = getCookie(COOKIE);
  if (!token) {
    return null;
  }
  const row = await env.DB.prepare(
    `SELECT a.id, a.nrp, a.name, a.department, a.phone, a.role, a.covers_hc, a.covers_ga, a.must_change_pin
     FROM sessions s JOIN accounts a ON a.id = s.account_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND a.active = 1`
  )
    .bind(await sha256(token), Date.now())
    .first<AccountRow>();
  return row
    ? {
        department: row.department,
        id: row.id,
        mustChangePin: row.must_change_pin === 1,
        name: row.name,
        nrp: row.nrp,
        phone: row.phone,
        role: row.role,
        units: unitsOf(row),
      }
    : null;
}

async function startSession(accountId: number) {
  const token = randomToken();
  await env.DB.prepare(
    "INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)"
  )
    .bind(await sha256(token), accountId, Date.now() + SESSION_MS)
    .run();
  setCookie(COOKIE, token, { ...COOKIE_OPTIONS, maxAge: SESSION_MS / 1000 });
}

export async function signIn(nrp: string, pin: string) {
  const now = Date.now();
  // Count the attempt before checking the PIN, so parallel guesses cannot slip past the limit.
  const account = await env.DB.prepare(
    `UPDATE accounts
     SET failed_attempts = CASE WHEN locked_until IS NULL THEN failed_attempts + 1 ELSE 1 END,
         locked_until = CASE WHEN locked_until IS NULL AND failed_attempts + 1 >= ? THEN ? END
     WHERE nrp = ? AND active = 1 AND (locked_until IS NULL OR locked_until <= ?)
     RETURNING id, pin_hash`
  )
    .bind(MAX_ATTEMPTS, now + LOCK_MS, nrp, now)
    .first<{ id: number; pin_hash: string }>();
  const matches = await verifyPin(
    pin,
    account?.pin_hash ?? DUMMY_HASH,
    env.PIN_PEPPER
  );
  if (!(account && matches)) {
    throw new UserError(SIGN_IN_FAILED);
  }
  await env.DB.prepare(
    "UPDATE accounts SET failed_attempts = 0, locked_until = NULL, last_login_at = ? WHERE id = ?"
  )
    .bind(now, account.id)
    .run();
  await startSession(account.id);
}

export async function signOut() {
  const token = getCookie(COOKIE);
  if (token) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(await sha256(token))
      .run();
  }
  deleteCookie(COOKIE, COOKIE_OPTIONS);
}

export async function changePin(
  viewer: Viewer,
  currentPin: string,
  newPin: string
) {
  if (newPin === currentPin) {
    throw new UserError("Choose a PIN that differs from your current one.");
  }
  if (new Set(newPin).size === 1 || "01234567890 9876543210".includes(newPin)) {
    throw new UserError("That PIN is too easy to guess. Choose another one.");
  }
  // A signed-in phone left unattended must not allow unlimited PIN guesses.
  const now = Date.now();
  const row = await env.DB.prepare(
    `UPDATE accounts SET failed_attempts = failed_attempts + 1
     WHERE id = ? AND failed_attempts < ? RETURNING pin_hash`
  )
    .bind(viewer.id, MAX_ATTEMPTS)
    .first<{ pin_hash: string }>();
  if (!row) {
    await env.DB.batch([
      env.DB.prepare("UPDATE accounts SET locked_until = ? WHERE id = ?").bind(
        now + LOCK_MS,
        viewer.id
      ),
      env.DB.prepare("DELETE FROM sessions WHERE account_id = ?").bind(
        viewer.id
      ),
    ]);
    throw new UserError("Too many wrong PINs. Sign in again in 15 minutes.");
  }
  if (!(await verifyPin(currentPin, row.pin_hash, env.PIN_PEPPER))) {
    throw new UserError("Your current PIN is not correct.");
  }
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE accounts SET pin_hash = ?, must_change_pin = 0, failed_attempts = 0, locked_until = NULL WHERE id = ?"
    ).bind(await hashPin(newPin, env.PIN_PEPPER), viewer.id),
    // Every other device has to sign in again with the new PIN.
    env.DB.prepare("DELETE FROM sessions WHERE account_id = ?").bind(viewer.id),
  ]);
  await startSession(viewer.id);
}
