import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { toLookDTO } from '@/lib/serialize';

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'не авторизован' }, { status: 401 });

  const looks = await db.look.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: { items: { include: { item: { include: { photos: true } }, photo: true } } },
  });
  return NextResponse.json({ looks: looks.map(toLookDTO) });
}

const itemSchema = z.object({
  itemId: z.string().min(1),
  x: z.number().min(0).max(1).nullable().optional(),
  y: z.number().min(0).max(1).nullable().optional(),
  scale: z.number().min(0.02).max(1).nullable().optional(),
  photoId: z.string().min(1).nullable().optional(), // вид вещи; null = главное фото
});

const createSchema = z.object({
  title: z.string().trim().min(1, 'дайте образу название').max(80),
  dressCode: z.enum(['casual', 'business', 'sport', 'fancy', 'home', 'vacation']),
  season: z.enum(['summer', 'winter', 'demi', 'multi']),
  palette: z.enum(['mono', 'contrast', 'dopamine']),
  notes: z.string().trim().max(300).optional().or(z.literal('')),
  items: z.array(itemSchema).min(2, 'добавьте хотя бы две вещи').max(30),
});

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'не авторизован' }, { status: 401 });

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'некорректные данные' },
      { status: 400 },
    );
  }
  const { title, dressCode, season, palette, notes, items } = parsed.data;

  const own = await db.item.findMany({
    where: { userId, id: { in: items.map((i) => i.itemId) } },
    include: { photos: { select: { id: true } } },
  });
  const ownById = new Map(own.map((i) => [i.id, i]));
  if (own.length !== new Set(items.map((i) => i.itemId)).size) {
    return NextResponse.json({ error: 'среди вещей есть чужие или удалённые' }, { status: 400 });
  }
  // каждый указанный вид должен принадлежать своей вещи
  for (const li of items) {
    if (li.photoId && !ownById.get(li.itemId)?.photos.some((p) => p.id === li.photoId)) {
      return NextResponse.json({ error: 'у вещи нет такого вида' }, { status: 400 });
    }
  }
  // один и тот же вид не может попасть в образ дважды
  const seenViews = new Set(items.map((li) => `${li.itemId}:${li.photoId ?? ''}`));
  if (seenViews.size !== items.length) {
    return NextResponse.json(
      { error: 'в образе есть дубликаты — один и тот же вид вещи' },
      { status: 400 },
    );
  }

  // z-порядок = порядок в массиве
  const look = await db.look.create({
    data: {
      userId,
      title,
      dressCode,
      season,
      palette,
      notes: notes || null,
      items: {
        create: items.map((li, idx) => ({
          itemId: li.itemId,
          slot: idx,
          x: li.x ?? null,
          y: li.y ?? null,
          scale: li.scale ?? null,
          photoId: li.photoId ?? null,
        })),
      },
    },
    include: { items: { include: { item: { include: { photos: true } }, photo: true } } },
  });
  return NextResponse.json({ look: toLookDTO(look) }, { status: 201 });
}
