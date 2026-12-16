import type { Item, ItemPhoto, Look, LookItem } from '@prisma/client';
import type {
  Category,
  DressCode,
  ItemDTO,
  ItemPhotoDTO,
  LookDTO,
  LookItemDTO,
  Palette,
  Season,
} from '@/lib/types';

type ItemWithPhotos = Item & { photos?: ItemPhoto[] };
type LookWithItems = Look & { items: (LookItem & { item: ItemWithPhotos; photo: ItemPhoto | null })[] };

export function toPhotoDTO(p: ItemPhoto): ItemPhotoDTO {
  return {
    id: p.id,
    image: p.image,
    thumb: p.thumb,
    bgRemoved: p.bgRemoved,
  };
}

export function toItemDTO(i: ItemWithPhotos): ItemDTO {
  return {
    id: i.id,
    name: i.name,
    image: i.image,
    thumb: i.thumb,
    bgRemoved: i.bgRemoved,
    category: i.category as Category,
    colorName: i.colorName,
    colorHex: i.colorHex,
    season: i.season as Season,
    note: i.note,
    favorite: i.favorite,
    createdAt: i.createdAt.toISOString(),
    photos: (i.photos ?? []).map(toPhotoDTO),
  };
}

export function toLookDTO(l: LookWithItems): LookDTO {
  return {
    id: l.id,
    shareId: l.shareId,
    title: l.title,
    dressCode: l.dressCode as DressCode,
    season: l.season as Season,
    palette: l.palette as Palette,
    notes: l.notes,
    createdAt: l.createdAt.toISOString(),
    items: [...l.items]
      .sort((a, b) => a.slot - b.slot)
      .map((li): LookItemDTO => {
        const base = toItemDTO(li.item);
        // выбран альтернативный вид — картинка берётся из него
        return li.photo
          ? {
              ...base,
              image: li.photo.image,
              thumb: li.photo.thumb,
              bgRemoved: li.photo.bgRemoved,
              photoId: li.photo.id,
            }
          : { ...base, photoId: null };
      }),
  };
}
