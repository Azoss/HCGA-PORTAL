/**
 * PIN hashing, shared by the Worker and the setup scripts.
 * A six-digit PIN can be guessed offline in moments, so the hash also depends on
 * PIN_PEPPER, a secret kept outside the database.
 */
// Workers rejects PBKDF2 above 100,000 iterations.
const ITERATIONS = 100_000;

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) =>
  Uint8Array.from(hex.match(/../gu) ?? [], (pair) => Number.parseInt(pair, 16));

async function derive(
  pin: string,
  salt: Uint8Array<ArrayBuffer>,
  pepper: string
) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`${pepper}:${pin}`),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { hash: "SHA-256", iterations: ITERATIONS, name: "PBKDF2", salt },
    key,
    256
  );
  return new Uint8Array(bits);
}

export async function hashPin(pin: string, pepper: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `${toHex(salt)}:${toHex(await derive(pin, salt, pepper))}`;
}

export async function verifyPin(pin: string, stored: string, pepper: string) {
  const [salt = "", expected = ""] = stored.split(":");
  const actual = toHex(await derive(pin, fromHex(salt), pepper));
  let difference = actual.length === expected.length ? 0 : 1;
  for (let index = 0; index < actual.length; index += 1) {
    difference += actual[index] === expected[index] ? 0 : 1;
  }
  return difference === 0;
}

/** A random six-digit PIN without modulo bias. */
export function randomPin(): string {
  const [value = 0] = crypto.getRandomValues(new Uint32Array(1));
  return value >= 4_294_000_000
    ? randomPin()
    : String(value % 1_000_000).padStart(6, "0");
}

export async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );
  return toHex(new Uint8Array(digest));
}

export const randomToken = () =>
  toHex(crypto.getRandomValues(new Uint8Array(32)));
