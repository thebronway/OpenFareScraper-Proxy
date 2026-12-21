import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt) as (
  password: crypto.BinaryLike,
  salt: crypto.BinaryLike,
  keylen: number
) => Promise<Buffer>;

const KEY_LENGTH = 64;
const SALT_BYTES = 16;

/** Hashes a password with scrypt and a random salt. Async, so the admin server keeps serving meanwhile. */
export async function hashPassword(
  password: string
): Promise<{ passwordHash: string; passwordSalt: string }> {
  const passwordSalt = crypto.randomBytes(SALT_BYTES).toString('hex');
  const derived = await scrypt(password, passwordSalt, KEY_LENGTH);
  return { passwordHash: derived.toString('hex'), passwordSalt };
}

/** Checks a password against a stored hash in constant time. */
export async function verifyPassword(
  password: string,
  storedHash: string | null,
  storedSalt: string | null
): Promise<boolean> {
  // Derive a key even when nothing is stored, so the response time does not reveal it
  const salt = storedSalt || 'no-password-set';
  const derived = await scrypt(password, salt, KEY_LENGTH);
  if (!storedHash || !storedSalt || storedHash.length !== KEY_LENGTH * 2) return false;
  const expected = Buffer.from(storedHash, 'hex');
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}
