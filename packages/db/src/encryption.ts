/**
 * AES-256-GCM encryption helper for storing secrets (API keys, passwords) in DB.
 *
 * Key derived from `BETTER_AUTH_SECRET` via scrypt — rotating BETTER_AUTH_SECRET
 * invalidates all stored ciphertext (intentional).
 *
 * Ciphertext format: `${ivHex}.${authTagHex}.${encryptedHex}`.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const SALT = 'genvid-app-settings-salt';

let cachedKey: Buffer | null = null;

function getKey(): Buffer {
  if (cachedKey) return cachedKey;
  const secret = process.env.ENCRYPTION_KEY || process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      '[encryption] ENCRYPTION_KEY/BETTER_AUTH_SECRET missing or too short (<16 chars).',
    );
  }
  cachedKey = scryptSync(secret, SALT, 32);
  return cachedKey;
}

export function encrypt(plaintext: string): string {
  if (!plaintext) return '';
  const iv = randomBytes(12); // 96-bit IV ideal for GCM
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${authTag.toString('hex')}.${encrypted.toString('hex')}`;
}

export function decrypt(ciphertext: string): string {
  if (!ciphertext) return '';
  const parts = ciphertext.split('.');
  if (parts.length !== 3) throw new Error('Invalid ciphertext format');
  const [ivHex, authTagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex!, 'hex');
  const authTag = Buffer.from(authTagHex!, 'hex');
  const encrypted = Buffer.from(encryptedHex!, 'hex');
  const decipher = createDecipheriv(ALGORITHM, getKey(), iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

export function maskSecret(value: string | null | undefined): string {
  if (!value) return '';
  if (value.length < 12) return '••••';
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}
