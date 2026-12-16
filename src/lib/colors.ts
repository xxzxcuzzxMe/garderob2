// Именованная палитра (12 цветов из макета) + определение доминирующего цвета изображения.
// используется на клиенте при загрузке вещи (автозаполнение тега «цвет»).

export interface NamedColor {
  name: string;
  hex: string;
  dark?: boolean; // тёмный цвет — для выбора цвета подписи поверх
}

export const COLORS: readonly NamedColor[] = [
  { name: 'чёрный', hex: '#232326', dark: true },
  { name: 'белый', hex: '#F4F2ED' },
  { name: 'серый', hex: '#9A9A9E', dark: true },
  { name: 'коричневый', hex: '#7A4E2D', dark: true },
  { name: 'красный', hex: '#C03A34', dark: true },
  { name: 'оранжевый', hex: '#D97E2B' },
  { name: 'жёлтый', hex: '#E0B54C' },
  { name: 'зелёный', hex: '#4C7A50', dark: true },
  { name: 'голубой', hex: '#A9C8DC' },
  { name: 'синий', hex: '#38548C', dark: true },
  { name: 'фиолетовый', hex: '#6C5B9E', dark: true },
  { name: 'розовый', hex: '#DE9BA8' },
] as const;

/** нейтральные (для палитры «монохром» и «контрастный») */
export const NEUTRAL_COLORS: ReadonlySet<string> = new Set(['чёрный', 'белый', 'серый', 'коричневый']);
/** яркие (для палитры «дофаминовый») */
export const BRIGHT_COLORS: ReadonlySet<string> = new Set([
  'красный',
  'оранжевый',
  'жёлтый',
  'зелёный',
  'голубой',
  'синий',
  'фиолетовый',
  'розовый',
]);
/** тёмные (для палитры «контрастный»: тёмный низ + светлый верх и наоборот) */
export const DARK_COLORS: ReadonlySet<string> = new Set(['чёрный', 'синий', 'коричневый', 'фиолетовый', 'серый', 'красный', 'зелёный']);

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

/** «Красно-взвешенное» евклидово расстояние в RGB — лучше согласуется с глазом */
function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const rMean = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db,
  );
}

export function nearestNamedColor(r: number, g: number, b: number): NamedColor {
  let best = COLORS[0];
  let bestD = Infinity;
  for (const c of COLORS) {
    const [cr, cg, cb] = hexToRgb(c.hex);
    const d = colorDistance(r, g, b, cr, cg, cb);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

/**
 * определяет доминирующий цвет содержимого изображения.
 * пиксели берутся из центральной зоны, для PNG с прозрачностью учитываются
 * только непрозрачные пиксели (после удаления фона остаётся сама вещь).
 */
export function detectDominantColor(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): NamedColor {
  const x0 = Math.floor(width * 0.25);
  const x1 = Math.ceil(width * 0.75);
  const y0 = Math.floor(height * 0.25);
  const y1 = Math.ceil(height * 0.75);

  // квантование 4х4 бит на канал — грубая гистограмма
  const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4;
      const a = data[i + 3];
      if (a < 128) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        bucket.n++;
      } else {
        buckets.set(key, { r, g, b, n: 1 });
      }
    }
  }
  if (buckets.size === 0) return COLORS[1]; // пусто — считаем белым

  let top = { r: 0, g: 0, b: 0, n: 0 };
  let topN = -1;
  for (const bucket of buckets.values()) {
    if (bucket.n > topN) {
      topN = bucket.n;
      top = bucket;
    }
  }
  const r = top.r / top.n;
  const g = top.g / top.n;
  const b = top.b / top.n;
  return nearestNamedColor(r, g, b);
}
