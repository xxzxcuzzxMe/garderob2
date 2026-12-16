import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

/**
 * Хэширование паролей встроенным scrypt (node:crypto) — без внешних
 * зависимостей, работает и под bun. Формат хранения:
 *   scrypt:<salt-hex>:<hash-hex>
 */

const KEY_LEN = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, KEY_LEN).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  try {
    const expected = scryptSync(password, salt, KEY_LEN);
    const actual = Buffer.from(hex, 'hex');
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
