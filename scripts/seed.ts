/**
 * Сид демо-данных: два пользователя, 520+ вещей (SVG-скетчи в цветах палитры)
 * и готовые образы с раскладкой на холсте. Запуск: bun scripts/seed.ts
 */
import { PrismaClient } from "@prisma/client";
import { COLORS } from "../src/lib/colors";
import { TEMPLATE_KEYS, templateCategory } from "../src/lib/svg-templates";
import type { Category, Season } from "../src/lib/types";

const db = new PrismaClient();

const NOTES: Record<string, string[]> = {
  coat: ["пальто-оверсайз", "тренч классический", "пальто из шерсти"],
  jacket: ["куртка-бомбер", "джинсовка", "косуха"],
  tshirt: ["базовая футболка", "футболка с принтом", "лонгслив"],
  shirt: ["рубашка оверсайз", "блузка шёлковая", "рубашка в полоску"],
  sweater: ["свитер крупной вязки", "джемпер мериносовый", "водолазка"],
  hoodie: ["худи базовое", "свитшот", "худи оверсайз"],
  dress: ["платье миди", "платье силуэта а", "платье льняное"],
  jumpsuit: ["комбинезон свободный", "комбинезон на straps"],
  pants: ["брюки со стрелками", "джинсы прямые", "кюлоны"],
  shorts: ["шорты льняные", "бермуды"],
  skirt: ["юбка миди", "юбка плиссе", "юбка-карандаш"],
  sneakers: ["кроссовки беговые", "кеды парусиновые", "кроссовки ретро"],
  heels: ["лодочки", "туфли на каблуке", "мюли"],
  boots: ["ботинки челси", "ботильоны", "сапоги высокие"],
  bag: ["сумка-шоппер", "клатч", "сумка кросс-боди"],
  hat: ["шляпа с полями", "панама", "кепка бейсболка"],
  scarf: ["шарф из шерсти", "палантин", "снуд"],
  sunglasses: ["очки-авиаторы", "очки круглые"],
  necklace: ["колье с кулоном", "цепь тонкая"],
  earrings: ["серьги-люстры", "серьги гвоздики"],
  bracelet: ["браслет-бэнгл", "браслет плетёный"],
};

const SEASONS_BY_TEMPLATE: Record<string, Season[]> = {
  coat: ["winter", "demi"],
  jacket: ["demi", "multi", "winter"],
  tshirt: ["summer", "multi"],
  shirt: ["demi", "multi", "summer"],
  sweater: ["winter", "demi"],
  hoodie: ["demi", "winter"],
  dress: ["summer", "demi", "multi"],
  jumpsuit: ["summer", "demi"],
  pants: ["multi", "demi", "winter"],
  shorts: ["summer"],
  skirt: ["summer", "demi", "multi"],
  sneakers: ["multi", "summer", "demi"],
  heels: ["multi", "demi", "summer"],
  boots: ["winter", "demi"],
  bag: ["multi"],
  hat: ["summer", "multi", "winter"],
  scarf: ["winter", "demi"],
  sunglasses: ["summer", "multi", "demi"],
  necklace: ["multi", "summer"],
  earrings: ["multi", "summer"],
  bracelet: ["multi"],
};

/** детерминированный ГПСЧ, чтобы демо-данные были стабильны */
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rnd: () => number, arr: T[]): T {
  return arr[Math.floor(rnd() * arr.length)];
}

function hexToUrlHex(hex: string): string {
  return `%23${hex.slice(1)}`;
}

async function seedUserItems(
  userId: string,
  targetCount: number,
  seed: number,
  startIndex: number,
) {
  const rnd = mulberry32(seed);
  const items: {
    image: string;
    thumb: string;
    category: Category;
    colorName: string;
    colorHex: string;
    season: string;
    name: string;
    favorite: boolean;
  }[] = [];

  for (let i = 0; i < targetCount; i++) {
    const template = TEMPLATE_KEYS[(startIndex + i) % TEMPLATE_KEYS.length];
    const color = COLORS[Math.floor(rnd() * COLORS.length)];
    const notes = NOTES[template] ?? ["вещь"];
    const category = (templateCategory(template) ?? "top") as Category;
    const seasonList = SEASONS_BY_TEMPLATE[template] ?? ["multi"];
    const url = `/api/img/svg/${template}?c=${hexToUrlHex(color.hex)}`;
    items.push({
      image: url,
      thumb: url,
      category,
      colorName: color.name,
      colorHex: color.hex,
      season: pick(rnd, seasonList),
      name: `${pick(rnd, notes)} · ${color.name}`,
      favorite: rnd() < 0.08,
    });
  }

  // чередуем даты создания, чтобы сортировка была живой
  const now = Date.now();
  await db.item.createMany({
    data: items.map((it, idx) => ({
      ...it,
      userId,
      createdAt: new Date(now - (targetCount - idx) * 3600_000 * 7),
    })),
  });
}

/** раскладка вещи на холсте образа (доли 0..1) */
const LAYOUT: Record<Category, { x: number; y: number; scale: number; z: number }> = {
  top: { x: 0.5, y: 0.26, scale: 0.46, z: 2 },
  outerwear: { x: 0.5, y: 0.27, scale: 0.54, z: 3 },
  bottom: { x: 0.5, y: 0.58, scale: 0.46, z: 1 },
  dresses: { x: 0.5, y: 0.42, scale: 0.5, z: 2 },
  shoes: { x: 0.5, y: 0.88, scale: 0.36, z: 1 },
  accessory: { x: 0.84, y: 0.2, scale: 0.26, z: 4 },
  jewelry: { x: 0.5, y: 0.09, scale: 0.18, z: 5 },
};

const ACC_SPOTS = [
  { x: 0.84, y: 0.2 },
  { x: 0.16, y: 0.44 },
  { x: 0.82, y: 0.6 },
];

async function main() {
  console.log("чистим базу…");
  await db.lookItem.deleteMany();
  await db.look.deleteMany();
  await db.item.deleteMany();
  await db.user.deleteMany();

  console.log("создаём пользователей…");
  const anya = await db.user.create({
    data: { email: "anya@demo.ru", name: "Аня" },
  });
  const ivan = await db.user.create({
    data: { email: "ivan@demo.ru", name: "Иван" },
  });

  console.log("наполняем гардероб ани (520 вещей)…");
  await seedUserItems(anya.id, 520, 42, 0);
  console.log("наполняем гардероб ивана (90 вещей)…");
  await seedUserItems(ivan.id, 90, 1337, 5);

  const anyaItems = await db.item.findMany({ where: { userId: anya.id } });
  const byCat = (c: Category, n: number) => {
    const list = anyaItems.filter((i) => i.category === c);
    return list[n % list.length];
  };

  console.log("собираем демо-образы…");
  const specs: {
    title: string;
    dressCode: string;
    season: string;
    palette: string;
    notes: string;
    /** [категория, индекс внутри категории] */
    picks: [Category, number][];
  }[] = [
    {
      title: "офисная классика",
      dressCode: "business",
      season: "multi",
      palette: "mono",
      notes: "стрелки, рубашка, минимум деталей",
      picks: [["top", 2], ["bottom", 0], ["shoes", 0], ["accessory", 0]],
    },
    {
      title: "выходной в парке",
      dressCode: "casual",
      season: "demi",
      palette: "contrast",
      notes: "тёплое пальто и кроссовки",
      picks: [["outerwear", 0], ["top", 0], ["bottom", 1], ["shoes", 1]],
    },
    {
      title: "свидание в центре",
      dressCode: "fancy",
      season: "demi",
      palette: "mono",
      notes: "лодочки и шёлковая блузка",
      picks: [["top", 4], ["bottom", 3], ["shoes", 3], ["jewelry", 0]],
    },
    {
      title: "вечеринка у друзей",
      dressCode: "fancy",
      season: "multi",
      palette: "dopamine",
      notes: "яркие детали решают",
      picks: [["dresses", 1], ["shoes", 4], ["accessory", 6], ["jewelry", 1]],
    },
    {
      title: "тренировка выходного дня",
      dressCode: "sport",
      season: "multi",
      palette: "contrast",
      notes: "удобно и функционально",
      picks: [["top", 10], ["bottom", 8], ["shoes", 6], ["accessory", 3]],
    },
    {
      title: "бохо на фестивале",
      dressCode: "vacation",
      season: "summer",
      palette: "dopamine",
      notes: "шляпа обязательна",
      picks: [["dresses", 0], ["shoes", 9], ["accessory", 8], ["accessory", 9]],
    },
    {
      title: "зимняя прогулка",
      dressCode: "casual",
      season: "winter",
      palette: "mono",
      notes: "многослойность — ключ",
      picks: [["outerwear", 3], ["top", 16], ["bottom", 14], ["shoes", 12]],
    },
    {
      title: "пятничный дресс-код",
      dressCode: "business",
      season: "multi",
      palette: "contrast",
      notes: "строгая классика",
      picks: [["top", 1], ["bottom", 4], ["shoes", 7], ["accessory", 11]],
    },
    {
      title: "ужин на набережной",
      dressCode: "vacation",
      season: "summer",
      palette: "mono",
      notes: "лёгкость и настроение",
      picks: [["dresses", 2], ["shoes", 2], ["jewelry", 2], ["accessory", 4]],
    },
    {
      title: "городской шик",
      dressCode: "casual",
      season: "demi",
      palette: "mono",
      notes: "челси и косуха",
      picks: [["outerwear", 2], ["bottom", 6], ["shoes", 5], ["accessory", 7]],
    },
    {
      title: "домашний уют",
      dressCode: "home",
      season: "winter",
      palette: "mono",
      notes: "свитер и ничего лишнего",
      picks: [["top", 11], ["bottom", 9], ["accessory", 9]],
    },
    {
      title: "выпускной вечер",
      dressCode: "fancy",
      season: "demi",
      palette: "contrast",
      notes: "тот самый образ",
      picks: [["dresses", 3], ["shoes", 8], ["jewelry", 3], ["accessory", 12]],
    },
  ];

  for (const spec of specs) {
    let accIdx = 0;
    const rows = spec.picks
      .map(([cat, n]) => byCat(cat, n))
      .filter((x): x is NonNullable<typeof x> => !!x)
      .map((item) => {
        const base = LAYOUT[item.category as Category];
        let { x, y, scale, z } = base;
        if (item.category === "accessory") {
          const spot = ACC_SPOTS[accIdx % ACC_SPOTS.length];
          accIdx += 1;
          x = spot.x;
          y = spot.y;
        }
        return { itemId: item.id, slot: z, x, y, scale };
      });

    await db.look.create({
      data: {
        userId: anya.id,
        title: spec.title,
        dressCode: spec.dressCode,
        season: spec.season,
        palette: spec.palette,
        notes: spec.notes,
        items: { create: rows },
      },
    });
  }

  const counts = await db.item.groupBy({ by: ["userId"], _count: true });
  const byCategory = await db.item.groupBy({ by: ["category"], _count: true });
  console.log("готово:", JSON.stringify(counts.map((c) => c._count)));
  console.log(
    "по категориям:",
    byCategory.map((c) => `${c.category}:${c._count}`).join(" "),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
