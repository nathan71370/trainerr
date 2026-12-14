// The members' AI keys are kept encrypted (AES-256-GCM): the database alone does not give them away.
//
// The encryption key comes from SECRET_KEY (any string of 16+ characters, stretched with scrypt). Whoever holds
// both the database and that secret can read the keys: this protects a copied or leaked database, a backup
// kept elsewhere, not a compromised server.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

/** Seals a member's key for one account (the account id is bound to the ciphertext: a row moved to another account does not open). */
export type KeyBox = {
  seal(plain: string, userId: number): Uint8Array;
  /** The key, or null when it cannot be read (another secret, a damaged or tampered value). Never throws. */
  open(sealed: Uint8Array, userId: number): string | null;
};

const VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** Fixed salt: the secret is the only input; it only has to turn any string into 32 well-spread bytes. */
const SALT = 'trainerr-ai-keys-v1';

const aad = (userId: number) => Buffer.from(`trainerr-ai-key:${userId}`);

/** A box on a 32-byte key. */
export function keyBoxOf(key: Uint8Array): KeyBox {
  if (key.length !== 32) throw new Error('the AI key encryption key must be 32 bytes');
  const k = Buffer.from(key);
  return {
    seal(plain, userId) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv('aes-256-gcm', k, iv);
      cipher.setAAD(aad(userId));
      const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), body]);
    },
    open(sealed, userId) {
      try {
        const b = Buffer.from(sealed);
        if (b.length < 1 + IV_BYTES + TAG_BYTES + 1 || b[0] !== VERSION) return null;
        const iv = b.subarray(1, 1 + IV_BYTES);
        const tag = b.subarray(1 + IV_BYTES, 1 + IV_BYTES + TAG_BYTES);
        const decipher = createDecipheriv('aes-256-gcm', k, iv);
        decipher.setAAD(aad(userId));
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(b.subarray(1 + IV_BYTES + TAG_BYTES)), decipher.final()]).toString('utf8');
      } catch {
        return null;
      }
    },
  };
}

/** A box whose key is derived from a secret string (SECRET_KEY). */
export const keyBoxFromSecret = (secret: string): KeyBox => keyBoxOf(scryptSync(secret, SALT, 32));

/** The server's box: only with SECRET_KEY of at least 16 characters, otherwise null (the AI coach is off). */
export const MIN_SECRET = 16;
export const serverKeyBox = (secret: string | undefined): KeyBox | null =>
  secret && secret.length >= MIN_SECRET ? keyBoxFromSecret(secret) : null;
