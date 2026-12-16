"use client";

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

interface Breakpoint {
  minWidth: number;
  cols: number;
}

const DEFAULT_BREAKPOINTS: Breakpoint[] = [
  { minWidth: 0, cols: 2 },
  { minWidth: 640, cols: 3 },
  { minWidth: 1024, cols: 4 },
  { minWidth: 1536, cols: 5 },
];

interface VirtualGridProps<T> {
  items: T[];
  renderItem: (item: T, index: number) => ReactNode;
  /** первая ячейка сетки (например, плитка «добавить») */
  leading?: ReactNode;
  /** высота подписи под квадратным изображением, px */
  captionHeight?: number;
  gap?: number;
  breakpoints?: Breakpoint[];
  overscanRows?: number;
  ariaLabel: string;
  className?: string;
  emptyState?: ReactNode;
}

function columnsFor(width: number, bps: Breakpoint[]): number {
  let cols = bps[0]?.cols ?? 2;
  for (const bp of bps) if (width >= bp.minWidth) cols = bp.cols;
  return cols;
}

/**
 * Оконная виртуализация строк сетки: в DOM живут только видимые ряды (+ overscan).
 * 500+ вещей → рендерятся ~30 карточек, скролл остаётся плавным.
 */
export function VirtualGrid<T>({
  items,
  renderItem,
  leading,
  captionHeight = 52,
  gap = 16,
  breakpoints = DEFAULT_BREAKPOINTS,
  overscanRows = 3,
  ariaLabel,
  className,
  emptyState,
}: VirtualGridProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(0);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      setViewport(el.clientHeight);
      setWidth(el.clientWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onScroll = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const el = containerRef.current;
      if (el) setScrollTop(el.scrollTop);
    });
  }, []);

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const cols = columnsFor(width, breakpoints);
  const colWidth = cols > 0 && width > 0 ? (width - gap * (cols - 1)) / cols : 0;
  const cardHeight = colWidth + captionHeight;
  const rowStride = cardHeight + gap;
  const cellCount = items.length + (leading ? 1 : 0);
  const totalRows = cellCount > 0 ? Math.ceil(cellCount / cols) : 0;
  const innerHeight = Math.max(0, totalRows * rowStride - gap);

  const firstRow =
    rowStride > 0 ? Math.max(0, Math.floor(scrollTop / rowStride) - overscanRows) : 0;
  const lastRow =
    rowStride > 0
      ? Math.min(totalRows, Math.ceil((scrollTop + viewport) / rowStride) + overscanRows)
      : 0;

  const rows: ReactNode[] = [];
  if (rowStride > 0 && viewport > 0) {
    for (let r = firstRow; r < lastRow; r++) {
      const start = r * cols;
      const cells: ReactNode[] = [];
      for (let i = 0; i < cols; i++) {
        const cellIndex = start + i;
        if (cellIndex >= cellCount) break;
        if (leading && cellIndex === 0) {
          cells.push(
            <div role="gridcell" key="leading" style={{ height: cardHeight }}>
              {leading}
            </div>,
          );
          continue;
        }
        const itemIndex = cellIndex - (leading ? 1 : 0);
        const item = items[itemIndex];
        if (item === undefined) break;
        cells.push(
          <div role="gridcell" key={cellIndex} style={{ height: cardHeight }}>
            {renderItem(item, itemIndex)}
          </div>,
        );
      }
      rows.push(
        <div
          key={r}
          role="row"
          style={{
            position: "absolute",
            top: r * rowStride,
            left: 0,
            right: 0,
            height: cardHeight,
            display: "grid",
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gap,
          }}
        >
          {cells}
        </div>,
      );
    }
  }

  if (items.length === 0 && emptyState) {
    return <div className={cn("h-full", className)}>{emptyState}</div>;
  }

  return (
    <div
      ref={containerRef}
      onScroll={onScroll}
      className={cn("relative h-full overflow-y-auto overscroll-contain scroll-slim", className)}
      aria-label={ariaLabel}
    >
      <div
        role="grid"
        aria-label={`${ariaLabel}: ${items.length}`}
        aria-rowcount={cellCount}
        style={{ position: "relative", height: innerHeight }}
      >
        {rows}
      </div>
    </div>
  );
}

export const MemoVirtualGrid = memo(VirtualGrid) as typeof VirtualGrid;
