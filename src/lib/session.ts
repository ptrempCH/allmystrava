import crypto from 'crypto';

export interface SessionData {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch timestamp in seconds
  athlete?: {
    id: number;
    username: string | null;
    firstname: string;
    lastname: string;
    profile: string | null;
  };
}

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const SALT_LENGTH = 16;
const KEY_LENGTH = 32;
const ITERATIONS = 10000;

// Derive a 32-byte key from the secret using PBKDF2 with salt to be secure.
function deriveKey(secret: string, salt: Buffer): Buffer {
  return crypto.pbkdf2Sync(secret, salt, ITERATIONS, KEY_LENGTH, 'sha256');
}

/**
 * Encrypts a session object into a secure string.
 * Format of return: salt:iv:authTag:encryptedContent
 */
export function encryptSession(data: SessionData, secret: string): string {
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured');
  }

  const plaintext = JSON.stringify(data);
  const salt = crypto.randomBytes(SALT_LENGTH);
  const iv = crypto.randomBytes(IV_LENGTH);
  const key = deriveKey(secret, salt);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv) as crypto.CipherGCM;
  
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag().toString('hex');

  return `${salt.toString('hex')}:${iv.toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Decrypts an encrypted session string back into a SessionData object.
 * Returns null if decryption fails or session is invalid.
 */
export function decryptSession(encryptedString: string, secret: string): SessionData | null {
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured');
  }

  try {
    const parts = encryptedString.split(':');
    if (parts.length !== 4) {
      return null;
    }

    const [saltHex, ivHex, authTagHex, encryptedHex] = parts;
    const salt = Buffer.from(saltHex, 'hex');
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const encrypted = Buffer.from(encryptedHex, 'hex');
    const key = deriveKey(secret, salt);

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv) as crypto.DecipherGCM;
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, undefined, 'utf8');
    decrypted += decipher.final('utf8');

    return JSON.parse(decrypted) as SessionData;
  } catch (error) {
    // Fail silently and return null for invalid or tampered sessions
    return null;
  }
}
