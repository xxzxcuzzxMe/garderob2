"use client";

import { useEffect, useRef, useState } from "react";
import {
  Loader2,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { api, ApiError } from "@/lib/api-client";
import {
  CATEGORY_LABELS,
  MAX_ITEM_PHOTOS,
  SEASON_LABELS,
  itemTitle,
  type ItemDTO,
} from "@/lib/types";
import { cutOutBackground, makeThumb, processFile } from "@/lib/image-pipeline";
import { useAppStore } from "@/store/app-store";
import { TagForm, type TagFormValue } from "./TagForm";

interface ItemDetailDialogProps {
  item: ItemDTO | null;
  onClose: () => void;
}

type AltStage = "idle" | "work" | "preview";

export function ItemDetailDialog({ item, onClose }: ItemDetailDialogProps) {
  const patchItem = useAppStore((s) => s.patchItem);
  const removeItem = useAppStore((s) => s.removeItem);
  const addCanvasItem = useAppStore((s) => s.addCanvasItem);
  const setTab = useAppStore((s) => s.setTab);
  // живая версия вещи из стора — обновляется сразу после добавления/удаления видов
  const live = useAppStore((s) =>
    item ? s.items.find((i) => i.id === item.id) ?? item : null,
  );

  const [tags, setTags] = useState<TagFormValue | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // просмотр и управление видами вещи
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [altStage, setAltStage] = useState<AltStage>("idle");
  const [altUrl, setAltUrl] = useState<string | null>(null);
  const [altResult, setAltResult] = useState<{ image: Blob; thumb: Blob } | null>(null);
  const [altBgRemoved, setAltBgRemoved] = useState(false);
  const [altSaving, setAltSaving] = useState(false);
  const [altCutting, setAltCutting] = useState(false);
  const [altLabel, setAltLabel] = useState("");
  const [altProgress, setAltProgress] = useState(0);

  const altFileRef = useRef<HTMLInputElement>(null);
  const altUrlRef = useRef<string | null>(null);

  const itemId = item?.id;

  useEffect(() => {
    if (live) {
      setTags({
        name: live.name ?? "",
        category: live.category,
        colorName: live.colorName,
        colorHex: live.colorHex,
        season: live.season,
        note: live.note ?? "",
      });
      setDirty(false);
    }
    // перечитываем форму только при открытии другой вещи — правки не сбрасываются
  }, [itemId]);

  useEffect(
    () => () => {
      if (altUrlRef.current) URL.revokeObjectURL(altUrlRef.current);
    },
    [],
  );

  if (!item || !live || !tags) return null;

  const activePhoto = activePhotoId ? live.photos.find((p) => p.id === activePhotoId) ?? null : null;
  const previewSrc = activePhoto?.image ?? live.image;
  const previewAlt = activePhoto
    ? `альтернативный вид: ${itemTitle(live)}`
    : `главное фото: ${itemTitle(live)}`;

  const patch = (p: Partial<TagFormValue>) => {
    setTags((t) => (t ? { ...t, ...p } : t));
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const { item: updated } = await api<{ item: ItemDTO }>(`/api/items/${live.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: tags.name || null,
          category: tags.category,
          colorName: tags.colorName,
          colorHex: tags.colorHex,
          season: tags.season,
          note: tags.note || null,
        }),
      });
      patchItem(updated);
      toast.success("изменения сохранены");
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "не удалось сохранить изменения");
    } finally {
      setSaving(false);
    }
  };

  const del = async () => {
    try {
      await api(`/api/items/${live.id}`, { method: "DELETE" });
      removeItem(live.id);
      toast.success("вещь удалена из гардероба");
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "не удалось удалить вещь");
    }
  };

  const addToCanvas = () => {
    const res = addCanvasItem(live, undefined, activePhotoId);
    if (res === "exists") {
      toast.info(activePhoto ? "этот вид уже на холсте" : "эта вещь уже на холсте");
      return;
    }
    toast.success(activePhoto ? "вид добавлен на холст" : "добавлено на холст", {
      action: {
        label: "к холсту",
        onClick: () => setTab("generator"),
      },
    });
  };

  /* ---------------- добавление альтернативного вида ---------------- */

  const cancelAlt = () => {
    if (altSaving || altCutting) return;
    setAltStage("idle");
    setAltResult(null);
    setAltBgRemoved(false);
    setAltLabel("");
    setAltProgress(0);
    if (altUrlRef.current) URL.revokeObjectURL(altUrlRef.current);
    altUrlRef.current = null;
    setAltUrl(null);
    if (altFileRef.current) altFileRef.current.value = "";
  };

  const handleAltFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("нужна фотография вещи (jpg, png, webp)");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error("фото больше 25 МБ — сожмите его, пожалуйста");
      return;
    }
    cancelAlt();
    setAltStage("work");
    setAltLabel("готовим фото…");
    try {
      // фон не трогаем — вырезать можно будет прямо на превью
      const result = await processFile(file, {
        onStage: (stage, label) => setAltLabel(label),
        skip: { current: true },
      });
      setAltResult({ image: result.image, thumb: result.thumb });
      setAltBgRemoved(false);
      const url = URL.createObjectURL(result.image);
      altUrlRef.current = url;
      setAltUrl(url);
      setAltStage("preview");
    } catch (e) {
      toast.error("не удалось обработать фото", {
        description: e instanceof Error ? e.message : "попробуйте другое изображение",
      });
      cancelAlt();
    }
  };

  const cutAltBg = async () => {
    if (!altResult) return;
    setAltCutting(true);
    setAltProgress(0);
    try {
      const cut = await cutOutBackground(altResult.image, (f, label) => {
        setAltProgress(Math.round(f * 100));
        setAltLabel(label);
      });
      const thumb = await makeThumb(cut);
      setAltResult({ image: cut, thumb });
      if (altUrlRef.current) URL.revokeObjectURL(altUrlRef.current);
      const url = URL.createObjectURL(cut);
      altUrlRef.current = url;
      setAltUrl(url);
      setAltBgRemoved(true);
      toast.success("фон вырезан");
    } catch {
      toast.error("не удалось вырезать фон", {
        description: "нейросеть не загрузилась — вид сохранится с фоном",
      });
    } finally {
      setAltCutting(false);
      setAltProgress(0);
      setAltLabel("");
    }
  };

  const saveAltPhoto = async () => {
    if (!altResult) return;
    setAltSaving(true);
    try {
      const fd = new FormData();
      fd.append("image", altResult.image, "photo.png");
      fd.append("thumb", altResult.thumb, "photo-thumb.webp");
      fd.append("bgRemoved", String(altBgRemoved));
      const { item: updated } = await api<{ item: ItemDTO }>(
        `/api/items/${live.id}/photos`,
        { method: "POST", body: fd },
      );
      patchItem(updated);
      toast.success("альтернативный вид добавлен", {
        description: "переключайте виды на холсте конструктора",
      });
      cancelAlt();
      setActivePhotoId(updated.photos[updated.photos.length - 1]?.id ?? null);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "не удалось сохранить вид вещи");
      setAltSaving(false);
    }
  };

  const makeMain = async (photoId: string) => {
    try {
      const { item: updated } = await api<{ item: ItemDTO }>(
        `/api/items/${live.id}/photos/${photoId}`,
        { method: "PATCH" },
      );
      patchItem(updated);
      setActivePhotoId(null);
      toast.success("вид стал главным");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "не удалось сменить главное фото");
    }
  };

  const delPhoto = async (photoId: string) => {
    try {
      const { item: updated } = await api<{ item: ItemDTO }>(
        `/api/items/${live.id}/photos/${photoId}`,
        { method: "DELETE" },
      );
      patchItem(updated);
      if (activePhotoId === photoId) setActivePhotoId(null);
      toast.success("вид удалён");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "не удалось удалить вид вещи");
    }
  };

  const title = tags.name || itemTitle(live);

  return (
    <Dialog open={!!item} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[92dvh] w-[96vw] max-w-4xl overflow-y-auto scroll-slim">
        <DialogHeader>
          <DialogTitle className="display truncate text-2xl">{title}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-1.5">
            <Badge>{CATEGORY_LABELS[live.category]}</Badge>
            <Badge variant="secondary">{SEASON_LABELS[live.season]}</Badge>
            <Badge variant="secondary">{live.colorName}</Badge>
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <div className="space-y-3">
            {/* просмотр выбранного вида — вещь прямо на фоне сайта, без клеточки */}
            <div className="overflow-hidden rounded-xl border">
              <img src={previewSrc} alt={previewAlt} className="aspect-square w-full object-contain p-3" />
            </div>

            {/* лента видов: главное + альтернативные + добавление */}
            {altStage === "idle" && (
              <div
                className="flex flex-wrap gap-2"
                role="list"
                aria-label={`фотографии вещи: главное и ${live.photos.length} альтернативных`}
              >
                <div role="listitem" className="relative">
                  <button
                    type="button"
                    onClick={() => setActivePhotoId(null)}
                    aria-pressed={!activePhotoId}
                    aria-label="главное фото"
                    title="главное фото"
                    className={cn(
                      "relative block h-16 w-16 overflow-hidden rounded-lg border bg-card transition-all",
                      !activePhotoId
                        ? "border-accent ring-2 ring-ring/50"
                        : "hover:border-accent/60",
                    )}
                  >
                    <img
                      src={live.thumb}
                      alt=""
                      className="h-full w-full object-contain p-1"
                      loading="lazy"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-accent/90 py-px text-center text-[9px] font-medium leading-3 text-accent-foreground">
                      главное
                    </span>
                  </button>
                </div>

                {live.photos.map((p) => (
                  <div key={p.id} role="listitem" className="group relative">
                    <button
                      type="button"
                      onClick={() => setActivePhotoId(p.id)}
                      aria-pressed={activePhotoId === p.id}
                      aria-label="альтернативный вид вещи"
                      title="альтернативный вид"
                      className={cn(
                        "h-16 w-16 overflow-hidden rounded-lg border bg-card transition-all",
                        activePhotoId === p.id
                          ? "border-accent ring-2 ring-ring/50"
                          : "hover:border-accent/60",
                      )}
                    >
                      <img
                        src={p.thumb}
                        alt=""
                        className="h-full w-full object-contain p-1"
                        loading="lazy"
                      />
                    </button>
                    {/* действия с видом: сделать главным / удалить */}
                    <div className="absolute -right-1.5 -top-1.5 flex gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => void makeMain(p.id)}
                        aria-label="сделать этот вид главным"
                        title="сделать главным"
                        className="rounded-full bg-background/90 p-1 text-foreground shadow backdrop-blur hover:bg-accent hover:text-accent-foreground"
                      >
                        <Star className="h-3.5 w-3.5" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => void delPhoto(p.id)}
                        aria-label="удалить этот вид"
                        title="удалить вид"
                        className="rounded-full bg-background/90 p-1 text-foreground shadow backdrop-blur hover:bg-destructive hover:text-destructive-foreground"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </div>
                  </div>
                ))}

                {live.photos.length < MAX_ITEM_PHOTOS && (
                  <button
                    type="button"
                    onClick={() => altFileRef.current?.click()}
                    aria-label="загрузить альтернативный вид вещи"
                    title="загрузить альтернативный вид"
                    className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-muted-foreground transition-colors hover:border-accent/60 hover:text-foreground"
                  >
                    <Plus className="h-5 w-5" aria-hidden />
                    <span className="text-[9px] leading-3">вид</span>
                  </button>
                )}
              </div>
            )}

            {/* обработка нового вида */}
            {altStage === "work" && (
              <div className="space-y-3 rounded-xl border p-4" aria-live="polite">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden />
                  <p className="text-sm font-medium">{altLabel || "обрабатываем…"}</p>
                </div>
                <Progress value={100} aria-hidden className="opacity-30" />
                <Button type="button" variant="ghost" size="sm" onClick={cancelAlt}>
                  отмена
                </Button>
              </div>
            )}

            {/* превью нового вида перед сохранением */}
            {altStage === "preview" && altUrl && (
              <div className="space-y-3 rounded-xl border p-3" aria-live="polite">
                <div className="relative overflow-hidden rounded-lg border">
                  <img
                    src={altUrl}
                    alt="новый альтернативный вид вещи"
                    className="aspect-square w-full object-contain p-2"
                  />
                  <button
                    type="button"
                    onClick={cancelAlt}
                    className="absolute right-1.5 top-1.5 rounded-full bg-background/80 p-1 text-muted-foreground backdrop-blur hover:text-foreground"
                    aria-label="отменить добавление вида"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <p className="text-center text-xs text-muted-foreground">
                  {altBgRemoved ? "фон вырезан ✓" : "фон оставлен"}
                </p>
                {!altBgRemoved && (
                  <div className="space-y-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => void cutAltBg()}
                      disabled={altCutting || altSaving}
                    >
                      {altCutting ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <Wand2 className="h-4 w-4" aria-hidden />
                      )}
                      {altCutting ? altLabel || "вырезаем…" : "вырезать фон"}
                    </Button>
                    {altCutting && (
                      <Progress
                        value={altProgress}
                        aria-label={`прогресс вырезания фона: ${altProgress}%`}
                      />
                    )}
                  </div>
                )}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="flex-1"
                    onClick={() => void saveAltPhoto()}
                    disabled={altSaving || altCutting}
                  >
                    {altSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    {altSaving ? "сохраняем…" : "сохранить вид"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={cancelAlt}
                    disabled={altSaving || altCutting}
                  >
                    отмена
                  </Button>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={addToCanvas}>
                <Sparkles className="h-4 w-4" aria-hidden />
                {activePhoto ? "вид на холст" : "на холст"}
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    aria-label="удалить вещь"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>удалить «{itemTitle(live)}»?</AlertDialogTitle>
                    <AlertDialogDescription>
                      вещь исчезнет из гардероба и из всех образов, где она используется. действие
                      необратимо.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>оставить</AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      onClick={del}
                    >
                      удалить
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>

          <div className="space-y-5">
            <p className="section-label">теги вещи</p>
            <TagForm value={tags} onChange={patch} idPrefix="ed" />
            <div className="flex justify-end gap-2 border-t pt-4">
              <Button type="button" variant="ghost" onClick={onClose}>
                закрыть
              </Button>
              <Button type="button" onClick={save} disabled={!dirty || saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {saving ? "сохраняем…" : "сохранить"}
              </Button>
            </div>
          </div>
        </div>

        {/* скрытый input выбора фото для альтернативного вида */}
        <input
          ref={altFileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="выбрать фото альтернативного вида"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleAltFile(f);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
