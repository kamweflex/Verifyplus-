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


/** Verify Paystack's timestamped webhook signature used with restricted API keys. */
export function verifyPaystackWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  signingSecret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!signatureHeader || !/^whsec_[A-Za-z0-9_-]{16,}$/.test(signingSecret)) return false;
  let timestamp: number | null = null;
  const signatures: string[] = [];
  for (const part of signatureHeader.split(',')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (name === 't') {
      if (timestamp !== null || !/^\d{1,12}$/.test(value)) return false;
      timestamp = Number(value);
    } else if (name === 'v1') {
      const colon = value.indexOf(':');
      if (colon > 0) signatures.push(value.slice(colon + 1));
    }
  }
  if (timestamp === null || Math.abs(nowSeconds - timestamp) > 300 || signatures.length === 0) return false;
  const expected = crypto.createHmac('sha512', signingSecret).update(String(timestamp) + '.' + rawBody).digest();
  for (const signature of signatures) {
    if (!/^[0-9a-f]{128}$/i.test(signature)) continue;
    const supplied = Buffer.from(signature, 'hex');
    if (supplied.length === expected.length && crypto.timingSafeEqual(expected, supplied)) return true;
  }
  return false;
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

/** Hash one-time tokens with the same SHA-256 format used by the Express auth service. */
export function hashToken(token: string): string {
  return sha256Hex(token);
}

/** Generate URL-safe cryptographically secure reset tokens. */
export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

/** Generate a fixed-width numeric OTP, including leading zeroes. */
export function generateNumericOtp(digits = 6): string {
  if (!Number.isInteger(digits) || digits < 4 || digits > 10) {
    throw new Error('OTP digit count must be between 4 and 10.');
  }
  const max = 10 ** digits;
  return String(crypto.randomInt(0, max)).padStart(digits, '0');
}

/** Match the legacy email-verification token signature format. Requires a persistent key. */
export function hmacIdentifier(value: string, rawKey: string | undefined): string | null {
  const key = readEncryptionKeyBuffer(rawKey);
  if (!key) return null;
  return crypto.createHmac('sha256', key).update(value.trim()).digest('hex');
}
