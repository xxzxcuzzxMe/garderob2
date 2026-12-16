"use client";

import { memo } from "react";
import { Star, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { itemFullLabel, itemTitle, type ItemDTO } from "@/lib/types";
import { api } from "@/lib/api-client";
import { useAppStore } from "@/store/app-store";

interface ItemCardProps {
  item: ItemDTO;
  onOpen: (item: ItemDTO) => void;
  variant?: "grid" | "picker";
  draggable?: boolean;
}

function ItemCardInner({ item, onOpen, variant = "grid", draggable }: ItemCardProps) {
  const patchItem = useAppStore((s) => s.patchItem);
  const removeItem = useAppStore((s) => s.removeItem);
  const addCanvasItem = useAppStore((s) => s.addCanvasItem);

  const alt = itemFullLabel(item);
  const isPicker = variant === "picker";

  const toggleFavorite = () => {
    const next = !item.favorite;
    patchItem({ ...item, favorite: next });
    api(`/api/items/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({ favorite: next }),
    }).catch(() => {
      patchItem({ ...item, favorite: !next });
      toast.error("не удалось сохранить избранное — проверьте связь");
    });
  };

  const quickDelete = () => {
    removeItem(item.id);
    api(`/api/items/${item.id}`, { method: "DELETE" }).catch(() => {
      toast.error("не удалось удалить вещь — проверьте связь");
    });
  };

  const quickAdd = () => {
    const res = addCanvasItem(item);
    if (res === "exists") toast.info("эта вещь уже на холсте");
    else toast.success("добавлено на холст", { description: itemTitle(item) });
  };

  return (
    <article
      role="listitem"
      className={cn(
        "group relative h-full w-full overflow-hidden rounded-xl border bg-card transition-all duration-200",
        "hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-md focus-within:border-accent/60",
        isPicker ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
      )}
      draggable={draggable}
      onDragStart={(e) => {
        if (!draggable) return;
        e.dataTransfer.setData("application/x-wardrobe-item", item.id);
        e.dataTransfer.setData("text/plain", item.id);
        e.dataTransfer.effectAllowed = "copy";
      }}
    >
      {/* вещь прямо на фоне сайта — без клеточки */}
      <button
        type="button"
        onClick={() => onOpen(item)}
        className="relative block aspect-square w-full"
        aria-label={`открыть: ${alt}`}
      >
        <img
          src={item.thumb}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="pointer-events-none h-full w-full object-contain p-2.5 transition-transform duration-300 group-hover:scale-[1.05]"
        />
      </button>

      {!isPicker && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite();
            }}
            aria-label={item.favorite ? "убрать из избранного" : "в избранное"}
            aria-pressed={item.favorite}
            className={cn(
              "absolute right-1.5 top-1.5 rounded-full p-1.5 backdrop-blur transition-all",
              "bg-background/70 text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
              item.favorite && "text-accent opacity-100",
            )}
          >
            <Star className={cn("h-4 w-4", item.favorite && "fill-accent")} aria-hidden />
          </button>

          <div className="absolute bottom-11 right-1.5 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                quickAdd();
              }}
              aria-label="добавить на холст редактора"
              title="на холст"
              className="rounded-full bg-background/85 p-1.5 text-foreground backdrop-blur hover:bg-accent hover:text-accent-foreground"
            >
              <Plus className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm(`удалить «${alt}» из гардероба?`)) quickDelete();
              }}
              aria-label="удалить вещь"
              title="удалить"
              className="rounded-full bg-background/85 p-1.5 text-foreground backdrop-blur hover:bg-destructive hover:text-destructive-foreground"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <figcaption className="flex h-9 items-center gap-1.5 border-t px-2.5">
            <span
              className="h-3 w-3 shrink-0 rounded-full border border-black/10 dark:border-white/15"
              style={{ backgroundColor: item.colorHex }}
              aria-hidden
            />
            <span className="truncate text-xs text-muted-foreground">
              {itemTitle(item)}
              {item.photos.length > 0 && (
                <span
                  className="ml-1 rounded-full bg-secondary px-1 text-[9px] leading-4 text-secondary-foreground"
                  title={`${item.photos.length + 1} фото у вещи`}
                >
                  ×{item.photos.length + 1}
                </span>
              )}
            </span>
          </figcaption>
        </>
      )}
    </article>
  );
}

export const ItemCard = memo(ItemCardInner);
