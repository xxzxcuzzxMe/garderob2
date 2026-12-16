import { NextRequest, NextResponse } from 'next/server';
import { renderTemplate } from '@/lib/svg-templates';
import { readUpload } from '@/lib/storage';

type Params = { params: Promise<{ slug: string[] }> };

const SVG_CACHE = 'public, max-age=31536000, immutable';
const FILE_CACHE = 'public, max-age=31536000, immutable';

/**
 * /api/img/f/<имя файла>   — загруженные пользователем изображения
 * /api/img/svg/<шаблон>?c=<hex> — скетч-силуэт сид-вещей, раскрашенный в цвет вещи
 */
export async function GET(req: NextRequest, { params }: Params) {
  const { slug } = await params;
  const [kind, key] = slug ?? [];
  if (!kind || !key) return new NextResponse('Not found', { status: 404 });

  if (kind === 'f') {
    const file = await readUpload(key);
    if (!file) return new NextResponse('Not found', { status: 404 });
    return new NextResponse(new Uint8Array(file.buf), {
      headers: {
        'Content-Type': file.mime,
        'Cache-Control': FILE_CACHE,
      },
    });
  }

  if (kind === 'svg') {
    const hex = req.nextUrl.searchParams.get('c') ?? '#B4532A';
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return new NextResponse('Bad color', { status: 400 });
    const svg = renderTemplate(key, hex);
    if (!svg) return new NextResponse('Unknown template', { status: 404 });
    return new NextResponse(svg, {
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': SVG_CACHE,
      },
    });
  }

  return new NextResponse('Not found', { status: 404 });
}
