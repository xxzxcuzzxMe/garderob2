"use client";

import { useMemo, useState } from "react";
import { Plus, SlidersHorizontal, Shirt, RefreshCw, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  CATEGORY_LABELS,
  SEASON_LABELS,
  SORT_OPTIONS,
  itemTitle,
  type ItemDTO,
} from "@/lib/types";
import { useAppStore } from "@/store/app-store";
import { VirtualGrid } from "./VirtualGrid";
import { ItemCard } from "./ItemCard";
import { FiltersPanel } from "./FiltersPanel";
import { UploadDialog } from "./UploadDialog";
import { ItemDetailDialog } from "./ItemDetailDialog";

const collator = new Intl.Collator("ru");

/** плитка «добавить вещь» — первая ячейка сетки, как на макете */
function AddTile({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl bg-accent text-accent-foreground transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
      aria-label="добавить вещь"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-accent-foreground/25 transition-transform duration-200 group-hover:scale-110">
        <Plus className="h-6 w-6" strokeWidth={2.5} aria-hidden />
      </span>
      <span className="text-xs font-semibold">новая вещь</span>
    </button>
  );
}

export function GalleryView() {
  const items = useAppStore((s) => s.items);
  const itemsLoading = useAppStore((s) => s.itemsLoading);
  const itemsError = useAppStore((s) => s.itemsError);
  const filters = useAppStore((s) => s.filters);
  const setFilters = useAppStore((s) => s.setFilters);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const loadItems = useAppStore((s) => s.loadItems);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<ItemDTO | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const panelFilters = useMemo(
    () => ({
      q: filters.q,
      categories: filters.categories,
      colors: filters.colors,
      seasons: filters.seasons,
      favoriteOnly: filters.favoriteOnly,
    }),
    [filters],
  );

  const filtered = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    const list = items.filter((i) => {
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

    switch (filters.sort) {
      case "old":
        list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        break;
      case "name":
        list.sort((a, b) =>
          collator.compare(itemTitle(a), itemTitle(b)),
        );
        break;
      case "color":
        list.sort((a, b) => collator.compare(a.colorName, b.colorName));
        break;
      case "favorite":
        list.sort(
          (a, b) =>
            Number(b.favorite) - Number(a.favorite) || b.createdAt.localeCompare(a.createdAt),
        );
        break;
      default:
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return list;
  }, [items, filters]);

  const activeFilterCount =
    filters.categories.length +
    filters.colors.length +
    filters.seasons.length +
    (filters.favoriteOnly ? 1 : 0) +
    (filters.q ? 1 : 0);

  const plural = (n: number) => {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return "вещь";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "вещи";
    return "вещей";
  };

  const grid = (
    <VirtualGrid
      items={filtered}
      leading={
        filtered.length > 0 ? <AddTile onClick={() => setUploadOpen(true)} /> : undefined
      }
      ariaLabel="вещи гардероба"
      renderItem={(item) => <ItemCard item={item} onOpen={setDetailItem} draggable />}
      emptyState={
        items.length === 0 ? (
          <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-4 p-8 text-center">
            <Shirt className="h-12 w-12 text-muted-foreground/50" aria-hidden />
            <div>
              <h3 className="display text-2xl">гардероб пока пуст</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                добавьте первую вещь — фото с телефона подойдёт. цвет определим сами, фон можно
                вырезать — по желанию.
              </p>
            </div>
            <Button size="lg" onClick={() => setUploadOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              добавить вещь
            </Button>
          </div>
        ) : (
          <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-4 p-8 text-center">
            <SlidersHorizontal className="h-10 w-10 text-muted-foreground/50" aria-hidden />
            <div>
              <h3 className="display text-2xl">ничего не нашлось</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                под такие фильтры вещей нет — попробуйте смягчить условия.
              </p>
            </div>
            <Button variant="outline" onClick={resetFilters}>
              сбросить фильтры
            </Button>
          </div>
        )
      }
    />
  );

  const skeletons = (
    <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5" aria-hidden>
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border">
          <div className="skeleton-shimmer aspect-square" />
          <div className="h-9 border-t" />
        </div>
      ))}
    </div>
  );

  const filtersPanel = (idPrefix: string) => (
    <FiltersPanel
      filters={panelFilters}
      onChange={(patch) => setFilters(patch)}
      onReset={resetFilters}
      idPrefix={idPrefix}
    />
  );

  return (
    <div className="flex h-full min-h-0">
      {/* панель фильтров — как на макете (desktop) */}
      <aside
        aria-label="фильтры гардероба"
        className="hidden w-72 shrink-0 overflow-y-auto border-r p-5 scroll-slim xl:block"
      >
        {filtersPanel("gf")}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* тулбар */}
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="xl:hidden">
                <SlidersHorizontal className="h-4 w-4" aria-hidden />
                фильтры
                {activeFilterCount > 0 && (
                  <span className="ml-1 rounded-full bg-accent px-1.5 text-[10px] font-semibold text-accent-foreground">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80 overflow-y-auto scroll-slim p-5">
              <SheetHeader className="p-0 text-left">
                <SheetTitle className="display text-left">фильтры</SheetTitle>
              </SheetHeader>
              <div className="mt-5">{filtersPanel("mf")}</div>
            </SheetContent>
          </Sheet>

          <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground" aria-live="polite">
            {itemsLoading ? (
              "загружаем гардероб…"
            ) : itemsError ? (
              <span className="inline-flex items-center gap-1.5 text-destructive">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
                {itemsError}
                <button
                  type="button"
                  onClick={() => void loadItems()}
                  className="ml-1 inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  повторить
                </button>
              </span>
            ) : (
              <>
                <span className="font-medium text-foreground">{filtered.length}</span>{" "}
                {plural(filtered.length)}
                {filtered.length !== items.length && (
                  <span className="hidden sm:inline"> из {items.length}</span>
                )}
              </>
            )}
          </p>

          <Select
            value={filters.sort}
            onValueChange={(v) => setFilters({ sort: v as typeof filters.sort })}
          >
            <SelectTrigger className="h-9 w-[178px] text-xs" aria-label="сортировка">
              <SelectValue placeholder="сортировка" />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button size="sm" onClick={() => setUploadOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">добавить вещь</span>
            <span className="sm:hidden">вещь</span>
          </Button>
        </div>

        {/* сетка */}
        <div className={cn("min-h-0 flex-1 p-4 lg:p-5")}>
          {itemsLoading ? (
            skeletons
          ) : itemsError && items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <AlertTriangle className="h-10 w-10 text-destructive" aria-hidden />
              <p className="text-sm text-muted-foreground">{itemsError}</p>
              <Button variant="outline" onClick={() => void loadItems()}>
                <RefreshCw className="h-4 w-4" aria-hidden />
                повторить загрузку
              </Button>
            </div>
          ) : (
            grid
          )}
        </div>
      </div>

      <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} />
      <ItemDetailDialog item={detailItem} onClose={() => setDetailItem(null)} />
    </div>
  );
}
