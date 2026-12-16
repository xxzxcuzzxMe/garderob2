"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Dices,
  Images,
  Link2,
  Loader2,
  Minus,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { api, ApiError } from "@/lib/api-client";
import { BRIGHT_COLORS, DARK_COLORS } from "@/lib/colors";
import {
  CATEGORY_LABELS,
  DRESS_CODES,
  DRESS_CODE_LABELS,
  PALETTES,
  PALETTE_LABELS,
  SEASONS,
  SEASON_LABELS,
  itemFullLabel,
  itemTitle,
  photoById,
  type DressCode,
  type ItemDTO,
  type LookDTO,
  type LookItemDTO,
  type Palette,
  type Season,
} from "@/lib/types";
import { useAppStore, type CanvasItem } from "@/store/app-store";
import { copyText, lookShareUrl } from "@/lib/share";
import { VirtualGrid } from "./VirtualGrid";
import { FiltersPanel, type ItemFilters } from "./FiltersPanel";
import { LookPreview } from "./LookPreview";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

let shuffleSeq = 0;
const shuffleUid = () => `s${++shuffleSeq}`;

/* ------------------------- браузер вещей ------------------------- */

function useFilteredItems(filters: ItemFilters) {
  const items = useAppStore((s) => s.items);
  return useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return items.filter((i) => {
      if (filters.categories.length > 0 && !filters.categories.includes(i.category))
        return false;
      if (filters.colors.length > 0 && !filters.colors.includes(i.colorName)) return false;
      if (filters.seasons.length > 0 && !filters.seasons.includes(i.season)) return false;
      if (filters.favoriteOnly && !i.favorite) return false;
      if (q) {
        const hay = [
          i.name ?? "",
          i.note ?? "",
          CATEGORY_LABELS[i.category],
          i.colorName,
          SEASON_LABELS[i.season],
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, filters]);
}

function ItemBrowser({ onPick, idPrefix }: { onPick: (item: ItemDTO) => void; idPrefix: string }) {
  const items = useAppStore((s) => s.items);
  const [filters, setFilters] = useState<ItemFilters>({
    q: "",
    categories: [],
    colors: [],
    seasons: [],
    favoriteOnly: false,
  });
  const filtered = useFilteredItems(filters);

  const patch = (p: Partial<ItemFilters>) => setFilters((f) => ({ ...f, ...p }));
  const reset = () =>
    setFilters({ q: "", categories: [], colors: [], seasons: [], favoriteOnly: false });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="max-h-[44%] shrink-0 overflow-y-auto border-b scroll-slim px-4 pb-4 pt-4">
        <FiltersPanel compact filters={filters} onChange={patch} onReset={reset} idPrefix={idPrefix} />
      </div>
      <div className="min-h-0 flex-1">
        <VirtualGrid
          items={filtered}
          captionHeight={0}
          gap={10}
          breakpoints={[
            { minWidth: 0, cols: 3 },
            { minWidth: 420, cols: 4 },
            { minWidth: 560, cols: 5 },
          ]}
          ariaLabel="вещи для добавления на холст"
          renderItem={(item) => (
            <button
              type="button"
              className="group relative block h-full w-full overflow-hidden rounded-lg border bg-card transition-all hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-sm focus-visible:border-accent focus-visible:outline-none"
              onClick={() => onPick(item)}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("application/x-wardrobe-item", item.id);
                e.dataTransfer.setData("text/plain", item.id);
                e.dataTransfer.effectAllowed = "copy";
              }}
              aria-label={`добавить: ${itemTitle(item)}`}
            >
              <img
                src={item.thumb}
                alt={itemTitle(item)}
                loading="lazy"
                decoding="async"
                className="pointer-events-none h-full w-full object-contain p-1.5"
              />
              <span className="absolute inset-x-0 bottom-0 flex justify-center bg-accent py-0.5 text-[10px] font-medium text-accent-foreground opacity-0 transition-opacity group-hover:opacity-100">
                на холст
              </span>
            </button>
          )}
          emptyState={
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
              {items.length === 0
                ? "сначала добавьте вещи в галерею"
                : "ничего не найдено — измените фильтры"}
            </div>
          }
        />
      </div>
    </div>
  );
}

/* ------------------------- холст ------------------------- */

interface BoardProps {
  canvas: CanvasItem[];
  itemsById: Map<string, ItemDTO>;
  selectedUid: string | null;
  onSelect: (uid: string | null) => void;
  onDropItem: (item: ItemDTO, x: number, y: number) => void;
}

function CanvasBoard({ canvas, itemsById, selectedUid, onSelect, onDropItem }: BoardProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const updateCanvasItem = useAppStore((s) => s.updateCanvasItem);
  const removeCanvasItem = useAppStore((s) => s.removeCanvasItem);
  const moveCanvasItem = useAppStore((s) => s.moveCanvasItem);
  const changeCanvasItemPhoto = useAppStore((s) => s.changeCanvasItemPhoto);
  const beginGesture = useAppStore((s) => s.beginCanvasGesture);
  const endGesture = useAppStore((s) => s.endCanvasGesture);
  const [photoMenuUid, setPhotoMenuUid] = useState<string | null>(null);

  const dragRef = useRef<{
    uid: string;
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    started: boolean;
  } | null>(null);
  const resizeRef = useRef<{
    uid: string;
    pointerId: number;
    startX: number;
    origScale: number;
    started: boolean;
  } | null>(null);

  const sorted = useMemo(() => [...canvas].sort((a, b) => a.z - b.z), [canvas]);

  const switchPhoto = (uid: string, photoId: string | null) => {
    const res = changeCanvasItemPhoto(uid, photoId);
    if (res === "exists") {
      toast.info("этот вид уже на холсте");
      return;
    }
    setPhotoMenuUid(null);
  };

  /* --- перетаскивание вещи --- */
  const onItemPointerDown = (e: React.PointerEvent<HTMLDivElement>, c: CanvasItem) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      uid: c.uid,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: c.x,
      origY: c.y,
      started: false,
    };
    onSelect(c.uid);
  };

  const onItemPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const board = boardRef.current;
    if (!board) return;
    const rect = board.getBoundingClientRect();
    const dx = (e.clientX - d.startX) / rect.width;
    const dy = (e.clientY - d.startY) / rect.height;
    if (!d.started && (Math.abs(dx) > 0.004 || Math.abs(dy) > 0.004)) {
      d.started = true;
      beginGesture();
    }
    if (!d.started) return;
    updateCanvasItem(d.uid, {
      x: clamp(d.origX + dx, 0.03, 0.97),
      y: clamp(d.origY + dy, 0.03, 0.97),
    });
  };

  const onItemPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      endGesture();
      dragRef.current = null;
    }
  };

  /* --- изменение размера за уголок --- */
  const onHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>, c: CanvasItem) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    resizeRef.current = {
      uid: c.uid,
      pointerId: e.pointerId,
      startX: e.clientX,
      origScale: c.scale,
      started: false,
    };
  };

  const onHandlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = resizeRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    const board = boardRef.current;
    if (!board) return;
    const rect = board.getBoundingClientRect();
    const dx = (e.clientX - r.startX) / rect.width;
    if (!r.started && Math.abs(dx) > 0.004) {
      r.started = true;
      beginGesture();
    }
    if (!r.started) return;
    updateCanvasItem(r.uid, { scale: clamp(r.origScale + dx * 2, 0.06, 1) });
  };

  const onHandlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (resizeRef.current?.pointerId === e.pointerId) {
      endGesture();
      resizeRef.current = null;
    }
  };

  /* --- клавиатура: стрелки двигают, delete убирает --- */
  const onItemKeyDown = (e: React.KeyboardEvent, c: CanvasItem) => {
    const step = e.shiftKey ? 0.06 : 0.015;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      beginGesture();
      updateCanvasItem(c.uid, {
        x: clamp(c.x + (e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0), 0.03, 0.97),
        y: clamp(c.y + (e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0), 0.03, 0.97),
      });
      endGesture();
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeCanvasItem(c.uid);
      onSelect(null);
    }
  };

  const onBoardDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const id =
      e.dataTransfer.getData("application/x-wardrobe-item") ||
      e.dataTransfer.getData("text/plain");
    const item = id ? itemsById.get(id) : undefined;
    const board = boardRef.current;
    if (!item || !board) return;
    const rect = board.getBoundingClientRect();
    onDropItem(
      item,
      clamp((e.clientX - rect.left) / rect.width, 0.05, 0.95),
      clamp((e.clientY - rect.top) / rect.height, 0.05, 0.95),
    );
  };

  return (
    <div
      ref={boardRef}
      className="relative aspect-[3/4] w-full select-none overflow-hidden rounded-2xl border bg-secondary/40 sm:h-full sm:w-auto sm:max-w-full"
      style={{ touchAction: "none" }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onBoardDrop}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onSelect(null);
      }}
      aria-label="холст образа: перетащите вещи и располагайте как угодно"
    >
      {/* вещи */}
      {sorted.map((c) => {
        const item = itemsById.get(c.itemId);
        if (!item) return null;
        const selected = c.uid === selectedUid;
        const photo = photoById(item, c.photoId);
        const src = photo?.thumb ?? item.thumb;
        const alt = itemFullLabel(item);
        const toolbarBelow = c.y < 0.2;
        return (
          <div
            key={c.uid}
            role="button"
            tabIndex={0}
            aria-label={`${alt}${selected ? ", выбрано" : ""}`}
            className={cn(
              "absolute cursor-grab rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent/70 active:cursor-grabbing",
              selected && "ring-2 ring-accent",
            )}
            style={{
              left: `${c.x * 100}%`,
              top: `${c.y * 100}%`,
              width: `${c.scale * 100}%`,
              transform: "translate(-50%, -50%)",
              zIndex: c.z,
              touchAction: "none",
            }}
            onPointerDown={(e) => onItemPointerDown(e, c)}
            onPointerMove={onItemPointerMove}
            onPointerUp={onItemPointerEnd}
            onPointerCancel={onItemPointerEnd}
            onKeyDown={(e) => onItemKeyDown(e, c)}
            onDoubleClick={() => moveCanvasItem(c.uid, "front")}
          >
            <img
              src={src}
              alt=""
              draggable={false}
              className="pointer-events-none h-auto w-full select-none object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.16)]"
            />

            {selected && (
              <>
                {/* слои и размер */}
                <div
                  className={cn(
                    "absolute left-1/2 z-50 flex -translate-x-1/2 items-center gap-0.5 rounded-full border bg-background/95 p-1 shadow-lg backdrop-blur",
                    toolbarBelow ? "top-full mt-2" : "bottom-full mb-2",
                  )}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  {item.photos.length > 0 && (
                    <ToolBtn
                      label="сменить вид вещи"
                      onClick={() =>
                        setPhotoMenuUid((u) => (u === c.uid ? null : c.uid))
                      }
                      active={photoMenuUid === c.uid}
                    >
                      <Images className="h-3.5 w-3.5" aria-hidden />
                    </ToolBtn>
                  )}
                  <ToolBtn label="на слой выше" onClick={() => moveCanvasItem(c.uid, "up")}>
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                  </ToolBtn>
                  <ToolBtn label="на слой ниже" onClick={() => moveCanvasItem(c.uid, "down")}>
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                  </ToolBtn>
                  <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />
                  <ToolBtn
                    label="увеличить"
                    onClick={() => {
                      beginGesture();
                      updateCanvasItem(c.uid, { scale: clamp(c.scale + 0.05, 0.06, 1) });
                      endGesture();
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                  </ToolBtn>
                  <ToolBtn
                    label="уменьшить"
                    onClick={() => {
                      beginGesture();
                      updateCanvasItem(c.uid, { scale: clamp(c.scale - 0.05, 0.06, 1) });
                      endGesture();
                    }}
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden />
                  </ToolBtn>
                  <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />
                  <ToolBtn label="убрать с холста" danger onClick={() => removeCanvasItem(c.uid)}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </ToolBtn>
                </div>

                {/* меню видов вещи: главное + альтернативные */}
                {item.photos.length > 0 && photoMenuUid === c.uid && (
                  <div
                    className={cn(
                      "absolute left-1/2 z-50 -translate-x-1/2 rounded-xl border bg-background/95 p-1.5 shadow-lg backdrop-blur",
                      toolbarBelow ? "top-full mt-12" : "bottom-full mb-12",
                    )}
                    onPointerDown={(e) => e.stopPropagation()}
                    role="group"
                    aria-label="виды вещи"
                  >
                    <div className="flex gap-1">
                      <button
                        type="button"
                        aria-pressed={!c.photoId}
                        aria-label="главное фото"
                        title="главное фото"
                        onClick={() => switchPhoto(c.uid, null)}
                        className={cn(
                          "h-12 w-12 overflow-hidden rounded-lg border bg-card",
                          !c.photoId ? "border-accent ring-2 ring-ring/50" : "hover:border-accent/60",
                        )}
                      >
                        <img src={item.thumb} alt="" className="h-full w-full object-contain p-0.5" />
                      </button>
                      {item.photos.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={c.photoId === p.id}
                          aria-label="альтернативный вид"
                          title="альтернативный вид"
                          onClick={() => switchPhoto(c.uid, p.id)}
                          className={cn(
                            "h-12 w-12 overflow-hidden rounded-lg border bg-card",
                            c.photoId === p.id
                              ? "border-accent ring-2 ring-ring/50"
                              : "hover:border-accent/60",
                          )}
                        >
                          <img src={p.thumb} alt="" className="h-full w-full object-contain p-0.5" />
                        </button>
                      ))}
                    </div>
                    <p className="mt-1 text-center text-[10px] text-muted-foreground">
                      вид: {c.photoId ? "альтернативный" : "главное фото"}
                    </p>
                  </div>
                )}

                {/* уголок для изменения размера */}
                <div
                  role="slider"
                  aria-label="размер вещи на холсте"
                  aria-valuenow={Math.round(c.scale * 100)}
                  aria-valuemin={6}
                  aria-valuemax={100}
                  tabIndex={0}
                  className="absolute -bottom-1 -right-1 z-50 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-background bg-accent shadow"
                  style={{ touchAction: "none" }}
                  onPointerDown={(e) => onHandlePointerDown(e, c)}
                  onPointerMove={onHandlePointerMove}
                  onPointerUp={onHandlePointerEnd}
                  onPointerCancel={onHandlePointerEnd}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                      e.preventDefault();
                      beginGesture();
                      updateCanvasItem(c.uid, { scale: clamp(c.scale - 0.05, 0.06, 1) });
                      endGesture();
                    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                      e.preventDefault();
                      beginGesture();
                      updateCanvasItem(c.uid, { scale: clamp(c.scale + 0.05, 0.06, 1) });
                      endGesture();
                    }
                  }}
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ToolBtn({
  label,
  onClick,
  danger,
  active,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors",
        active
          ? "bg-secondary text-foreground"
          : danger
            ? "hover:bg-destructive hover:text-destructive-foreground"
            : "hover:bg-secondary hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------- редактор ------------------------- */

export function GeneratorView() {
  const items = useAppStore((s) => s.items);
  const canvas = useAppStore((s) => s.canvas);
  const canvasPast = useAppStore((s) => s.canvasPast);
  const canvasFuture = useAppStore((s) => s.canvasFuture);
  const addCanvasItem = useAppStore((s) => s.addCanvasItem);
  const setCanvas = useAppStore((s) => s.setCanvas);
  const clearCanvas = useAppStore((s) => s.clearCanvas);
  const undoCanvas = useAppStore((s) => s.undoCanvas);
  const redoCanvas = useAppStore((s) => s.redoCanvas);
  const beginGesture = useAppStore((s) => s.beginCanvasGesture);
  const endGesture = useAppStore((s) => s.endCanvasGesture);
  const addLook = useAppStore((s) => s.addLook);
  const setTab = useAppStore((s) => s.setTab);

  const dressCode = useAppStore((s) => s.dressCode);
  const pickSeason = useAppStore((s) => s.pickSeason);
  const pickPalette = useAppStore((s) => s.pickPalette);
  const setDressCode = useAppStore((s) => s.setDressCode);
  const setPickSeason = useAppStore((s) => s.setPickSeason);
  const setPickPalette = useAppStore((s) => s.setPickPalette);

  const [title, setTitle] = useState("");
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [rolling, setRolling] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedLook, setSavedLook] = useState<LookDTO | null>(null);
  const [mobileBrowser, setMobileBrowser] = useState(false);
  const [copied, setCopied] = useState(false);
  const rollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      if (rollTimer.current) clearInterval(rollTimer.current);
    },
    [],
  );

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const canvasCount = canvas.length;

  const previewItems = useMemo<LookItemDTO[]>(() => {
    const out: LookItemDTO[] = [];
    for (const c of [...canvas].sort((a, b) => a.z - b.z)) {
      const it = itemsById.get(c.itemId);
      if (!it) continue;
      const photo = photoById(it, c.photoId);
      out.push({
        ...it,
        image: photo?.image ?? it.image,
        thumb: photo?.thumb ?? it.thumb,
        bgRemoved: photo ? photo.bgRemoved : it.bgRemoved,
        photoId: c.photoId,
        x: c.x,
        y: c.y,
        scale: c.scale,
      });
    }
    return out;
  }, [canvas, itemsById]);

  const pickItem = (item: ItemDTO) => {
    const res = addCanvasItem(item);
    if (res === "exists") toast.info("эта вещь уже на холсте");
  };

  const dropItem = (item: ItemDTO, x: number, y: number) => {
    const res = addCanvasItem(item, { x, y });
    if (res === "exists") toast.info("эта вещь уже на холсте");
  };

  /* --- «собери за меня»: Clueless-стиль --- */
  const buildArrangement = useCallback((): CanvasItem[] => {
    const seasonOk = (i: ItemDTO) =>
      pickSeason === "multi" || i.season === "multi" || i.season === pickSeason;
    const pool = items.filter(seasonOk);
    const byCat = (c: ItemDTO["category"]) => pool.filter((i) => i.category === c);
    const rand = <T,>(list: T[]): T | null =>
      list.length > 0 ? list[Math.floor(Math.random() * list.length)] : null;

    let tops = byCat("top");
    let bottoms = byCat("bottom");
    let dresses = byCat("dresses");
    let shoes = byCat("shoes");
    let outer = byCat("outerwear");
    let accs = byCat("accessory");
    let jewels = byCat("jewelry");

    if (pickPalette === "dopamine") {
      const bright = (l: ItemDTO[]) => {
        const b = l.filter((i) => BRIGHT_COLORS.has(i.colorName));
        return b.length > 0 ? b : l;
      };
      tops = bright(tops);
      bottoms = bright(bottoms);
      dresses = bright(dresses);
      shoes = bright(shoes);
      outer = bright(outer);
      accs = bright(accs);
      jewels = bright(jewels);
    } else if (pickPalette === "mono") {
      // цвет, покрывающий максимум вещей
      const score = new Map<string, number>();
      for (const i of pool) score.set(i.colorName, (score.get(i.colorName) ?? 0) + 1);
      const best = [...score.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (best) {
        const f = (l: ItemDTO[]) => {
          const m = l.filter((i) => i.colorName === best);
          return m.length > 0 ? m : l;
        };
        tops = f(tops);
        bottoms = f(bottoms);
        dresses = f(dresses);
        shoes = f(shoes);
        outer = f(outer);
        accs = f(accs);
        jewels = f(jewels);
      }
    } else {
      // контрастный: тёмное + светлое
      const dark = (l: ItemDTO[]) => l.filter((i) => DARK_COLORS.has(i.colorName));
      const light = (l: ItemDTO[]) => l.filter((i) => !DARK_COLORS.has(i.colorName));
      const darkFirst = Math.random() < 0.5;
      const t = darkFirst ? dark(tops) : light(tops);
      const b = darkFirst ? light(bottoms) : dark(bottoms);
      if (t.length > 0) tops = t;
      if (b.length > 0) bottoms = b;
    }

    const arr: CanvasItem[] = [];
    const jitter = (v: number) => v + (Math.random() - 0.5) * 0.03;
    const push = (it: ItemDTO | null, x: number, y: number, scale: number, z: number) => {
      if (!it) return;
      arr.push({
        uid: shuffleUid(),
        itemId: it.id,
        photoId: null,
        x: clamp(jitter(x), 0.08, 0.92),
        y: clamp(jitter(y), 0.06, 0.94),
        scale,
        z,
      });
    };

    const useDress = dresses.length > 0 && (tops.length === 0 || Math.random() < 0.25);
    if (useDress) {
      push(rand(dresses), 0.5, 0.42, 0.5, 2);
    } else {
      push(rand(tops), 0.5, 0.26, 0.46, 2);
      push(rand(bottoms), 0.5, 0.58, 0.46, 1);
      if (Math.random() < 0.4) push(rand(outer), 0.5, 0.27, 0.54, 3);
    }
    push(rand(shoes), 0.5, 0.88, 0.36, 1);

    const accCount = Math.min(accs.length, Math.random() < 0.4 ? 2 : Math.random() < 0.7 ? 1 : 0);
    const accShuffled = [...accs].sort(() => Math.random() - 0.5).slice(0, accCount);
    accShuffled.forEach((a, i) => {
      const spots = [
        { x: 0.84, y: 0.2 },
        { x: 0.16, y: 0.44 },
        { x: 0.82, y: 0.6 },
      ];
      push(a, spots[i % spots.length].x, spots[i % spots.length].y, 0.26, 4);
    });
    if (jewels.length > 0 && Math.random() < 0.5) push(rand(jewels), 0.5, 0.09, 0.18, 5);

    return arr;
  }, [items, pickSeason, pickPalette]);

  const doShuffle = useCallback(() => {
    const arrangement = buildArrangement();
    if (arrangement.length < 2) {
      toast.error("не из чего собирать", {
        description: "под выбранные сезон и палитру вещей нет — смягчите условия.",
      });
      return;
    }

    const final = () => {
      setCanvas(arrangement);
      setSelectedUid(null);
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      beginGesture();
      final();
      endGesture();
      return;
    }

    // анимация прокрутки, как в Clueless / Whering
    setRolling(true);
    beginGesture();
    let ticks = 0;
    if (rollTimer.current) clearInterval(rollTimer.current);
    rollTimer.current = setInterval(() => {
      ticks += 1;
      if (ticks >= 10) {
        if (rollTimer.current) clearInterval(rollTimer.current);
        rollTimer.current = null;
        final();
        endGesture();
        setRolling(false);
        return;
      }
      setCanvas(buildArrangement());
    }, 90);
  }, [buildArrangement, setCanvas, beginGesture, endGesture]);

  /* --- сохранение --- */
  const save = async () => {
    if (previewItems.length < 2) return;
    setSaving(true);
    try {
      const { look } = await api<{ look: LookDTO }>("/api/looks", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim() || `образ ${new Date().toLocaleDateString("ru-RU")}`,
          dressCode,
          season: pickSeason,
          palette: pickPalette,
          notes: "",
          items: [...canvas]
            .sort((a, b) => a.z - b.z)
            .map((c) => ({ itemId: c.itemId, photoId: c.photoId, x: c.x, y: c.y, scale: c.scale })),
        }),
      });
      addLook(look);
      setSavedLook(look);
      clearCanvas();
      setTitle("");
      setSelectedUid(null);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "не удалось сохранить образ");
    } finally {
      setSaving(false);
    }
  };

  const shareLink = savedLook ? lookShareUrl(savedLook.shareId) : "";

  const copyShare = async () => {
    if (!shareLink) return;
    const ok = await copyText(shareLink);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success("ссылка скопирована", { description: "отправьте её друзьям" });
    } else {
      toast.error("не удалось скопировать — скопируйте ссылку вручную", {
        description: shareLink,
      });
    }
  };

  const closeSaveDialog = (open: boolean) => {
    if (!open && saving) return;
    setSaveOpen(open);
    if (!open) setSavedLook(null);
  };

  return (
    <div className="flex h-full min-h-0">
      {/* браузер вещей — широкий, со всеми фильтрами */}
      <aside
        className="hidden min-h-0 w-[400px] shrink-0 flex-col border-r lg:flex xl:w-[460px]"
        aria-label="гардероб для образа"
      >
        <div className="shrink-0 border-b px-4 py-3">
          <h2 className="display text-lg">вещи</h2>
          <p className="text-xs text-muted-foreground">перетащите на холст или нажмите</p>
        </div>
        <div className="min-h-0 flex-1">
          <ItemBrowser onPick={pickItem} idPrefix="pb" />
        </div>
      </aside>

      {/* холст */}
      <section
        className="flex min-w-0 flex-1 flex-col overflow-y-auto scroll-slim lg:overflow-hidden"
        aria-label="редактор образа"
      >
        <div className="px-4 pt-4 lg:px-6 lg:pt-5">
          <label htmlFor="look-title" className="sr-only">
            название образа
          </label>
          <input
            id="look-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="название образа…"
            maxLength={80}
            className="display w-full border-b border-border bg-transparent pb-2 text-2xl outline-none placeholder:text-muted-foreground/50 focus:border-accent sm:text-3xl"
          />
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center p-4 lg:flex-1 lg:p-6">
          {canvasCount === 0 && !rolling ? (
            <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center sm:h-full sm:w-auto">
              <Dices className="h-10 w-10 text-muted-foreground/40" aria-hidden />
              <p className="max-w-60 text-sm text-muted-foreground">
                холст пуст — перетащите вещи из гардероба слева или нажмите «собрать за меня»
              </p>
              <Button variant="outline" className="lg:hidden" onClick={() => setMobileBrowser(true)}>
                <Plus className="h-4 w-4" aria-hidden />
                выбрать вещь
              </Button>
            </div>
          ) : (
            <CanvasBoard
              canvas={canvas}
              itemsById={itemsById}
              selectedUid={selectedUid}
              onSelect={setSelectedUid}
              onDropItem={dropItem}
            />
          )}
          {rolling && (
            <p className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 text-xs font-medium text-accent" aria-live="polite">
              крутим вещи…
            </p>
          )}
        </div>

        {/* подбор: сезон + палитра для «собери за меня» */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t px-4 py-2.5 lg:px-6">
          <span className="section-label">подбор</span>
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="сезон подбора">
            {SEASONS.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={pickSeason === s}
                onClick={() => setPickSeason(s)}
                className={cn("chip", pickSeason === s && "chip-on")}
              >
                {SEASON_LABELS[s]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="цветовая палитра">
            {PALETTES.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={pickPalette === p}
                onClick={() => setPickPalette(p)}
                className={cn("chip", pickPalette === p && "chip-on")}
              >
                {PALETTE_LABELS[p]}
              </button>
            ))}
          </div>
        </div>

        {/* тулбар: отменить / повторить / очистить холст / собрать / сохранить */}
        <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3 lg:px-6">
          <Button
            variant="outline"
            size="sm"
            onClick={undoCanvas}
            disabled={canvasPast.length === 0 || rolling}
            aria-label="отменить последнее действие"
            title="отменить"
          >
            <Undo2 className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">отменить</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={redoCanvas}
            disabled={canvasFuture.length === 0 || rolling}
            aria-label="повторить отменённое действие"
            title="повторить"
          >
            <Redo2 className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">повторить</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              clearCanvas();
              setSelectedUid(null);
            }}
            disabled={canvasCount === 0 || rolling}
            aria-label="очистить холст"
            title="очистить холст"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">очистить холст</span>
          </Button>

          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="lg:hidden"
              onClick={() => setMobileBrowser(true)}
            >
              <Plus className="h-4 w-4" aria-hidden />
              вещи
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={doShuffle}
              disabled={items.length === 0 || rolling}
            >
              <Dices className={cn("h-4 w-4", rolling && "animate-spin")} aria-hidden />
              собрать за меня
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setSavedLook(null);
                setSaveOpen(true);
              }}
              disabled={canvasCount < 2 || rolling}
            >
              <Save className="h-4 w-4" aria-hidden />
              сохранить
            </Button>
          </div>
        </div>

        <p className="px-4 pb-3 text-xs text-muted-foreground lg:px-6" aria-live="polite">
          {canvasCount === 0
            ? "располагайте вещи как угодно — двигайте, меняйте слои и размер."
            : `${canvasCount} шт. на холсте — нужно минимум 2 для сохранения. двойной клик поднимает вещь наверх.`}
        </p>
      </section>

      {/* браузер вещей — мобильные */}
      <Sheet open={mobileBrowser} onOpenChange={setMobileBrowser}>
        <SheetContent side="bottom" className="h-[85dvh] p-0 pb-3">
          <SheetHeader className="px-4 pt-4">
            <SheetTitle className="display text-left">вещи</SheetTitle>
          </SheetHeader>
          <div className="h-[calc(85dvh-60px)]">
            <ItemBrowser
              idPrefix="mb"
              onPick={(item) => {
                pickItem(item);
                setMobileBrowser(false);
              }}
            />
          </div>
        </SheetContent>
      </Sheet>

      {/* диалог сохранения: название + фильтры + превью, как на макете */}
      <Dialog open={saveOpen} onOpenChange={closeSaveDialog}>
        <DialogContent className="max-h-[92dvh] w-[95vw] max-w-3xl overflow-y-auto scroll-slim">
          {savedLook ? (
            <>
              <DialogHeader>
                <DialogTitle className="display text-2xl">образ сохранён!</DialogTitle>
                <DialogDescription>
                  отправьте ссылку друзьям — откроется без всякой регистрации.
                </DialogDescription>
              </DialogHeader>
              <div className="mx-auto w-64">
                <LookPreview items={savedLook.items} animate={false} className="border" />
              </div>
              <div className="flex items-center gap-2 rounded-lg border bg-secondary/50 p-2">
                <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <output className="min-w-0 flex-1 truncate text-xs">{shareLink}</output>
                <Button size="sm" variant="outline" onClick={copyShare} aria-label="скопировать ссылку">
                  {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                  {copied ? "готово" : "копировать"}
                </Button>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="ghost"
                  onClick={() => {
                    closeSaveDialog(false);
                    setTab("saved");
                  }}
                >
                  к аутфитам
                </Button>
                <Button
                  onClick={() => {
                    const look = savedLook;
                    closeSaveDialog(false);
                    if (look) useAppStore.getState().openLook(look.shareId);
                  }}
                >
                  открыть страницу образа
                </Button>
              </div>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="display text-2xl">сохранить образ</DialogTitle>
                <DialogDescription>
                  как назовём и по какому поводу — фильтруйте аутфиты потом по этим тегам.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-6 sm:grid-cols-[220px_1fr]">
                <div className="space-y-3">
                  <div className="overflow-hidden rounded-xl border">
                    <LookPreview items={previewItems} animate={false} />
                  </div>
                  <p className="text-center text-xs text-muted-foreground">
                    {previewItems.length} шт. · превью образа
                  </p>
                </div>
                <div className="space-y-5">
                  <div>
                    <label htmlFor="look-save-title" className="section-label mb-2 block">
                      название
                    </label>
                    <input
                      id="look-save-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={`образ ${new Date().toLocaleDateString("ru-RU")}`}
                      maxLength={80}
                      className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                    />
                  </div>

                  <ChipGroup
                    label="дресс-код"
                    options={DRESS_CODES.map((d) => ({ value: d, label: DRESS_CODE_LABELS[d] }))}
                    value={dressCode}
                    onChange={(v) => setDressCode(v as DressCode)}
                    name="дресс-код образа"
                  />
                  <ChipGroup
                    label="сезон"
                    options={SEASONS.map((s) => ({ value: s, label: SEASON_LABELS[s] }))}
                    value={pickSeason}
                    onChange={(v) => setPickSeason(v as Season)}
                    name="сезон образа"
                  />
                  <ChipGroup
                    label="цветовая палитра"
                    options={PALETTES.map((p) => ({ value: p, label: PALETTE_LABELS[p] }))}
                    value={pickPalette}
                    onChange={(v) => setPickPalette(v as Palette)}
                    name="палитра образа"
                  />

                  <div className="flex justify-end gap-2 border-t pt-4">
                    <Button type="button" variant="ghost" onClick={() => closeSaveDialog(false)}>
                      отмена
                    </Button>
                    <Button type="button" onClick={save} disabled={saving || previewItems.length < 2}>
                      {saving ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <Save className="h-4 w-4" aria-hidden />
                      )}
                      {saving ? "сохраняем…" : "сохранить"}
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ChipGroup({
  label,
  options,
  value,
  onChange,
  name,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  name: string;
}) {
  return (
    <fieldset>
      <legend className="section-label mb-2">{label}</legend>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={name}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn("chip", value === o.value && "chip-on")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
