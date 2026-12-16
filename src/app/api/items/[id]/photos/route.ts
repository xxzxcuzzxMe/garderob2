import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { toItemDTO } from '@/lib/serialize';
import { allowedMime, saveUpload } from '@/lib/storage';
import { MAX_ITEM_PHOTOS } from '@/lib/types';

type Params = { params: Promise<{ id: string }> };

const fieldsSchema = z.object({
  bgRemoved: z.enum(['true', 'false']).optional(),
});

/** Загрузка альтернативного вида вещи (фото спереди/сзади/деталей). */
export async function POST(req: NextRequest, { params }: Params) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'не авторизован' }, { status: 401 });
  const { id } = await params;

  try {
    const existing = await db.item.findFirst({ where: { id, userId } });
    if (!existing) return NextResponse.json({ error: 'вещь не найдена' }, { status: 404 });

    const count = await db.itemPhoto.count({ where: { itemId: id } });
    if (count >= MAX_ITEM_PHOTOS) {
      return NextResponse.json(
        { error: `у вещи уже максимум видов (${MAX_ITEM_PHOTOS}) — удалите лишние` },
        { status: 409 },
      );
    }

    const form = await req.formData();
    const image = form.get('image');
    const thumb = form.get('thumb');
    if (!(image instanceof File) || !(thumb instanceof File)) {
      return NextResponse.json({ error: 'не хватает изображений' }, { status: 400 });
    }
    if (image.size > 12 * 1024 * 1024 || thumb.size > 3 * 1024 * 1024) {
      return NextResponse.json({ error: 'файл слишком большой' }, { status: 413 });
    }
    if (!allowedMime(image.type) || !allowedMime(thumb.type)) {
      return NextResponse.json({ error: 'поддерживаются только webp, png и jpeg' }, { status: 415 });
    }

    const parsed = fieldsSchema.safeParse({
      bgRemoved: form.get('bgRemoved')?.toString() ?? 'false',
    });
    if (!parsed.success) return NextResponse.json({ error: 'некорректные данные' }, { status: 400 });

    // saveUpload возвращает готовый URL: в песочнице — /api/img/f/<имя>, на Vercel — https-URL Blob CDN
    const [imageUrl, thumbUrl] = await Promise.all([saveUpload(image), saveUpload(thumb)]);

    await db.itemPhoto.create({
      data: {
        itemId: id,
        image: imageUrl,
        thumb: thumbUrl,
        bgRemoved: parsed.data.bgRemoved === 'true',
      },
    });

    const item = await db.item.findUniqueOrThrow({
      where: { id },
      include: { photos: { orderBy: { createdAt: 'asc' } } },
    });
    return NextResponse.json({ item: toItemDTO(item) }, { status: 201 });
  } catch (e) {
    console.error('item photo create error', e);
    return NextResponse.json({ error: 'не удалось сохранить вид вещи' }, { status: 500 });
  }
}
