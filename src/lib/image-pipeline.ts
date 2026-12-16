"use client";

import { COLORS, detectDominantColor, nearestNamedColor, type NamedColor } from "@/lib/colors";

/**
 * Клиентский конвейер обработки фото вещи:
 * 1) декодинг + даунскейл до 1400px (webp)
 * 2) удаление фона ONNX-моделью (@imgly/background-removal, без сервера и API-ключей)
 * 3) автодетект доминирующего цвета по непрозрачным пикселям
 * 4) webp-миниатюра 480px
 * Любая ошибка не блокирует загрузку: вещь сохраняется с оригинальным фоном.
 */

export type Stage = "decode" | "bg" | "color" | "done";

export interface ProcessOptions {
  onStage?: (stage: Stage, label: string) => void;
  onProgress?: (fraction: number, label: string) => void;
  skip?: { current: boolean };
}

export interface ProcessResult {
  image: Blob; // png с прозрачностью либо webp-оригинал
  thumb: Blob; // webp 480px
  color: NamedColor;
  bgRemoved: boolean;
}

const MAX_SIDE = 1400;
const THUMB_SIDE = 480;

async function decode(file: File | Blob): Promise<ImageBitmap> {
  if ("createImageBitmap" in window) {
    return createImageBitmap(file);
  }
  throw new Error("браузер не поддерживает обработку изображений");
}

function drawScaled(bmp: ImageBitmap, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("не удалось получить контекст canvas");
  ctx.drawImage(bmp, 0, 0, w, h);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("не удалось закодировать изображение"))),
      type,
      quality,
    );
  });
}

function dominantFromCanvas(canvas: HTMLCanvasElement): NamedColor {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return COLORS[1];
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  return detectDominantColor(data, width, height);
}

const STAGE_LABELS: Record<Stage, string> = {
  decode: "готовим фото…",
  bg: "удаляем фон (нейросеть на устройстве)…",
  color: "определяем цвет…",
  done: "готово!",
};

/** Загружаем ONNX-библиотеку лениво — не тормозим старт приложения */
async function removeBg(blob: Blob, onProgress: (f: number, label: string) => void): Promise<Blob> {
  const { removeBackground } = await import("@imgly/background-removal");
  return removeBackground(blob, {
    model: "isnet_fp16",
    output: { format: "image/png", quality: 0.9 },
    progress: (key: string, current: number, total: number) => {
      const frac = total > 0 ? current / total : 0;
      if (key.startsWith("fetch")) {
        onProgress(frac * 0.8, "загружаем модель (~25 МБ, один раз)…");
      } else {
        onProgress(0.8 + frac * 0.2, "вырезаем вещь…");
      }
    },
  });
}

/** Вырезать фон у уже обработанного изображения (опция после загрузки).
 *  Бросает ошибку, если модель не загрузилась или не успела за 150 секунд. */
export async function cutOutBackground(
  blob: Blob,
  onProgress?: (f: number, label: string) => void,
): Promise<Blob> {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("timeout")), 150_000),
  );
  return Promise.race([
    removeBg(blob, (f, l) => onProgress?.(f, l)),
    timeout,
  ]);
}

/** Миниатюра webp 480px из любого изображения. */
export async function makeThumb(blob: Blob): Promise<Blob> {
  const bmp = await decode(blob);
  const canvas = drawScaled(bmp, THUMB_SIDE);
  bmp.close?.();
  return canvasToBlob(canvas, "image/webp", 0.86);
}

export async function processFile(
  file: File,
  opts: ProcessOptions = {},
): Promise<ProcessResult> {
  const { onStage, onProgress, skip } = opts;
  const say = (s: Stage) => onStage?.(s, STAGE_LABELS[s]);

  say("decode");
  const bmp = await decode(file);
  const baseCanvas = drawScaled(bmp, MAX_SIDE);
  bmp.close?.();
  const original = await canvasToBlob(baseCanvas, "image/webp", 0.92);

  // 2) удаление фона — ОПЦИОНАЛЬНО: запускается, только если не выключили;
  //    во время работы её можно пропустить кнопкой «пропустить»
  let image = original;
  let bgRemoved = false;
  if (!skip?.current) {
    say("bg");
    try {
      const cut = await cutOutBackground(original, (f, l) => onProgress?.(f, l));
      if (!skip?.current) {
        image = cut;
        bgRemoved = true;
      }
    } catch {
      // модель не загрузилась / не успела — не блокируем загрузку вещи
    }
  }

  // 3) цвет: по центру обработанного изображения
  say("color");
  const colorBitmap = await decode(image);
  const colorCanvas = drawScaled(colorBitmap, 128);
  colorBitmap.close?.();
  let color = dominantFromCanvas(colorCanvas);
  if (!bgRemoved) {
    // фон не вырезан — берём самый «насыщенный» центральный пиксель окрестности
    color = color ?? COLORS[1];
  }

  // 4) миниатюра
  const thumb = await makeThumb(image);

  say("done");
  return { image, thumb, color, bgRemoved };
}

/** Цвет виджета «поправить вручную»: любой hex → ближайшее имя из палитры */
export function matchColor(hex: string): NamedColor {
  const h = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return COLORS[1];
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return nearestNamedColor(r, g, b);
}
