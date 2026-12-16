import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { setSession } from '@/lib/auth';
import { verifyPassword } from '@/lib/password';
import { dbConnectProblem, ensureDbReady } from '@/lib/db-init';

const USERNAME = /^[a-zA-Z0-9_.-]{3,60}$/; // логин без домена: sssabiiinkaa
const isLogin = (v: string) => USERNAME.test(v) || /@/.test(v);

const schema = z.object({
  login: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => isLogin(v), 'логин — 3–60 символов латиницей/цифрами либо e-mail'),
  password: z.string().min(1, 'введите пароль').max(200),
});

/** Вход по логину (имя пользователя или e-mail) и паролю. */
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
    const { login, password } = parsed.data;

    const user = await db.user.findUnique({ where: { email: login } });
    if (!user) {
      return NextResponse.json(
        { error: 'аккаунта с таким логином нет — сначала зарегистрируйтесь' },
        { status: 404 },
      );
    }
    if (!user.passwordHash) {
      // аккаунт, созданный google-входом: пароль задаётся «регистрацией» с этим же логином
      return NextResponse.json(
        {
          error:
            'у аккаунта ещё нет пароля — зарегистрируйтесь с тем же логином, чтобы задать его',
        },
        { status: 409 },
      );
    }
    if (!verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: 'неверный пароль' }, { status: 401 });
    }

    await setSession(user.id);
    return NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (e) {
    console.error('login error', e);
    const dbProblem = dbConnectProblem(e);
    return NextResponse.json(
      {
        error:
          dbProblem ??
          'не удалось войти, попробуйте ещё раз',
      },
      { status: 500 },
    );
  }
}
