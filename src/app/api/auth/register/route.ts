import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { setSession } from '@/lib/auth';
import { hashPassword } from '@/lib/password';
import { dbConnectProblem, ensureDbReady } from '@/lib/db-init';

const USERNAME = /^[a-zA-Z0-9_.-]{3,60}$/; // логин без домена: sssabiiinkaa
const isLogin = (v: string) => USERNAME.test(v) || /@/.test(v);

const schema = z.object({
  login: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => isLogin(v), 'логин — 3–60 символов латиницей/цифрами либо e-mail'),
  password: z.string().min(6, 'пароль — минимум 6 символов').max(200),
  name: z.string().trim().max(60).optional().or(z.literal('')),
});

/**
 * Регистрация: логин (имя пользователя или e-mail) + пароль (+ имя).
 *
 * Особый случай: логин уже есть, но пароль не задан (аккаунт из google-входа)
 * — тогда просто устанавливаем пароль, все вещи и образы пользователя
 * остаются на месте.
 */
export async function POST(req: NextRequest) {
  try {
    await ensureDbReady(db);
    const json = await req.json();
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'некорректные данные' },
        { status: 400 },
      );
    }
    const { login, password, name } = parsed.data;

    const passwordHash = hashPassword(password);
    let user = await db.user.findUnique({ where: { email: login } });

    if (user?.passwordHash) {
      return NextResponse.json(
        { error: 'аккаунт с таким логином уже есть — попробуйте войти' },
        { status: 409 },
      );
    }

    if (user) {
      // старый аккаунт без пароля — задаём пароль, при желании обновляем имя
      user = await db.user.update({
        where: { id: user.id },
        data: { passwordHash, ...(name ? { name } : {}) },
      });
    } else {
      const fallbackName = login.split('@')[0] || 'модник';
      user = await db.user.create({
        data: { email: login, name: name || fallbackName, passwordHash },
      });
    }

    await setSession(user.id);
    return NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (e) {
    console.error('register error', e);
    const dbProblem = dbConnectProblem(e);
    return NextResponse.json(
      {
        error:
          dbProblem ??
          'не удалось зарегистрироваться, попробуйте ещё раз',
      },
      { status: 500 },
    );
  }
}
