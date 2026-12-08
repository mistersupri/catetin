import { createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import type { IdGenerator, PasswordHasher, TokenService } from '@catetin/core';

const scryptAsync = (pw: string, salt: Buffer): Promise<Buffer> =>
  new Promise((res, rej) => scrypt(pw, salt, 64, (e, k) => (e ? rej(e) : res(k))));

export const scryptHasher: PasswordHasher = {
  async hash(plain) {
    const salt = randomBytes(16);
    return `${salt.toString('hex')}:${(await scryptAsync(plain, salt)).toString('hex')}`;
  },
  async verify(plain, stored) {
    const [saltHex, keyHex] = stored.split(':');
    if (!saltHex || !keyHex) return false;
    const expected = Buffer.from(keyHex, 'hex');
    const actual = await scryptAsync(plain, Buffer.from(saltHex, 'hex'));
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  },
};

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

/** Minimal HS256 JWT. */
export function hmacTokens(secret: string, ttlSeconds = 60 * 60 * 24 * 30, now = () => Date.now()): TokenService {
  const sig = (data: string) => b64(createHmac('sha256', secret).update(data).digest());
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  return {
    sign(userId) {
      const payload = b64(JSON.stringify({ sub: userId, exp: Math.floor(now() / 1000) + ttlSeconds }));
      return `${header}.${payload}.${sig(`${header}.${payload}`)}`;
    },
    verify(token) {
      const [h, p, s] = token.split('.');
      if (!h || !p || !s || h !== header) return null;
      const expected = Buffer.from(sig(`${h}.${p}`));
      const given = Buffer.from(s);
      if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
      try {
        const { sub, exp } = JSON.parse(Buffer.from(p, 'base64url').toString()) as { sub?: string; exp?: number };
        return sub && exp && exp * 1000 > now() ? sub : null;
      } catch {
        return null;
      }
    },
  };
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alike chars
export const uuidGenerator: IdGenerator = {
  next: () => randomUUID(),
  inviteCode: () => Array.from(randomBytes(8), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join(''),
};
