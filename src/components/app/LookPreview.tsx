"use client";

import { useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { itemFullLabel, type Category, type ItemDTO, type LookItemDTO } from "@/lib/types";

interface LookPreviewProps {
  items: LookItemDTO[];
  className?: string;
  animate?: boolean;
}

/** авто-раскладка для вещей без сохранённой позиции (старые образы) */
const AUTO_SPOTS: Record<Category, { x: number; y: number; scale: number; z: number }> = {
  top: { x: 0.5, y: 0.26, scale: 0.46, z: 2 },
  bottom: { x: 0.5, y: 0.58, scale: 0.46, z: 1 },
  outerwear: { x: 0.5, y: 0.27, scale: 0.54, z: 3 },
  dresses: { x: 0.5, y: 0.42, scale: 0.5, z: 2 },
  shoes: { x: 0.5, y: 0.88, scale: 0.36, z: 1 },
  accessory: { x: 0.84, y: 0.2, scale: 0.26, z: 4 },
  jewelry: { x: 0.5, y: 0.09, scale: 0.18, z: 5 },
};

const ACC_SPOTS = [
  { x: 0.84, y: 0.2 },
  { x: 0.16, y: 0.44 },
  { x: 0.82, y: 0.6 },
];

/**
 * «превью образа»: миниатюра холста — вещи стоят там же, где их расположили
 * в редакторе. используется в аутфитах, диалоге сохранения и на публичной странице.
 */
export function LookPreview({ items, className, animate = true }: LookPreviewProps) {
  const reduceMotion = useReducedMotion();

  const placed = useMemo(() => {
    const out: {
      it: LookItemDTO;
      x: number;
      y: number;
      scale: number;
      z: number;
    }[] = [];
    let accIdx = 0;
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      if (it.x != null && it.y != null && it.scale != null) {
        out.push({ it, x: it.x, y: it.y, scale: it.scale, z: idx + 1 });
        continue;
      }
      const base = AUTO_SPOTS[it.category];
      let { x, y } = base;
      if (it.category === "accessory") {
        const spot = ACC_SPOTS[accIdx % ACC_SPOTS.length];
        accIdx += 1;
        x = spot.x;
        y = spot.y;
      }
      out.push({ it, x, y, scale: base.scale, z: base.z });
    }
    return out;
  }, [items]);

  const alt = (it: ItemDTO) => itemFullLabel(it);

  return (
    <div
      role="img"
      aria-label={`образ из ${items.length} вещей`}
      className={cn("relative aspect-[3/4] w-full overflow-hidden rounded-xl", className)}
    >
      {placed.map(({ it, x, y, scale, z }, idx) => (
        <div
          key={it.id}
          className="absolute"
          style={{
            left: `${x * 100}%`,
            top: `${y * 100}%`,
            width: `${scale * 100}%`,
            transform: "translate(-50%, -50%)",
            zIndex: z,
          }}
        >
          <motion.img
            src={it.thumb}
            alt={alt(it)}
            loading="lazy"
            decoding="async"
            className="h-auto w-full object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.14)]"
            initial={animate && !reduceMotion ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ delay: Math.min(idx * 0.05, 0.4), duration: 0.35, ease: "easeOut" }}
          />
        </div>
      ))}
    </div>
  );
}
