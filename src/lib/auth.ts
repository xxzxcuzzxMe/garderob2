import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { getToken } from 'next-auth/jwt';
import { db } from '@/lib/db';

/**
 * Аутентификация — два способа, оба проверяются в одном месте:
 *
 * 1. Google OAuth (next-auth): JWT-токен в cookie, в токене — id пользователя БД;
 * 2. «magic link» по e-mail без пароля (личное использование): HMAC-cookie.
 *
 * Второй способ остаётся резервным — Google настраивается ключами в .env.
 */

const COOKIE_NAME = 'wd_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 дней

function secret(): string {
  return (
    process.env.NEXTAUTH_SECRET ||
    process.env.AUTH_SECRET ||
    'dev-only-insecure-secret-change-me'
  );
}

/* ─────────── способ 1: next-auth (google) ─────────── */

async function nextAuthUserId(cookieHeader: string): Promise<string | null> {
  try {
    // next-auth v4 читает req.cookies (карта «имя → значение»), а не заголовок
    const cookies: Record<string, string> = {};
    for (const part of cookieHeader.split(';')) {
      const eq = part.indexOf('=');
      if (eq > 0) {
        const name = part.slice(0, eq).trim();
        const value = part.slice(eq + 1).trim();
        try {
          cookies[name] = decodeURIComponent(value);
        } catch {
          cookies[name] = value;
        }
      }
    }
    const token = await getToken({
      req: { cookies } as never,
      secret: secret(),
    });
    const uid = (token as { userId?: string } | null)?.userId;
    return typeof uid === 'string' ? uid : null;
  } catch {
    return null;
  }
}

/* ─────────── способ 2: hmac-cookie (e-mail) ─────────── */

function sign(userId: string): string {
  const mac = createHmac('sha256', secret()).update(userId).digest('base64url');
  return `${userId}.${mac}`;
}

function verify(token: string | undefined): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const userId = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  const expected = createHmac('sha256', secret()).update(userId).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return userId;
}

/* ─────────── общий интерфейс ─────────── */

export async function setSession(userId: string): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_NAME, sign(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
  // заодно завершаем next-auth-сессию (jwt в cookie): локально и на https
  jar.delete('next-auth.session-token');
  jar.delete('__Secure-next-auth.session-token');
  jar.delete('next-auth.csrf-token');
  jar.delete('__Secure-next-auth.csrf-token');
}

export async function getSessionUserId(): Promise<string | null> {
  const jar = await cookies();
  // сначала google (next-auth), затем резервный e-mail-cookie
  const viaGoogle = await nextAuthUserId(jar.toString());
  if (viaGoogle) return viaGoogle;
  return verify(jar.get(COOKIE_NAME)?.value);
}

export async function getSessionUser() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true },
  });
  return user;
}
