import crypto from 'node:crypto';

export function readEncryptionKeyBuffer(rawKey: string | undefined): Buffer | null {
  const normalized = (rawKey || '').trim().replace(/^["']|["']$/g, '').trim();
  if (normalized.length < 32) return null;
  if (/^[0-9a-fA-F]{64}$/.test(normalized)) {
    return Buffer.from(normalized, 'hex');
  }
  return crypto.createHash('sha256').update(normalized).digest();
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyPaystackSignatureHex(rawBody: string, signatureHeader: string | null, secret: string): boolean {
  if (!signatureHeader || !secret) return false;
  const computed = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  return safeTimingEqual(computed.toLowerCase(), signatureHeader.trim().toLowerCase());
}

export function decryptSecretValue(payload: string | null | undefined, rawKey: string | undefined): string | null {
  if (!payload) return null;
  const key = readEncryptionKeyBuffer(rawKey);
  if (!key) return null;
  try {
    const parts = payload.split(':');
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function verifyScryptPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!storedHash || !storedHash.startsWith('scrypt:')) {
      resolve(false);
      return;
    }
    const parts = storedHash.split(':');
    if (parts.length !== 3) {
      resolve(false);
      return;
    }
    const [, salt, keyHex] = parts;
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) {
        resolve(false);
        return;
      }
      const keyBuf = Buffer.from(keyHex, 'hex');
      if (keyBuf.length !== derivedKey.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(keyBuf, derivedKey));
    });
  });
}

export function hashScryptPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(`scrypt:${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function encryptSecretValue(plaintext: string, rawKey: string | undefined): string | null {
  const key = readEncryptionKeyBuffer(rawKey);
  if (!key) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function generateReference(prefix: 'VER' | 'WAL' | 'PAY' | 'REF'): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `NT-${prefix}-${datePart}-${randPart}`;
}
