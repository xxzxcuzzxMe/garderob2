// Чистка тестовых данных после E2E-проверки
import { PrismaClient } from "@prisma/client";
import { unlink } from "fs/promises";

const db = new PrismaClient();

async function main() {
  const testItems = await db.item.findMany({
    where: { note: { contains: "тест" } },
  });
  for (const it of testItems) {
    await db.item.delete({ where: { id: it.id } });
    for (const url of [it.image, it.thumb]) {
      const m = url.match(/\/f\/(.+)$/);
      if (m) await unlink(`/home/z/my-project/storage/uploads/${m[1]}`).catch(() => {});
    }
    console.log("удалена тестовая вещь:", it.note);
  }
  const testLooks = await db.look.findMany({
    where: { title: { contains: "Тестовый" } },
  });
  for (const l of testLooks) {
    await db.look.delete({ where: { id: l.id } });
    console.log("удалён тестовый образ:", l.title);
  }
  const items = await db.item.count();
  const looks = await db.look.count();
  console.log(`итого: ${items} вещей, ${looks} образов`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
