import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { toLookDTO } from '@/lib/serialize';

type Params = { params: Promise<{ shareId: string }> };

/** Публичная страница образа — без авторизации (для друзей по ссылке). */
export async function GET(_req: NextRequest, { params }: Params) {
  const { shareId } = await params;
  if (!/^[a-zA-Z0-9_-]{6,}$/.test(shareId)) {
    return NextResponse.json({ error: 'некорректная ссылка' }, { status: 400 });
  }

  const look = await db.look.findUnique({
    where: { shareId },
    include: {
      items: { include: { item: { include: { photos: true } }, photo: true } },
      user: { select: { name: true } },
    },
  });
  if (!look) return NextResponse.json({ error: 'образ не найден' }, { status: 404 });

  const dto = toLookDTO(look);
  return NextResponse.json({
    look: dto,
    author: look.user.name ?? 'кто-то стильный',
  });
}
