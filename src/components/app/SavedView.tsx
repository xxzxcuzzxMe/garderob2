"use client";

import { useMemo, useState } from "react";
import { Check, Copy, ExternalLink, LayoutGrid, Search, Sparkles, Trash2, AlertTriangle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { api, ApiError } from "@/lib/api-client";
import {
  DRESS_CODES,
  DRESS_CODE_LABELS,
  PALETTES,
  PALETTE_LABELS,
  SEASONS,
  SEASON_LABELS,
  itemTitle,
  type DressCode,
  type LookDTO,
  type Palette,
  type Season,
} from "@/lib/types";
import { useAppStore } from "@/store/app-store";
import { copyText, lookShareUrl } from "@/lib/share";
import { LookPreview } from "./LookPreview";

type ViewMode = "feed" | "moodboard";

interface LookFilters {
  q: string;
  dressCode: DressCode | "all";
  season: Season | "all";
  palette: Palette | "all";
}

const DEFAULT_LOOK_FILTERS: LookFilters = {
  q: "",
  dressCode: "all",
  season: "all",
  palette: "all",
};

const collator = new Intl.Collator("ru");

export function SavedView() {
  const looks = useAppStore((s) => s.looks);
  const looksLoading = useAppStore((s) => s.looksLoading);
  const looksError = useAppStore((s) => s.looksError);
  const loadLooks = useAppStore((s) => s.loadLooks);
  const removeLook = useAppStore((s) => s.removeLook);
  const openLook = useAppStore((s) => s.openLook);
  const setTab = useAppStore((s) => s.setTab);

  const [mode, setMode] = useState<ViewMode>("feed");
  const [filters, setFilters] = useState<LookFilters>(DEFAULT_LOOK_FILTERS);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const patch = (p: Partial<LookFilters>) => setFilters((f) => ({ ...f, ...p }));
  const reset = () => setFilters(DEFAULT_LOOK_FILTERS);

  const filtered = useMemo(() => {
    const query = filters.q.trim().toLowerCase();
    const list = looks.filter((l) => {
      if (filters.dressCode !== "all" && l.dressCode !== filters.dressCode) return false;
      if (filters.season !== "all" && l.season !== filters.season) return false;
      if (filters.palette !== "all" && l.palette !== filters.palette) return false;
      if (query && !l.title.toLowerCase().includes(query) && !(l.notes ?? "").toLowerCase().includes(query))
        return false;
      return true;
    });
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || collator.compare(a.title, b.title));
    return list;
  }, [looks, filters]);

  const activeCount =
    (filters.dressCode !== "all" ? 1 : 0) +
    (filters.season !== "all" ? 1 : 0) +
    (filters.palette !== "all" ? 1 : 0) +
    (filters.q ? 1 : 0);

  const copyShare = async (look: LookDTO) => {
    const ok = await copyText(lookShareUrl(look.shareId));
    if (ok) {
      setCopiedId(look.id);
      setTimeout(() => setCopiedId(null), 2000);
      toast.success("ссылка скопирована", { description: look.title });
    } else {
      toast.error("не удалось скопировать", {
        description: lookShareUrl(look.shareId),
      });
    }
  };

  const del = async (look: LookDTO) => {
    try {
      await api(`/api/looks/${look.id}`, { method: "DELETE" });
      removeLook(look.id);
      toast.success("образ удалён");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "не удалось удалить образ");
    }
  };

  if (!looksLoading && !looksError && looks.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <Sparkles className="h-12 w-12 text-muted-foreground/50" aria-hidden />
        <div>
          <h2 className="display text-2xl">пока нет образов</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            соберите первый образ из вещей гардероба — или доверьтесь кнопке «собрать за меня».
          </p>
        </div>
        <Button size="lg" onClick={() => setTab("generator")}>
          <Sparkles className="h-4 w-4" aria-hidden />
          собрать образ
        </Button>
      </div>
    );
  }

  const filtersPanel = (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="section-label">фильтры</h2>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={reset}
            className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            сбросить ({activeCount})
          </button>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={filters.q}
          onChange={(e) => patch({ q: e.target.value })}
          placeholder="поиск по образам…"
          aria-label="поиск по образам"
          className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        />
      </div>

      <fieldset>
        <legend className="section-label mb-2">дресс-код</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="дресс-код">
          <button
            type="button"
            aria-checked={filters.dressCode === "all"}
            role="radio"
            onClick={() => patch({ dressCode: "all" })}
            className={cn("chip", filters.dressCode === "all" && "chip-on")}
          >
            любой
          </button>
          {DRESS_CODES.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={filters.dressCode === d}
              onClick={() => patch({ dressCode: d })}
              className={cn("chip", filters.dressCode === d && "chip-on")}
            >
              {DRESS_CODE_LABELS[d]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="section-label mb-2">сезон</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="сезон">
          <button
            type="button"
            role="radio"
            aria-checked={filters.season === "all"}
            onClick={() => patch({ season: "all" })}
            className={cn("chip", filters.season === "all" && "chip-on")}
          >
            любой
          </button>
          {SEASONS.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={filters.season === s}
              onClick={() => patch({ season: s })}
              className={cn("chip", filters.season === s && "chip-on")}
            >
              {SEASON_LABELS[s]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="section-label mb-2">цветовая палитра</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="цветовая палитра">
          <button
            type="button"
            role="radio"
            aria-checked={filters.palette === "all"}
            onClick={() => patch({ palette: "all" })}
            className={cn("chip", filters.palette === "all" && "chip-on")}
          >
            любая
          </button>
          {PALETTES.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={filters.palette === p}
              onClick={() => patch({ palette: p })}
              className={cn("chip", filters.palette === p && "chip-on")}
            >
              {PALETTE_LABELS[p]}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );

  return (
    <div className="flex h-full min-h-0" aria-label="аутфиты">
      {/* панель фильтров — как на макете (desktop) */}
      <aside
        aria-label="фильтры аутфитов"
        className="hidden w-72 shrink-0 overflow-y-auto border-r p-5 scroll-slim xl:block"
      >
        {filtersPanel}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* тулбар */}
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="xl:hidden">
                фильтры
                {activeCount > 0 && (
                  <span className="ml-1 rounded-full bg-accent px-1.5 text-[10px] font-semibold text-accent-foreground">
                    {activeCount}
                  </span>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80 overflow-y-auto scroll-slim p-5">
              <SheetHeader className="p-0 text-left">
                <SheetTitle className="display text-left">фильтры</SheetTitle>
              </SheetHeader>
              <div className="mt-5">{filtersPanel}</div>
            </SheetContent>
          </Sheet>

          <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground" aria-live="polite">
            {looksLoading ? (
              "загружаем образы…"
            ) : (
              <>
                <span className="font-medium text-foreground">{filtered.length}</span> из{" "}
                {looks.length} образов
              </>
            )}
          </p>

          <div className="flex rounded-lg border p-0.5" role="group" aria-label="вид отображения">
            <button
              type="button"
              aria-pressed={mode === "feed"}
              onClick={() => setMode("feed")}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs transition-colors",
                mode === "feed" ? "bg-secondary font-medium" : "text-muted-foreground hover:text-foreground",
              )}
            >
              лента
            </button>
            <button
              type="button"
              aria-pressed={mode === "moodboard"}
              onClick={() => setMode("moodboard")}
              className={cn(
                "flex items-center gap-1 rounded-md px-2.5 py-1 text-xs transition-colors",
                mode === "moodboard"
                  ? "bg-secondary font-medium"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LayoutGrid className="h-3 w-3" aria-hidden />
              мудборд
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto scroll-slim p-4 sm:p-6">
          {looksLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" aria-hidden>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-3 rounded-xl border p-3">
                  <div className="skeleton-shimmer aspect-[3/4] rounded-lg" />
                  <div className="skeleton-shimmer h-4 w-2/3 rounded" />
                </div>
              ))}
            </div>
          ) : looksError ? (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <AlertTriangle className="h-10 w-10 text-destructive" aria-hidden />
              <p className="text-sm text-muted-foreground">{looksError}</p>
              <Button variant="outline" onClick={() => void loadLooks()}>
                <RefreshCw className="h-4 w-4" aria-hidden />
                повторить
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-16 text-center">
              <p className="display text-xl">ничего не нашлось</p>
              <p className="text-sm text-muted-foreground">попробуйте другой запрос или фильтры</p>
              <Button variant="outline" size="sm" onClick={reset}>
                сбросить фильтры
              </Button>
            </div>
          ) : mode === "feed" ? (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {filtered.map((look) => (
                <li key={look.id}>
                  <article className="group overflow-hidden rounded-xl border bg-card transition-all hover:-translate-y-0.5 hover:shadow-md">
                    <button
                      type="button"
                      onClick={() => openLook(look.shareId)}
                      className="block w-full"
                      aria-label={`открыть образ «${look.title}»`}
                    >
                      {/* превью — как вещь легла на холст в редакторе */}
                      <LookPreview items={look.items} animate={false} className="rounded-none border-0" />
                    </button>
                    <div className="space-y-2 border-t p-3">
                      <h3 className="display truncate text-lg">{look.title}</h3>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="secondary">{DRESS_CODE_LABELS[look.dressCode]}</Badge>
                        <Badge variant="secondary">{SEASON_LABELS[look.season]}</Badge>
                        <Badge variant="secondary">{PALETTE_LABELS[look.palette]}</Badge>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {new Date(look.createdAt).toLocaleDateString("ru-RU", {
                          day: "numeric",
                          month: "long",
                        })}
                        {look.notes ? ` · ${look.notes}` : ""}
                      </p>
                      <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void copyShare(look)}
                          aria-label={`скопировать ссылку на «${look.title}»`}
                        >
                          {copiedId === look.id ? (
                            <Check className="h-4 w-4 text-green-600" aria-hidden />
                          ) : (
                            <Copy className="h-4 w-4" aria-hidden />
                          )}
                          ссылка
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openLook(look.shareId)}
                          aria-label={`открыть публичную страницу «${look.title}»`}
                        >
                          <ExternalLink className="h-4 w-4" aria-hidden />
                          страница
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="ml-auto text-muted-foreground hover:text-destructive"
                              aria-label={`удалить образ «${look.title}»`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>удалить «{look.title}»?</AlertDialogTitle>
                              <AlertDialogDescription>
                                сами вещи останутся в гардеробе — исчезнет только образ и его ссылка.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>оставить</AlertDialogCancel>
                              <AlertDialogAction
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                onClick={() => void del(look)}
                              >
                                удалить
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            /* мудборд: коллаж вещей всех образов */
            <div className="columns-2 gap-4 sm:columns-3 lg:columns-4 [&>*]:mb-4">
              {filtered.map((look) => (
                <button
                  key={look.id}
                  type="button"
                  onClick={() => openLook(look.shareId)}
                  className="group block w-full overflow-hidden rounded-xl border bg-card text-left transition-all hover:-translate-y-0.5 hover:shadow-md"
                  aria-label={`открыть образ «${look.title}» — коллаж из ${look.items.length} вещей`}
                >
                  <div className="grid grid-cols-2 gap-0.5 p-1">
                    {look.items.slice(0, 4).map((it) => (
                      <div key={`${it.id}-${it.photoId ?? "main"}`} className="aspect-square overflow-hidden rounded-md">
                        <img
                          src={it.thumb}
                          alt={itemTitle(it)}
                          loading="lazy"
                          decoding="async"
                          className={cn(
                            "h-full w-full object-contain",
                            look.items.length === 1 && "col-span-2",
                          )}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="border-t px-3 py-2">
                    <p className="truncate text-sm font-medium">{look.title}</p>
                    <p className="text-xs text-muted-foreground">{DRESS_CODE_LABELS[look.dressCode]}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
