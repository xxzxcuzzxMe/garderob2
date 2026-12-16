import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { toItemDTO } from '@/lib/serialize';
import { allowedMime, saveUpload } from '@/lib/storage';

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'не авторизован' }, { status: 401 });

  const items = await db.item.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: { photos: { orderBy: { createdAt: 'asc' } } },
  });
  return NextResponse.json({ items: items.map(toItemDTO) });
}

const fieldsSchema = z.object({
  name: z.string().trim().max(60).optional().or(z.literal('')),
  category: z.enum(['top', 'bottom', 'outerwear', 'dresses', 'shoes', 'accessory', 'jewelry']),
  colorName: z.string().trim().min(1).max(40),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  season: z.enum(['summer', 'winter', 'demi', 'multi']),
  note: z.string().trim().max(120).optional().or(z.literal('')),
  bgRemoved: z.enum(['true', 'false']).optional(),
});

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'не авторизован' }, { status: 401 });

  try {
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
      name: form.get('name') ?? '',
      category: form.get('category'),
      colorName: form.get('colorName'),
      colorHex: form.get('colorHex'),
      season: form.get('season'),
      note: form.get('note') ?? '',
      bgRemoved: form.get('bgRemoved')?.toString() ?? 'false',
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'некорректные теги' },
        { status: 400 },
      );
    }
    const f = parsed.data;

    // saveUpload возвращает готовый URL: в песочнице — /api/img/f/<имя>, на Vercel — https-URL Blob CDN
    const [imageUrl, thumbUrl] = await Promise.all([saveUpload(image), saveUpload(thumb)]);

    const item = await db.item.create({
      data: {
        userId,
        name: f.name || null,
        image: imageUrl,
        thumb: thumbUrl,
        bgRemoved: f.bgRemoved === 'true',
        category: f.category,
        colorName: f.colorName,
        colorHex: f.colorHex,
        season: f.season,
        note: f.note || null,
      },
      include: { photos: true },
    });
    return NextResponse.json({ item: toItemDTO(item) }, { status: 201 });
  } catch (e) {
    console.error('item create error', e);
    return NextResponse.json({ error: 'не удалось сохранить вещь' }, { status: 500 });
  }
}
