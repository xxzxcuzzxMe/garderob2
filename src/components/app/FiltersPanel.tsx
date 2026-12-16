"use client";

import { RotateCcw, Search, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { COLORS } from "@/lib/colors";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  SEASONS,
  SEASON_LABELS,
  type Category,
  type Season,
} from "@/lib/types";

/** форма фильтров, общая для галереи и браузера вещей в редакторе */
export interface ItemFilters {
  q: string;
  categories: Category[];
  colors: string[];
  seasons: Season[];
  favoriteOnly: boolean;
}

interface FiltersPanelProps {
  filters: ItemFilters;
  onChange: (patch: Partial<ItemFilters>) => void;
  onReset: () => void;
  idPrefix: string;
  /** компактный режим для браузера вещей в редакторе */
  compact?: boolean;
}

export function FiltersPanel({
  filters,
  onChange,
  onReset,
  idPrefix,
  compact = false,
}: FiltersPanelProps) {
  const activeCount =
    filters.categories.length +
    filters.colors.length +
    filters.seasons.length +
    (filters.favoriteOnly ? 1 : 0) +
    (filters.q ? 1 : 0);

  const toggleCategory = (c: Category) =>
    onChange({
      categories: filters.categories.includes(c)
        ? filters.categories.filter((x) => x !== c)
        : [...filters.categories, c],
    });

  const toggleSeason = (s: Season) =>
    onChange({
      seasons: filters.seasons.includes(s)
        ? filters.seasons.filter((x) => x !== s)
        : [...filters.seasons, s],
    });

  const toggleColor = (name: string) =>
    onChange({
      colors: filters.colors.includes(name)
        ? filters.colors.filter((x) => x !== name)
        : [...filters.colors, name],
    });

  return (
    <div className={cn("space-y-5", compact && "space-y-4")}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="section-label" id={`${idPrefix}-title`}>
          фильтры
        </h2>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            <RotateCcw className="h-3 w-3" aria-hidden />
            сбросить ({activeCount})
          </button>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          id={`${idPrefix}-search`}
          type="search"
          value={filters.q}
          onChange={(e) => onChange({ q: e.target.value })}
          placeholder="поиск: «пальто», «синий»…"
          aria-label="поиск по гардеробу"
          className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        />
      </div>

      {/* выбранное — активные фильтры, как на макете */}
      <section aria-label="выбранные фильтры">
        <p className="section-label mb-2">выбранное</p>
        {activeCount === 0 ? (
          <p className="text-xs text-muted-foreground/70">пока ничего — выберите ниже</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {filters.q && (
              <RemovableChip
                label={`«${filters.q.trim()}»`}
                onRemove={() => onChange({ q: "" })}
              />
            )}
            {filters.colors.map((name) => {
              const c = COLORS.find((x) => x.name === name);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => toggleColor(name)}
                  title={`убрать цвет: ${name}`}
                  aria-label={`убрать фильтр цвета: ${name}`}
                  className={cn(
                    "flex h-7 items-center gap-1.5 rounded-full border pl-1 pr-2 text-xs transition-colors",
                    "border-border text-muted-foreground hover:border-destructive/50 hover:text-foreground",
                  )}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-black/10 dark:border-white/15"
                    style={{ backgroundColor: c?.hex }}
                    aria-hidden
                  />
                  {name}
                  <X className="h-3 w-3" aria-hidden />
                </button>
              );
            })}
            {filters.categories.map((c) => (
              <RemovableChip
                key={c}
                label={CATEGORY_LABELS[c]}
                onRemove={() => toggleCategory(c)}
              />
            ))}
            {filters.seasons.map((s) => (
              <RemovableChip
                key={s}
                label={SEASON_LABELS[s]}
                onRemove={() => toggleSeason(s)}
              />
            ))}
            {filters.favoriteOnly && (
              <RemovableChip label="избранное" onRemove={() => onChange({ favoriteOnly: false })} />
            )}
          </div>
        )}
      </section>

      {/* цвета */}
      <fieldset>
        <legend className="section-label mb-2">цвета</legend>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="цвета">
          {COLORS.map((c) => {
            const active = filters.colors.includes(c.name);
            return (
              <button
                key={c.name}
                type="button"
                aria-pressed={active}
                aria-label={c.name}
                title={c.name}
                onClick={() => toggleColor(c.name)}
                className={cn(
                  "h-7 w-7 rounded-full border-2 transition-transform hover:scale-110",
                  active
                    ? "border-accent ring-2 ring-ring/50 ring-offset-1 ring-offset-background"
                    : "border-black/10 dark:border-white/15",
                )}
                style={{ backgroundColor: c.hex }}
              />
            );
          })}
          {filters.colors.length > 0 && (
            <button
              type="button"
              onClick={() => onChange({ colors: [] })}
              className="flex h-7 items-center rounded-full border border-border px-2 text-[10px] text-muted-foreground transition-colors hover:border-destructive/50 hover:text-foreground"
              aria-label="убрать все цвета"
            >
              <X className="h-3 w-3" aria-hidden />
            </button>
          )}
        </div>
      </fieldset>

      {/* тип вещи */}
      <fieldset>
        <legend className="section-label mb-2">тип вещи</legend>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="тип вещи">
          {CATEGORIES.map((c) => {
            const active = filters.categories.includes(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={active}
                onClick={() => toggleCategory(c)}
                className={cn("chip", active && "chip-on")}
              >
                {CATEGORY_LABELS[c]}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* сезон */}
      <fieldset>
        <legend className="section-label mb-2">сезон</legend>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="сезон">
          {SEASONS.map((s) => {
            const active = filters.seasons.includes(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={active}
                onClick={() => toggleSeason(s)}
                className={cn("chip", active && "chip-on")}
              >
                {SEASON_LABELS[s]}
              </button>
            );
          })}
        </div>
      </fieldset>

      {!compact && (
        <div className="flex items-center justify-between gap-3 border-t pt-4">
          <label htmlFor={`${idPrefix}-fav`} className="text-sm text-muted-foreground">
            только избранное
          </label>
          <Switch
            id={`${idPrefix}-fav`}
            checked={filters.favoriteOnly}
            onCheckedChange={(v) => onChange({ favoriteOnly: v })}
          />
        </div>
      )}

      {compact && (
        <div className="flex items-center justify-between gap-3 border-t pt-3">
          <label htmlFor={`${idPrefix}-fav`} className="text-xs text-muted-foreground">
            только избранное
          </label>
          <Switch
            id={`${idPrefix}-fav`}
            className="scale-90"
            checked={filters.favoriteOnly}
            onCheckedChange={(v) => onChange({ favoriteOnly: v })}
          />
        </div>
      )}
    </div>
  );
}

function RemovableChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      title={`убрать: ${label}`}
      aria-label={`убрать фильтр: ${label}`}
      className="flex h-7 items-center gap-1 rounded-full bg-accent px-2.5 text-xs font-medium text-accent-foreground transition-opacity hover:opacity-80"
    >
      {label}
      <X className="h-3 w-3" aria-hidden />
    </button>
  );
}
