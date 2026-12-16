/**
 * Удаляет демо-аккаунты (anya@demo.ru, ivan@demo.ru) со всеми вещами и образами
 * из локальной базы. Запуск из папки проекта:
 *
 *   bun scripts/remove-demo.ts
 *
 * (вещи/образы удалятся каскадом вместе с пользователями)
 */
import { PrismaClient } from "@prisma/client";

const DEMO_EMAILS = ["anya@demo.ru", "ivan@demo.ru"];

const db = new PrismaClient();

async function main() {
  for (const email of DEMO_EMAILS) {
    const user = await db.user.findUnique({ where: { email } });
    if (!user) {
      console.log(`• ${email} — нет в базе`);
      continue;
    }
    const items = await db.item.count({ where: { userId: user.id } });
    const looks = await db.look.count({ where: { userId: user.id } });
    await db.user.delete({ where: { id: user.id } }); // каскад: вещи, виды, образы
    console.log(`✓ удалён ${email} (${items} вещей, ${looks} образов)`);
  }
}

main()
  .catch((e) => {
    console.error("ошибка:", e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
