"use client";

import type { ComponentType } from "react";
import { Shirt, ShoppingBag, Footprints, Gem, type LucideIcon } from "lucide-react";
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

export interface TagFormValue {
  name: string;
  category: Category;
  colorName: string;
  colorHex: string;
  season: Season;
  note: string;
}

interface TagFormProps {
  value: TagFormValue;
  onChange: (patch: Partial<TagFormValue>) => void;
  autoColorHint?: boolean;
  idPrefix: string;
}

/* --- кастомные иконки категорий (линии, в стиле макета) --- */

function CoatIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M9 3h6l4.5 3-1.5 4-1.5-1v12h-9V9L6 10 4.5 6 9 3Z" />
      <path d="M12 3v5" strokeLinecap="round" />
    </svg>
  );
}

function PantsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M8 3h8l1.2 5.5L15.5 21h-2.7L12 12.6 11.2 21H8.5L6.8 8.5 8 3Z" />
    </svg>
  );
}

function DressIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M9 3l3 2.5L15 3l2 2-1 3.5L18 21H6l2-12.5L7 5l2-2Z" />
    </svg>
  );
}

const CATEGORY_ICONS: Record<Category, LucideIcon | ComponentType<{ className?: string }>> = {
  top: Shirt,
  bottom: PantsIcon,
  outerwear: CoatIcon,
  dresses: DressIcon,
  shoes: Footprints,
  accessory: ShoppingBag,
  jewelry: Gem,
};

export function TagForm({ value, onChange, autoColorHint, idPrefix }: TagFormProps) {
  return (
    <div className="space-y-5">
      {/* название */}
      <div>
        <label htmlFor={`${idPrefix}-name`} className="section-label mb-2 block">
          название <span className="font-normal">(можно поменять в любой момент)</span>
        </label>
        <input
          id={`${idPrefix}-name`}
          type="text"
          value={value.name}
          maxLength={60}
          placeholder="например: белая рубашка оверсайз"
          onChange={(e) => onChange({ name: e.target.value })}
          className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium placeholder:font-normal placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        />
      </div>

      {/* тип вещи */}
      <fieldset>
        <legend className="section-label mb-2">тип вещи</legend>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="тип вещи">
          {CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat];
            const active = value.category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange({ category: cat })}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors",
                  active
                    ? "border-accent bg-accent font-medium text-accent-foreground"
                    : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="text-left leading-tight">{CATEGORY_LABELS[cat]}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* цвет */}
      <fieldset>
        <legend className="mb-2 flex items-center gap-2 section-label">
          цвет
          {autoColorHint && (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-normal tracking-normal text-secondary-foreground">
              определён автоматически
            </span>
          )}
        </legend>
        <div className="flex flex-wrap gap-2" role="group" aria-label="цвет вещи">
          {COLORS.map((c) => {
            const active = value.colorName === c.name;
            return (
              <button
                key={c.name}
                type="button"
                aria-pressed={active}
                aria-label={c.name}
                title={c.name}
                onClick={() => onChange({ colorName: c.name, colorHex: c.hex })}
                className={cn(
                  "h-8 w-8 rounded-full border-2 transition-transform hover:scale-110",
                  active
                    ? "border-accent ring-2 ring-ring/50 ring-offset-1 ring-offset-background"
                    : "border-black/10 dark:border-white/15",
                )}
                style={{ backgroundColor: c.hex }}
              />
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground" aria-live="polite">
          {value.colorName}
        </p>
      </fieldset>

      {/* сезон */}
      <fieldset>
        <legend className="section-label mb-2">сезон</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="сезон">
          {SEASONS.map((s) => {
            const active = value.season === s;
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange({ season: s })}
                className={cn("chip", active && "chip-on")}
              >
                {SEASON_LABELS[s]}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* заметка */}
      <div>
        <label htmlFor={`${idPrefix}-note`} className="section-label mb-2 block">
          заметка <span className="font-normal">(необязательно)</span>
        </label>
        <input
          id={`${idPrefix}-note`}
          type="text"
          value={value.note}
          maxLength={120}
          placeholder="например: шерсть, носить с брюками"
          onChange={(e) => onChange({ note: e.target.value })}
          className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        />
      </div>
    </div>
  );
}
