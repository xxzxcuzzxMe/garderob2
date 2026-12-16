import { randomUUID } from 'crypto';
import { mkdir, writeFile, readFile, unlink } from 'fs/promises';
import path from 'path';
import { put, del } from '@vercel/blob';

/**
 * Хранилище загруженных изображений — два режима, переключаются автоматически:
 *
 * 1. прод (Vercel): задан BLOB_READ_WRITE_TOKEN → Vercel Blob (S3-CDN),
 *    saveUpload возвращает полный публичный URL вида
 *    https://<store>.public.blob.vercel-storage.com/<uuid>.webp
 * 2. песочница предпросмотра: токена нет → локальный диск storage/uploads,
 *    файлы раздаются роутом /api/img/f/<имя>; в БД хранится путь /api/img/f/<имя>
 *
 * Благодаря этому один и тот же код работает и локально, и на Vercel.
 */

const BLOB_MODE = !!process.env.BLOB_READ_WRITE_TOKEN;

const UPLOAD_DIR = path.join(process.cwd(), 'storage', 'uploads');

const MIME_TO_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

const EXT_TO_MIME: Record<string, string> = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
};

export async function ensureUploadDir(): Promise<void> {
  if (BLOB_MODE) return; // в продакшене диск не используется
  await mkdir(UPLOAD_DIR, { recursive: true });
}

export function allowedMime(mime: string): boolean {
  return mime in MIME_TO_EXT;
}

/**
 * Сохраняет файл и возвращает URL, который кладётся в БД (item.image / item.thumb / photo).
 * Локальный режим: '/api/img/f/<uuid>.<ext>' — раздаёт /api/img/[...slug].
 * Режим Blob: полный https-URL Vercel Blob (раздаётся с CDN, роут не задействуется).
 */
export async function saveUpload(file: File): Promise<string> {
  const ext = MIME_TO_EXT[file.type];
  if (!ext) throw new Error('unsupported_type');

  if (BLOB_MODE) {
    const { url } = await put(`${randomUUID()}.${ext}`, file, {
      access: 'public',
      contentType: file.type,
    });
    return url;
  }

  await ensureUploadDir();
  const name = `${randomUUID()}.${ext}`;
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(UPLOAD_DIR, name), buf);
  return `/api/img/f/${name}`;
}

/** Чтение локального файла — используется только роутом /api/img (песочница). */
export async function readUpload(name: string): Promise<{ buf: Buffer; mime: string } | null> {
  if (BLOB_MODE) return null; // в продакшене файлы лежат в Blob, не на диске
  if (!/^[a-zA-Z0-9_-]+\.(webp|png|jpg)$/.test(name)) return null; // защита от path traversal
  try {
    const buf = await readFile(path.join(UPLOAD_DIR, name));
    return { buf, mime: EXT_TO_MIME[name.split('.').pop() ?? ''] ?? 'application/octet-stream' };
  } catch {
    return null;
  }
}

/** Удаляет файл по URL, хранящемуся в БД (работает в обоих режимах). */
export async function deleteUpload(url: string): Promise<void> {
  if (!url) return;
  if (BLOB_MODE && /^https?:\/\//.test(url)) {
    try {
      await del(url);
    } catch {
      // файл мог быть удалён ранее — не критично
    }
    return;
  }
  const m = url.match(/\/api\/img\/f\/([a-zA-Z0-9_-]+\.(?:webp|png|jpg))/);
  if (!m) return;
  try {
    await unlink(path.join(UPLOAD_DIR, m[1]));
  } catch {
    // файл мог быть удалён ранее — не критично
  }
}
