// SVG-скетчи одежды в стиле макета (линии + заливка цветом вещи).
// Отдаются через /api/img/svg/<template>?c=<hex>, используются сидом.

import type { Category } from './types';

type Path = { d: string; fill?: boolean; white?: boolean; width?: number };

interface Template {
  category: Category;
  paths: Path[];
  circles?: { cx: number; cy: number; r: number; white?: boolean }[];
}

const T: Record<string, Template> = {
  coat: {
    category: 'outerwear',
    paths: [
      // силуэт-крест, как на макете
      { d: 'M158 108 L354 108 L354 146 L440 146 L440 232 L354 232 L354 448 L158 448 L158 232 L72 232 L72 146 L158 146 Z' },
      { d: 'M216 108 L256 152 L296 108', fill: false, white: true },
      { d: 'M158 292 L354 292', fill: false, white: true, width: 6 },
      { d: 'M196 330 L196 404 M316 330 L316 404', fill: false, white: true, width: 5 },
    ],
    circles: [
      { cx: 256, cy: 196, r: 7 },
      { cx: 256, cy: 250, r: 7 },
      { cx: 256, cy: 340, r: 7 },
    ],
  },
  jacket: {
    category: 'outerwear',
    paths: [
      { d: 'M158 108 L354 108 L354 144 L432 144 L432 224 L354 224 L354 376 L158 376 L158 224 L72 224 L72 144 L158 144 Z' },
      { d: 'M216 108 L256 148 L296 108', fill: false, white: true },
      { d: 'M256 148 L256 376', fill: false, white: true, width: 5 },
    ],
  },
  tshirt: {
    category: 'top',
    paths: [
      { d: 'M188 92 L216 72 Q256 96 296 72 L324 92 L384 150 L338 198 L326 180 L326 436 L186 436 L186 180 L174 198 L128 150 Z' },
      { d: 'M216 72 Q256 106 296 72', fill: false, white: true },
    ],
  },
  shirt: {
    category: 'top',
    paths: [
      { d: 'M188 92 L216 72 Q256 96 296 72 L324 92 L384 150 L338 198 L326 180 L326 436 L186 436 L186 180 L174 198 L128 150 Z' },
      { d: 'M216 72 L256 116 L296 72', fill: false, white: true },
      { d: 'M256 116 L256 436', fill: false, white: true, width: 5 },
    ],
  },
  sweater: {
    category: 'top',
    paths: [
      { d: 'M186 96 L216 74 Q256 94 296 74 L326 96 L352 118 L386 268 L334 282 L318 196 L318 444 L194 444 L194 196 L178 282 L126 268 L160 118 Z' },
      { d: 'M226 74 Q256 100 286 74', fill: false, white: true },
      { d: 'M194 420 L318 420', fill: false, white: true, width: 6 },
    ],
  },
  hoodie: {
    category: 'top',
    paths: [
      { d: 'M186 96 L216 74 Q256 94 296 74 L326 96 L352 118 L386 268 L334 282 L318 196 L318 444 L194 444 L194 196 L178 282 L126 268 L160 118 Z' },
      { d: 'M196 96 Q256 34 316 96', fill: false },
      { d: 'M240 100 L240 148 M272 100 L272 148', fill: false, white: true, width: 5 },
      { d: 'M216 356 L296 356 L296 416 L216 416 Z', fill: false, white: true },
    ],
  },
  pants: {
    category: 'bottom',
    paths: [
      { d: 'M190 88 L322 88 L340 190 L314 452 L272 452 L256 250 L240 452 L198 452 L172 190 Z' },
      { d: 'M186 124 L326 124', fill: false, white: true, width: 6 },
      { d: 'M256 124 L256 196', fill: false, white: true, width: 5 },
    ],
  },
  shorts: {
    category: 'bottom',
    paths: [
      { d: 'M190 88 L322 88 L338 190 L312 300 L268 300 L256 216 L244 300 L200 300 L174 190 Z' },
      { d: 'M186 124 L326 124', fill: false, white: true, width: 6 },
    ],
  },
  skirt: {
    category: 'bottom',
    paths: [
      { d: 'M198 116 L314 116 L370 404 L142 404 Z' },
      { d: 'M190 108 L322 108 L318 148 L194 148 Z' },
      { d: 'M256 148 L256 404 M226 148 L206 404 M286 148 L306 404', fill: false, white: true, width: 5 },
    ],
  },
  sneakers: {
    category: 'shoes',
    paths: [
      { d: 'M100 344 Q112 272 190 254 L300 254 Q352 264 388 320 L388 344 Q420 346 428 366 L428 392 Q260 412 84 392 L84 362 Q90 346 100 344 Z' },
      { d: 'M84 362 Q260 382 428 366', fill: false, white: true, width: 6 },
      { d: 'M186 306 L236 274 M206 328 L256 296', fill: false, white: true, width: 6 },
      { d: 'M388 320 Q412 330 424 350', fill: false, white: true, width: 5 },
    ],
  },
  heels: {
    category: 'shoes',
    paths: [
      { d: 'M118 356 Q190 330 250 312 Q322 290 386 316 Q414 328 410 352 Q398 370 338 374 L128 386 Q110 372 118 356 Z' },
      { d: 'M368 362 L382 438 L402 432 L388 356 Z' },
      { d: 'M250 312 Q300 322 338 360', fill: false, white: true, width: 6 },
    ],
  },
  boots: {
    category: 'shoes',
    paths: [
      { d: 'M206 116 L292 116 L292 320 L340 320 Q392 328 402 362 L402 408 L206 408 Z' },
      { d: 'M206 408 L402 408', fill: false, white: true, width: 6 },
      { d: 'M206 296 L292 296', fill: false, white: true, width: 6 },
      { d: 'M206 330 L292 330', fill: false, white: true, width: 5 },
    ],
  },
  bag: {
    category: 'accessory',
    paths: [
      { d: 'M168 216 L344 216 Q352 216 352 224 L352 392 Q352 400 344 400 L168 400 Q160 400 160 392 L160 224 Q160 216 168 216 Z' },
      { d: 'M204 216 Q256 116 308 216', fill: false },
      { d: 'M236 216 L236 244 L276 244 L276 216', fill: false, white: true },
    ],
  },
  hat: {
    category: 'accessory',
    paths: [
      { d: 'M200 296 L200 210 Q200 140 256 140 Q312 140 312 210 L312 296 Z' },
      { d: 'M120 300 Q256 268 392 300 Q256 372 120 300 Z' },
      { d: 'M200 262 L312 262', fill: false, white: true, width: 6 },
    ],
  },
  scarf: {
    category: 'accessory',
    paths: [
      { d: 'M212 96 Q256 66 300 96 Q342 128 300 160 L212 160 Q170 128 212 96 Z' },
      { d: 'M222 160 L204 400 L246 400 L254 160 Z' },
      { d: 'M290 160 L308 400 L266 400 L258 160 Z' },
      { d: 'M210 404 L206 428 M228 404 L226 430 M242 404 L240 426 M296 404 L298 428 M312 404 L316 428 M278 404 L280 426', fill: false, white: true, width: 5 },
    ],
  },
  sunglasses: {
    category: 'accessory',
    paths: [
      { d: 'M104 218 L228 218 Q236 218 236 226 L236 286 Q236 296 226 296 L114 296 Q104 296 104 286 L104 226 Q104 218 104 218 Z' },
      { d: 'M284 218 L408 218 Q416 218 416 226 L416 286 Q416 296 406 296 L294 296 Q284 296 284 286 L284 226 Q284 218 284 218 Z' },
      { d: 'M236 234 Q256 216 284 234', fill: false },
      { d: 'M104 226 L64 204 M416 226 L456 204', fill: false },
      { d: 'M128 238 L184 238 M308 238 L364 238', fill: false, white: true, width: 5 },
    ],
  },
  dress: {
    category: 'dresses',
    paths: [
      { d: 'M216 96 L296 96 L312 210 L368 444 L144 444 L200 210 Z' },
      { d: 'M226 96 Q256 130 286 96', fill: false, white: true },
      { d: 'M200 210 L312 210', fill: false, white: true, width: 6 },
    ],
  },
  jumpsuit: {
    category: 'dresses',
    paths: [
      { d: 'M212 96 L300 96 L316 250 L336 452 L280 452 L256 300 L232 452 L176 452 L196 250 Z' },
      { d: 'M224 96 Q256 126 288 96', fill: false, white: true },
      { d: 'M196 250 L316 250', fill: false, white: true, width: 6 },
      { d: 'M256 130 L256 250', fill: false, white: true, width: 5 },
    ],
  },
  necklace: {
    category: 'jewelry',
    paths: [
      { d: 'M132 132 Q256 330 380 132', fill: false, width: 12 },
    ],
    circles: [
      { cx: 256, cy: 316, r: 30 },
      { cx: 256, cy: 316, r: 12, white: true },
    ],
  },
  earrings: {
    category: 'jewelry',
    paths: [
      { d: 'M186 118 Q186 160 186 186', fill: false, width: 10 },
      { d: 'M326 118 Q326 160 326 186', fill: false, width: 10 },
    ],
    circles: [
      { cx: 186, cy: 228, r: 30 },
      { cx: 326, cy: 228, r: 30 },
      { cx: 186, cy: 228, r: 12, white: true },
      { cx: 326, cy: 228, r: 12, white: true },
    ],
  },
  bracelet: {
    category: 'jewelry',
    paths: [],
    circles: [
      { cx: 256, cy: 256, r: 112 },
      { cx: 256, cy: 256, r: 76, white: true },
    ],
  },
};

export type TemplateKey = keyof typeof T;

export const TEMPLATE_KEYS = Object.keys(T) as TemplateKey[];

export function templateCategory(key: string): Category | null {
  return T[key]?.category ?? null;
}

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Собирает финальный SVG: заливка цветом вещи + контур, контрастный к заливке. */
export function renderTemplate(key: string, fillHex: string): string | null {
  const tpl = T[key];
  if (!tpl) return null;
  const lum = luminance(fillHex);
  const ink = lum > 0.5 ? 'rgba(28,22,16,0.45)' : 'rgba(250,246,240,0.55)';
  const detail = lum > 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(28,22,16,0.45)';
  const fill = `fill="${fillHex}" fill-opacity="0.92"`;

  const body = tpl.paths
    .map((p) => {
      const stroke = p.white ? detail : ink;
      if (p.fill === false) {
        return `<path d="${p.d}" fill="none" stroke="${stroke}" stroke-width="${p.width ?? 8}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      return `<path d="${p.d}" ${fill} stroke="${ink}" stroke-width="8" stroke-linejoin="round"/>`;
    })
    .join('\n');

  const circles = (tpl.circles ?? [])
    .map((c) => {
      if (c.white) {
        return `<circle cx="${c.cx}" cy="${c.cy}" r="${c.r}" fill="${detail}"/>`;
      }
      return `<circle cx="${c.cx}" cy="${c.cy}" r="${c.r}" ${fill} stroke="${ink}" stroke-width="6"/>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-hidden="true">\n${body}\n${circles}\n</svg>`;
}
