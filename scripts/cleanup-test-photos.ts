/**
 * Чистка после ручных тестов: вещь «очки» возвращается к исходному SVG-скетчу,
 * тестовые фото-виды и файлы удаляются.
 * Запуск: bun scripts/cleanup-test-photos.ts
 */
import { PrismaClient } from "@prisma/client";
import { unlink } from "fs/promises";
import path from "path";

const db = new PrismaClient();
const UPLOAD_DIR = path.join(process.cwd(), "storage", "uploads");

function fileName(url: string): string | null {
  const m = url.match(/\/api\/img\/f\/([a-zA-Z0-9_-]+\.(?:webp|png|jpg))/);
  return m ? m[1] : null;
}

async function removeFile(url: string): Promise<void> {
  const name = fileName(url);
  if (!name) return;
  try {
    await unlink(path.join(UPLOAD_DIR, name));
    console.log("  − файл", name);
  } catch {
    /* уже нет — ок */
  }
}

async function main() {
  // вещь, которую трогали тесты (имя уже возвращено API-вызовом)
  const item = await db.item.findFirst({
    where: { name: "очки круглые золотые" },
    include: { photos: true },
  });
  if (!item) {
    console.log("тронутая тестами вещь не найдена — чистить нечего");
    return;
  }

  // удалить виды и их файлы
  for (const p of item.photos) {
    await removeFile(p.image);
    await removeFile(p.thumb);
  }
  await db.itemPhoto.deleteMany({ where: { itemId: item.id } });

  // вернуть главное фото к исходному SVG-скетчу (как в сид-данных)
  const colorHex = item.colorHex.replace("#", "%23");
  const svgUrl = `/api/img/svg/sunglasses?c=${colorHex}`;
  if (fileName(item.image)) await removeFile(item.image);
  if (fileName(item.thumb)) await removeFile(item.thumb);

  await db.item.update({
    where: { id: item.id },
    data: {
      name: "очки круглые · белый",
      image: svgUrl,
      thumb: svgUrl,
      bgRemoved: true,
    },
  });

  console.log("вещь восстановлена:", item.name, "→ очки круглые · белый");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
