/**
 * Разовая миграция: прежние заметки (note) де-факто использовались как названия
 * вещей — переносим их в новое поле name, а заметку очищаем.
 * Запуск: bun scripts/migrate-name.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const moved = await db.$executeRawUnsafe(
    "UPDATE Item SET name = note, note = NULL WHERE name IS NULL AND note IS NOT NULL",
  );
  console.log(`перенесено названий: ${moved}`);

  const total = await db.item.count();
  const named = await db.item.count({ where: { name: { not: null } } });
  console.log(`вещей с названием: ${named} из ${total}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
