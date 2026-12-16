import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { setSession } from '@/lib/auth';

const schema = z.object({
  email: z.string().trim().toLowerCase().email('некорректный e-mail'),
  name: z.string().trim().max(60).optional().or(z.literal('')),
});

/**
 * Демо-«magic link»: в песочнице письмо не отправляется — вход сразу.
 * При подключении Supabase роут заменяется на supabase.auth.signInWithOtp.
 */
export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'некорректные данные' },
        { status: 400 },
      );
    }
    const { email, name } = parsed.data;

    let user = await db.user.findUnique({ where: { email } });
    if (!user) {
      const fallbackName = email.split('@')[0] || 'модник';
      user = await db.user.create({
        data: { email, name: name || fallbackName },
      });
    } else if (name && name !== user.name) {
      user = await db.user.update({ where: { id: user.id }, data: { name } });
    }

    await setSession(user.id);
    return NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (e) {
    console.error('login error', e);
    return NextResponse.json({ error: 'не удалось войти, попробуйте ещё раз' }, { status: 500 });
  }
}
