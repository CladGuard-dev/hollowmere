import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
// 2 = Argon2id in @node-rs/argon2's Algorithm enum (a const enum, so it can't be imported under isolatedModules).
const ARGON2ID = 2;

// OWASP-recommended Argon2id parameters (19 MiB, 2 passes).
const ARGON = { algorithm: ARGON2ID, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (plain: string) => hash(plain, ARGON);
export const verifyPassword = async (stored: string, plain: string) => {
  try {
    return await verify(stored, plain);
  } catch {
    return false;
  }
};
/** A hash used purely to keep failed lookups as slow as real ones (stops account enumeration by timing). */
let dummy: Promise<string> | null = null;
export const burnPasswordTime = async (plain: string) => {
  dummy ??= hashPassword('hollowmere-timing-equaliser');
  await verifyPassword(await dummy, plain);
};

/** Opaque random token for refresh, verify and reset links. Only its SHA-256 is stored. */
export const newToken = () => randomBytes(32).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
