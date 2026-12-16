// Общие типы и словари приложения «гардероб» — используются на клиенте и сервере.
// все подписи в интерфейсе начинаются с маленькой буквы.

export type Category =
  | 'top'
  | 'bottom'
  | 'outerwear'
  | 'dresses'
  | 'shoes'
  | 'accessory'
  | 'jewelry';
export type Season = 'summer' | 'winter' | 'demi' | 'multi';
export type DressCode = 'casual' | 'business' | 'sport' | 'fancy' | 'home' | 'vacation';
export type Palette = 'mono' | 'contrast' | 'dopamine';
export type TabId = 'gallery' | 'generator' | 'saved';

export interface UserDTO {
  id: string;
  email: string;
  name: string | null;
}

export interface ItemPhotoDTO {
  id: string;
  image: string;
  thumb: string;
  bgRemoved: boolean;
}

export interface ItemDTO {
  id: string;
  name: string | null;
  image: string;
  thumb: string;
  bgRemoved: boolean;
  category: Category;
  colorName: string;
  colorHex: string;
  season: Season;
  note: string | null;
  favorite: boolean;
  createdAt: string;
  /** альтернативные виды вещи (без главного фото) */
  photos: ItemPhotoDTO[];
}

/** вещь в образе: позиция сохранена на холсте (0..1), null = авто-раскладка;
 *  image/thumb/bgRemoved соответствуют выбранному виду (photoId), если он задан */
export interface LookItemDTO extends ItemDTO {
  x: number | null;
  y: number | null;
  scale: number | null;
  photoId: string | null;
}

export interface LookDTO {
  id: string;
  shareId: string;
  title: string;
  dressCode: DressCode;
  season: Season;
  palette: Palette;
  notes: string | null;
  createdAt: string;
  items: LookItemDTO[];
}

export const CATEGORIES: readonly Category[] = [
  'top',
  'bottom',
  'outerwear',
  'dresses',
  'shoes',
  'accessory',
  'jewelry',
] as const;

export const SEASONS: readonly Season[] = ['summer', 'winter', 'demi', 'multi'] as const;

export const DRESS_CODES: readonly DressCode[] = [
  'casual',
  'business',
  'sport',
  'fancy',
  'home',
  'vacation',
] as const;

export const PALETTES: readonly Palette[] = ['mono', 'contrast', 'dopamine'] as const;

export const CATEGORY_LABELS: Record<Category, string> = {
  top: 'верх',
  bottom: 'низ',
  outerwear: 'верхняя одежда',
  dresses: 'платья и комбинезоны',
  shoes: 'обувь',
  accessory: 'аксессуары',
  jewelry: 'украшения',
};

export const CATEGORY_LABELS_SHORT: Record<Category, string> = {
  top: 'верх',
  bottom: 'низ',
  outerwear: 'верхн. одежда',
  dresses: 'платья',
  shoes: 'обувь',
  accessory: 'аксессуары',
  jewelry: 'украшения',
};

export const SEASON_LABELS: Record<Season, string> = {
  summer: 'лето',
  winter: 'зима',
  demi: 'демисезон',
  multi: 'мультисезон',
};

export const DRESS_CODE_LABELS: Record<DressCode, string> = {
  casual: 'повседневный',
  business: 'деловой',
  sport: 'спортивный',
  fancy: 'нарядный',
  home: 'домашний',
  vacation: 'отпуск',
};

export const PALETTE_LABELS: Record<Palette, string> = {
  mono: 'монохром',
  contrast: 'контрастный',
  dopamine: 'дофаминовый',
};

/** сколько альтернативных видов можно добавить к одной вещи */
export const MAX_ITEM_PHOTOS = 10;

export const SORT_OPTIONS = [
  { value: 'new', label: 'сначала новые' },
  { value: 'old', label: 'сначала старые' },
  { value: 'name', label: 'по названию' },
  { value: 'color', label: 'по цвету' },
  { value: 'favorite', label: 'избранное сначала' },
] as const;
export type SortValue = (typeof SORT_OPTIONS)[number]['value'];

export function seasonLabel(season: string): string {
  return SEASON_LABELS[season as Season] ?? season;
}

/** человекочитаемое имя вещи: название → заметка → тип вещи */
export function itemTitle(item: Pick<ItemDTO, "name" | "note" | "category">): string {
  return item.name ?? item.note ?? CATEGORY_LABELS[item.category];
}

/** полное описание для alt/подсказок: «белая рубашка · верх · чёрный» */
export function itemFullLabel(
  item: Pick<ItemDTO, "name" | "note" | "category" | "colorName">,
): string {
  const title = item.name ?? item.note;
  const base = `${CATEGORY_LABELS[item.category]}, ${item.colorName}`;
  return title ? `${title}, ${base}` : base;
}

/** фото вида вещи по id: null/undefined = главное фото */
export function photoById(
  item: Pick<ItemDTO, "photos">,
  photoId: string | null | undefined,
): ItemPhotoDTO | null {
  if (!photoId) return null;
  return item.photos.find((p) => p.id === photoId) ?? null;
}

/** дефолтная ширина вещи на холсте конструктора — доля от ширины холста */
export const CATEGORY_CANVAS_SCALE: Record<Category, number> = {
  top: 0.46,
  bottom: 0.46,
  outerwear: 0.52,
  dresses: 0.5,
  shoes: 0.36,
  accessory: 0.26,
  jewelry: 0.18,
};
