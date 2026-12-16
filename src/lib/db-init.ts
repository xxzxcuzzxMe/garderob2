/**
 * Автоинициализация базы на хостинге (Postgres: Vercel + Supabase).
 *
 * Проблема, которую решает этот файл: на serverless-хостинге нет файлов,
 * поэтому база из архива туда не едет, а запускать `prisma db push` с
 * локальной машины неудобно. При первом запросе к базе мы сами создаём
 * таблицы (CREATE TABLE IF NOT EXISTS — безопасно повторять) и, если база
 * пустая, заводим аккаунт владельца, чтобы вход работал сразу.
 *
 * Для SQLite (локальный запуск) ничего не делается — там схема создаётся
 * `bun run db:push` (scripts/setup.mjs).
 */

import type { PrismaClient } from '@prisma/client';

/** аккаунт владельца: создаётся в пустой базе, чтобы вход работал сразу */
const OWNER_LOGIN = 'sssabiiinkaaa';
const OWNER_NAME = 'Сабинка';
const OWNER_PASSWORD_HASH =
  'scrypt:5d340341b404e39dd37c9fce26e576f6:d225443c597b8f6bf529ebfe0047b72bfd223ac86af3ce4441e17ac1a4dd3250fd8be611c6ae66d23253e737d0182c71143d4025542dc1195bf087f81b18a6fa';

const isPostgres = () => (process.env.DATABASE_URL ?? '').startsWith('postgres');

const STATEMENTS: string[] = [
  // ─── пользователи ───────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS "User" (
     "id" TEXT NOT NULL PRIMARY KEY,
     "email" TEXT NOT NULL,
     "name" TEXT,
     "passwordHash" TEXT,
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email")`,

  // ─── вещи ─────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS "Item" (
     "id" TEXT NOT NULL PRIMARY KEY,
     "userId" TEXT NOT NULL,
     "name" TEXT,
     "image" TEXT NOT NULL,
     "thumb" TEXT NOT NULL,
     "bgRemoved" BOOLEAN NOT NULL DEFAULT false,
     "category" TEXT NOT NULL,
     "colorName" TEXT NOT NULL,
     "colorHex" TEXT NOT NULL,
     "season" TEXT NOT NULL,
     "note" TEXT,
     "favorite" BOOLEAN NOT NULL DEFAULT false,
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "Item_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
   )`,
  `CREATE INDEX IF NOT EXISTS "Item_userId_idx" ON "Item"("userId")`,
  `CREATE INDEX IF NOT EXISTS "Item_userId_category_idx" ON "Item"("userId", "category")`,
  `CREATE INDEX IF NOT EXISTS "Item_userId_season_idx" ON "Item"("userId", "season")`,

  // ─── альтернативные виды вещей ────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS "ItemPhoto" (
     "id" TEXT NOT NULL PRIMARY KEY,
     "itemId" TEXT NOT NULL,
     "image" TEXT NOT NULL,
     "thumb" TEXT NOT NULL,
     "bgRemoved" BOOLEAN NOT NULL DEFAULT false,
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "ItemPhoto_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE
   )`,
  `CREATE INDEX IF NOT EXISTS "ItemPhoto_itemId_idx" ON "ItemPhoto"("itemId")`,

  // ─── образы ──────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS "Look" (
     "id" TEXT NOT NULL PRIMARY KEY,
     "userId" TEXT NOT NULL,
     "shareId" TEXT NOT NULL,
     "title" TEXT NOT NULL,
     "dressCode" TEXT NOT NULL,
     "season" TEXT NOT NULL,
     "palette" TEXT NOT NULL,
     "notes" TEXT,
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "Look_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Look_shareId_key" ON "Look"("shareId")`,
  `CREATE INDEX IF NOT EXISTS "Look_userId_idx" ON "Look"("userId")`,

  // ─── вещи в образе (раскладка холста) ─────────────────────────────
  `CREATE TABLE IF NOT EXISTS "LookItem" (
     "id" TEXT NOT NULL PRIMARY KEY,
     "lookId" TEXT NOT NULL,
     "itemId" TEXT NOT NULL,
     "slot" INTEGER NOT NULL DEFAULT 0,
     "x" DOUBLE PRECISION,
     "y" DOUBLE PRECISION,
     "scale" DOUBLE PRECISION,
     "photoId" TEXT,
     CONSTRAINT "LookItem_lookId_fkey" FOREIGN KEY ("lookId") REFERENCES "Look"("id") ON DELETE CASCADE ON UPDATE CASCADE,
     CONSTRAINT "LookItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE,
     CONSTRAINT "LookItem_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "ItemPhoto"("id") ON DELETE SET NULL ON UPDATE CASCADE
   )`,
  `CREATE INDEX IF NOT EXISTS "LookItem_lookId_idx" ON "LookItem"("lookId")`,
];

/** создать таблицы и (в пустой базе) аккаунт владельца; идемпотентно */
async function runInit(db: PrismaClient): Promise<void> {
  for (const sql of STATEMENTS) {
    await db.$executeRawUnsafe(sql);
  }

  // аккаунт владельца: только если его ещё нет — пароль/имя не перетираем
  try {
    await db.user.create({
      data: { email: OWNER_LOGIN, name: OWNER_NAME, passwordHash: OWNER_PASSWORD_HASH },
    });
  } catch (e) {
    // «уже есть» (P2002 — unique) — это норма при каждом холодном старте
    const code = (e as { code?: string }).code;
    if (code !== 'P2002') throw e;
  }
}

/** кэш успешной инициализации — DDL гоняется один раз на инстанс лямбды */
let ready: Promise<void> | null = null;

export function ensureDbReady(db: PrismaClient): Promise<void> {
  if (!isPostgres()) return Promise.resolve(); // sqlite — схема из db:push
  if (!ready) {
    ready = runInit(db).catch((e) => {
      ready = null; // неудача — попробуем ещё раз со следующим запросом
      throw e;
    });
  }
  return ready;
}

/**
 * Понятное сообщение для пользователя, когда база недоступна — вместо
 * безликого 500. null = ошибка не про подключение к базе.
 */
export function dbConnectProblem(e: unknown): string | null {
  const msg = e instanceof Error ? e.message : String(e);
  if (
    msg.includes('Environment variable not found') ||
    msg.includes('DATABASE_URL') ||
    msg.includes('Can\'t reach database server') ||
    msg.includes('Timed out fetching') ||
    msg.includes('Connection terminated') ||
    msg.includes('database does not exist')
  ) {
    return 'база данных не подключена: задайте переменную DATABASE_URL на хостинге ' +
      '(инструкция — README, раздел «деплой»).';
  }
  return null;
}
