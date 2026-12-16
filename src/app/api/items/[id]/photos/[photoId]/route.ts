import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { toItemDTO } from '@/lib/serialize';
import { deleteUpload } from '@/lib/storage';

type Params = { params: Promise<{ id: string; photoId: string }> };

async function guard(id: string, photoId: string, userId: string) {
  const item = await db.item.findFirst({
    where: { id, userId },
    include: { photos: { where: { id: photoId } } },
  });
  if (!item) return { error: 'вещь не найдена', status: 404 } as const;
  const photo = item.photos[0];
  if (!photo) return { error: 'вид вещи не найден', status: 404 } as const;
  return { item, photo } as const;
}

/** Сделать альтернативный вид главным (главное фото переезжает в виды — местами меняются). */
export async function PATCH(_req: NextRequest, { params }: Params) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'не авторизован' }, { status: 401 });
  const { id, photoId } = await params;

  const g = await guard(id, photoId, userId);
  if ('error' in g) return NextResponse.json({ error: g.error }, { status: g.status });
  const { item, photo } = g;

  try {
    // меняем местами главное фото и выбранный вид — файлы остаются на диске
    await db.$transaction([
      db.itemPhoto.update({
        where: { id: photo.id },
        data: {
          image: item.image,
          thumb: item.thumb,
          bgRemoved: item.bgRemoved,
        },
      }),
      db.item.update({
        where: { id: item.id },
        data: {
          image: photo.image,
          thumb: photo.thumb,
          bgRemoved: photo.bgRemoved,
        },
      }),
    ]);

    const fresh = await db.item.findUniqueOrThrow({
      where: { id },
      include: { photos: { orderBy: { createdAt: 'asc' } } },
    });
    return NextResponse.json({ item: toItemDTO(fresh) });
  } catch (e) {
    console.error('item photo swap error', e);
    return NextResponse.json({ error: 'не удалось сменить главное фото' }, { status: 500 });
  }
}

/** Удалить альтернативный вид вещи. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: 'не авторизован' }, { status: 401 });
  const { id, photoId } = await params;

  const g = await guard(id, photoId, userId);
  if ('error' in g) return NextResponse.json({ error: g.error }, { status: g.status });
  const { item, photo } = g;

  try {
    await db.$transaction(async (tx) => {
      // вещи в образах, использовавшие этот вид, откатываются на главное фото
      await tx.lookItem.updateMany({ where: { photoId }, data: { photoId: null } });
      await tx.itemPhoto.delete({ where: { id: photo.id } });
    });

    await Promise.all([deleteUpload(photo.image), deleteUpload(photo.thumb)]);

    const fresh = await db.item.findUniqueOrThrow({
      where: { id: item.id },
      include: { photos: { orderBy: { createdAt: 'asc' } } },
    });
    return NextResponse.json({ item: toItemDTO(fresh) });
  } catch (e) {
    console.error('item photo delete error', e);
    return NextResponse.json({ error: 'не удалось удалить вид вещи' }, { status: 500 });
  }
}
