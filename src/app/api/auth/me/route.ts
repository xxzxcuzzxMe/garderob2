import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSessionUser, getSessionUserId } from '@/lib/auth';

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({ user });
}

const patchSchema = z.object({
  name: z.string().trim().min(1, 'имя не может быть пустым').max(60, 'максимум 60 символов'),
});

/** Сохранить имя профиля (профиль живёт в БД — переживает перезапуски и вход с других устройств). */
export async function PATCH(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'не авторизован' }, { status: 401 });

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'некорректные данные' },
      { status: 400 },
    );
  }

  const user = await db.user.update({
    where: { id: userId },
    data: { name: parsed.data.name },
    select: { id: true, email: true, name: true },
  });
  return NextResponse.json({ user });
}
