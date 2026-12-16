import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_req: NextRequest, { params }: Params) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'не авторизован' }, { status: 401 });
  const { id } = await params;

  const existing = await db.look.findFirst({ where: { id, userId } });
  if (!existing) return NextResponse.json({ error: 'образ не найден' }, { status: 404 });

  await db.look.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
