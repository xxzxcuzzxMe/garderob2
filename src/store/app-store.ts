"use client";

import { create } from "zustand";
import { api } from "@/lib/api-client";
import {
  CATEGORY_CANVAS_SCALE,
  type Category,
  type DressCode,
  type ItemDTO,
  type LookDTO,
  type Palette,
  type Season,
  type SortValue,
  type TabId,
  type UserDTO,
} from "@/lib/types";

export interface Filters {
  q: string;
  categories: Category[]; // мультивыбор типа вещи
  colors: string[]; // имена цветов
  seasons: Season[]; // мультивыбор сезона
  sort: SortValue;
  favoriteOnly: boolean;
}

export const DEFAULT_FILTERS: Filters = {
  q: "",
  categories: [],
  colors: [],
  seasons: [],
  sort: "new",
  favoriteOnly: false,
};

/** вещь на холсте конструктора: позиция — доля холста (0..1) */
export interface CanvasItem {
  uid: string; // ключ экземпляра на холсте
  itemId: string;
  photoId: string | null; // вид вещи; null = главное фото
  x: number; // центр по горизонтали
  y: number; // центр по вертикали
  scale: number; // ширина, доля ширины холста
  z: number; // слой: больше — выше
}

/** куда вещь встаёт по умолчанию (клик в браузере вещей) */
const DEFAULT_SPOTS: Record<Category, { x: number; y: number }> = {
  top: { x: 0.5, y: 0.26 },
  bottom: { x: 0.5, y: 0.58 },
  outerwear: { x: 0.5, y: 0.27 },
  dresses: { x: 0.5, y: 0.42 },
  shoes: { x: 0.5, y: 0.88 },
  accessory: { x: 0.84, y: 0.2 },
  jewelry: { x: 0.5, y: 0.09 },
};

const HISTORY_LIMIT = 80;

let uidSeq = 0;
const nextUid = () => `c${++uidSeq}`;

interface AppState {
  // auth
  user: UserDTO | null;
  authChecked: boolean;
  authError: string | null;

  // data
  items: ItemDTO[];
  itemsLoading: boolean;
  itemsError: string | null;
  looks: LookDTO[];
  looksLoading: boolean;
  looksError: string | null;

  // navigation
  tab: TabId;
  lookShareId: string | null;

  // gallery
  filters: Filters;

  // конструктор: холст + история (undo/redo)
  canvas: CanvasItem[];
  canvasPast: CanvasItem[][];
  canvasFuture: CanvasItem[][];
  canvasSeq: number;
  gestureActive: boolean;

  // подбор для «собери за меня» и тегов образа
  dressCode: DressCode;
  pickSeason: Season;
  pickPalette: Palette;

  // actions
  init: () => Promise<void>;
  login: (loginName: string, password: string) => Promise<void>;
  register: (loginName: string, password: string, name: string) => Promise<void>;
  renameUser: (name: string) => Promise<void>;
  logout: () => Promise<void>;
  loadItems: () => Promise<void>;
  loadLooks: () => Promise<void>;
  addItem: (item: ItemDTO) => void;
  patchItem: (item: ItemDTO) => void;
  removeItem: (id: string) => void;
  addLook: (look: LookDTO) => void;
  removeLook: (id: string) => void;
  setTab: (tab: TabId) => void;
  openLook: (shareId: string | null) => void;
  setFilters: (patch: Partial<Filters>) => void;
  resetFilters: () => void;

  // холст
  addCanvasItem: (
    item: ItemDTO,
    pos?: { x: number; y: number },
    photoId?: string | null,
  ) => "added" | "exists";
  updateCanvasItem: (
    uid: string,
    patch: Partial<Pick<CanvasItem, "x" | "y" | "scale">>,
  ) => void;
  changeCanvasItemPhoto: (uid: string, photoId: string | null) => "changed" | "exists";
  removeCanvasItem: (uid: string) => void;
  moveCanvasItem: (uid: string, dir: "front" | "back" | "up" | "down") => void;
  clearCanvas: () => void;
  setCanvas: (items: CanvasItem[]) => void;
  beginCanvasGesture: () => void;
  endCanvasGesture: () => void;
  undoCanvas: () => void;
  redoCanvas: () => void;

  // подбор
  setDressCode: (v: DressCode) => void;
  setPickSeason: (v: Season) => void;
  setPickPalette: (v: Palette) => void;
}

function syncUrl(tab: TabId, lookShareId: string | null) {
  const params = new URLSearchParams();
  if (lookShareId) {
    params.set("look", lookShareId);
  } else if (tab !== "gallery") {
    params.set("tab", tab);
  }
  const qs = params.size > 0 ? `?${params.toString()}` : "";
  if (window.location.search !== qs) {
    window.history.replaceState(null, "", qs || window.location.pathname);
  }
}

const EMPTY_CANVAS: CanvasItem[] = [];

/** общее завершение входа/регистрации: кладём юзера и подтягиваем данные */
async function applyUser(
  get: () => AppState,
  set: (partial: Partial<AppState>) => void,
  user: UserDTO,
): Promise<void> {
  set({ user, tab: "gallery" });
  syncUrl("gallery", null);
  await Promise.all([get().loadItems(), get().loadLooks()]);
}

export const useAppStore = create<AppState>((set, get) => ({
  user: null,
  authChecked: false,
  authError: null,

  items: [],
  itemsLoading: false,
  itemsError: null,
  looks: [],
  looksLoading: false,
  looksError: null,

  tab: "gallery",
  lookShareId: null,

  filters: { ...DEFAULT_FILTERS },

  canvas: EMPTY_CANVAS,
  canvasPast: [],
  canvasFuture: [],
  canvasSeq: 0,
  gestureActive: false,

  dressCode: "casual",
  pickSeason: "multi",
  pickPalette: "mono",

  init: async () => {
    // разбор глубокой ссылки: /?look=<shareId> или /?tab=...
    const params = new URLSearchParams(window.location.search);
    const look = params.get("look");
    const tabParam = params.get("tab");
    const tab: TabId =
      tabParam === "generator" || tabParam === "saved" ? tabParam : "gallery";

    try {
      const { user } = await api<{ user: UserDTO | null }>("/api/auth/me");
      set({
        user,
        authChecked: true,
        tab: user ? tab : "gallery",
        lookShareId: look,
      });
      if (user) {
        get().loadItems();
        get().loadLooks();
      }
    } catch {
      set({ authChecked: true, authError: "сервер недоступен, обновите страницу" });
    }
  },

  login: async (loginName, password) => {
    const { user } = await api<{ user: UserDTO }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ login: loginName, password }),
    });
    await applyUser(get, set, user);
  },

  register: async (loginName, password, name) => {
    const { user } = await api<{ user: UserDTO }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ login: loginName, password, name }),
    });
    await applyUser(get, set, user);
  },

  logout: async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } finally {
      set({
        user: null,
        items: [],
        looks: [],
        filters: { ...DEFAULT_FILTERS },
        canvas: EMPTY_CANVAS,
        canvasPast: [],
        canvasFuture: [],
        canvasSeq: 0,
        gestureActive: false,
        tab: "gallery",
        lookShareId: null,
      });
      syncUrl("gallery", null);
    }
  },

  renameUser: async (name) => {
    const { user } = await api<{ user: UserDTO }>("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
    set({ user });
  },

  loadItems: async () => {
    set({ itemsLoading: true, itemsError: null });
    try {
      const { items } = await api<{ items: ItemDTO[] }>("/api/items");
      set({ items, itemsLoading: false });
    } catch (e) {
      set({
        itemsLoading: false,
        itemsError: e instanceof Error ? e.message : "не удалось загрузить гардероб",
      });
    }
  },

  loadLooks: async () => {
    set({ looksLoading: true, looksError: null });
    try {
      const { looks } = await api<{ looks: LookDTO[] }>("/api/looks");
      set({ looks, looksLoading: false });
    } catch (e) {
      set({
        looksLoading: false,
        looksError: e instanceof Error ? e.message : "не удалось загрузить образы",
      });
    }
  },

  addItem: (item) => set((s) => ({ items: [item, ...s.items] })),
  // фото вещи обновились (добавили/удалили/сменили главное) — синхронизируем холст:
  // удалённые виды откатываются на главное фото
  patchItem: (item) =>
    set((s) => ({
      items: s.items.map((i) => (i.id === item.id ? item : i)),
      canvas: s.canvas.map((c) =>
        c.itemId === item.id && c.photoId && !item.photos.some((p) => p.id === c.photoId)
          ? { ...c, photoId: null }
          : c,
      ),
    })),
  removeItem: (id) =>
    set((s) => ({
      items: s.items.filter((i) => i.id !== id),
      canvas: s.canvas.filter((c) => c.itemId !== id),
    })),

  addLook: (look) => set((s) => ({ looks: [look, ...s.looks] })),
  removeLook: (id) => set((s) => ({ looks: s.looks.filter((l) => l.id !== id) })),

  setTab: (tab) => {
    set({ tab });
    syncUrl(tab, get().lookShareId);
  },

  openLook: (shareId) => {
    set({ lookShareId: shareId });
    syncUrl(get().tab, shareId);
  },

  setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  resetFilters: () => set({ filters: { ...DEFAULT_FILTERS } }),

  /* ------------------------- холст ------------------------- */

  addCanvasItem: (item, pos, photoId = null) => {
    const { canvas, canvasSeq } = get();
    if (canvas.some((c) => c.itemId === item.id && (c.photoId ?? null) === photoId))
      return "exists";
    // лёгкий разброс, если вещь кладётся в дефолтную точку поверх других
    const jitter = pos ? 0 : ((canvas.length % 3) - 1) * 0.05;
    const spot = pos ?? DEFAULT_SPOTS[item.category];
    get().beginCanvasGesture();
    set({
      canvas: [
        ...canvas,
        {
          uid: nextUid(),
          itemId: item.id,
          photoId,
          x: Math.min(0.95, Math.max(0.05, spot.x + jitter)),
          y: Math.min(0.95, Math.max(0.05, spot.y + jitter)),
          scale: CATEGORY_CANVAS_SCALE[item.category],
          z: canvasSeq + 1,
        },
      ],
      canvasSeq: canvasSeq + 1,
    });
    get().endCanvasGesture();
    return "added";
  },

  updateCanvasItem: (uid, patch) =>
    set((s) => ({
      canvas: s.canvas.map((c) => (c.uid === uid ? { ...c, ...patch } : c)),
    })),

  removeCanvasItem: (uid) => {
    get().beginCanvasGesture();
    set((s) => ({ canvas: s.canvas.filter((c) => c.uid !== uid) }));
    get().endCanvasGesture();
  },

  changeCanvasItemPhoto: (uid, photoId) => {
    const { canvas } = get();
    const cur = canvas.find((c) => c.uid === uid);
    if (!cur) return "exists";
    if ((cur.photoId ?? null) === (photoId ?? null)) return "changed";
    // один и тот же вид не должен встречаться на холсте дважды
    if (canvas.some((c) => c.uid !== uid && c.itemId === cur.itemId && (c.photoId ?? null) === (photoId ?? null)))
      return "exists";
    get().beginCanvasGesture();
    set((s) => ({ canvas: s.canvas.map((c) => (c.uid === uid ? { ...c, photoId } : c)) }));
    get().endCanvasGesture();
    return "changed";
  },

  moveCanvasItem: (uid, dir) => {
    const { canvas } = get();
    const cur = canvas.find((c) => c.uid === uid);
    if (!cur) return;
    const sorted = [...canvas].sort((a, b) => a.z - b.z);
    const idx = sorted.findIndex((c) => c.uid === uid);
    let target = idx;
    if (dir === "front") target = sorted.length - 1;
    else if (dir === "back") target = 0;
    else if (dir === "up") target = Math.min(sorted.length - 1, idx + 1);
    else if (dir === "down") target = Math.max(0, idx - 1);
    if (target === idx) return;
    const [moved] = sorted.splice(idx, 1);
    sorted.splice(target, 0, moved);
    get().beginCanvasGesture();
    set({
      canvas: sorted.map((c, i) => ({ ...c, z: i + 1 })),
    });
    get().endCanvasGesture();
  },

  clearCanvas: () => {
    if (get().canvas.length === 0) return;
    get().beginCanvasGesture();
    set({ canvas: EMPTY_CANVAS });
    get().endCanvasGesture();
  },

  setCanvas: (items) =>
    set({
      canvas: items,
      canvasSeq: items.reduce((m, c) => Math.max(m, c.z), 0),
    }),

  beginCanvasGesture: () => {
    const s = get();
    if (s.gestureActive) return;
    set({
      gestureActive: true,
      canvasPast: [...s.canvasPast.slice(-HISTORY_LIMIT + 1), [...s.canvas]],
      canvasFuture: [],
    });
  },

  endCanvasGesture: () => set({ gestureActive: false }),

  undoCanvas: () => {
    const { canvas, canvasPast } = get();
    if (canvasPast.length === 0) return;
    const prev = canvasPast[canvasPast.length - 1];
    set({
      canvas: prev,
      canvasPast: canvasPast.slice(0, -1),
      canvasFuture: [...get().canvasFuture, [...canvas]],
    });
  },

  redoCanvas: () => {
    const { canvas, canvasFuture } = get();
    if (canvasFuture.length === 0) return;
    const next = canvasFuture[canvasFuture.length - 1];
    set({
      canvas: next,
      canvasFuture: canvasFuture.slice(0, -1),
      canvasPast: [...get().canvasPast, [...canvas]],
    });
  },

  /* ------------------------- подбор ------------------------- */

  setDressCode: (v) => set({ dressCode: v }),
  setPickSeason: (v) => set({ pickSeason: v }),
  setPickPalette: (v) => set({ pickPalette: v }),
}));
