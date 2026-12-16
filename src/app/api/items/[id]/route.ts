import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { toItemDTO } from '@/lib/serialize';
import { deleteUpload } from '@/lib/storage';

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  name: z.string().trim().max(60).nullable().optional(),
  category: z
    .enum(['top', 'bottom', 'outerwear', 'dresses', 'shoes', 'accessory', 'jewelry'])
    .optional(),
  colorName: z.string().trim().min(1).max(40).optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  season: z.enum(['summer', 'winter', 'demi', 'multi']).optional(),
  note: z.string().trim().max(120).nullable().optional(),
  favorite: z.boolean().optional(),
});

export async function PATCH(req: NextRequest, { params }: Params) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'не авторизован' }, { status: 401 });
  const { id } = await params;

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'некорректные данные' }, { status: 400 });
  }

  const existing = await db.item.findFirst({ where: { id, userId } });
  if (!existing) return NextResponse.json({ error: 'вещь не найдена' }, { status: 404 });

  const item = await db.item.update({
    where: { id },
    data: parsed.data,
    include: { photos: { orderBy: { createdAt: 'asc' } } },
  });
  return NextResponse.json({ item: toItemDTO(item) });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'не авторизован' }, { status: 401 });
  const { id } = await params;

  const existing = await db.item.findFirst({ where: { id, userId } });
  if (!existing) return NextResponse.json({ error: 'вещь не найдена' }, { status: 404 });

  // удаляем вещь; образы, оставшиеся пустыми, тоже удаляем
  const photos = await db.itemPhoto.findMany({ where: { itemId: id } });
  await db.$transaction(async (tx) => {
    const lookIds = await tx.lookItem.findMany({
      where: { itemId: id },
      select: { lookId: true },
      distinct: ['lookId'],
    });
    await tx.item.delete({ where: { id } });
    for (const { lookId } of lookIds) {
      const rest = await tx.lookItem.count({ where: { lookId } });
      if (rest === 0) await tx.look.delete({ where: { id: lookId } });
    }
  });

  await Promise.all([
    deleteUpload(existing.image),
    deleteUpload(existing.thumb),
    ...photos.map((p) => Promise.all([deleteUpload(p.image), deleteUpload(p.thumb)])),
  ]);
  return NextResponse.json({ ok: true });
}
