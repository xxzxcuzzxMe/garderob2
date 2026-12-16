import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['warn', 'error'],
  })

// таблицы и аккаунт владельца на хостинге создаются сами: при старте сервера
// (src/instrumentation.ts) и подстраховкой в роутах входа — см. db-init.ts
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db