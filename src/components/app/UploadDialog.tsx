"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Sparkles, Upload, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { api, ApiError } from "@/lib/api-client";
import { cutOutBackground, makeThumb, processFile } from "@/lib/image-pipeline";
import type { ItemDTO } from "@/lib/types";
import { useAppStore } from "@/store/app-store";
import { TagForm, type TagFormValue } from "./TagForm";

type Step = "pick" | "work" | "form";

interface UploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const DEFAULT_TAGS: TagFormValue = {
  name: "",
  category: "top",
  colorName: "чёрный",
  colorHex: "#232326",
  season: "multi",
  note: "",
};

export function UploadDialog({ open, onOpenChange }: UploadDialogProps) {
  const addItem = useAppStore((s) => s.addItem);
  const [step, setStep] = useState<Step>("pick");
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageLabel, setStageLabel] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeBg, setRemoveBg] = useState(false); // фон удаляем только по желанию
  const [bgRemoved, setBgRemoved] = useState(false);
  const [autoColor, setAutoColor] = useState(false);
  const [tags, setTags] = useState<TagFormValue>(DEFAULT_TAGS);
  const [saving, setSaving] = useState(false);
  const [bgRunning, setBgRunning] = useState(false);
  const [cutting, setCutting] = useState(false); // вырезаем фон уже на превью

  const skipRef = useRef({ current: false });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<{ image: Blob; thumb: Blob } | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const reset = useCallback(() => {
    setStep("pick");
    setProgress(0);
    setStageLabel("");
    setRemoveBg(false);
    setBgRemoved(false);
    setAutoColor(false);
    setTags(DEFAULT_TAGS);
    setSaving(false);
    setBgRunning(false);
    setCutting(false);
    setDragOver(false);
    resultRef.current = null;
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }, []);

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  const handleOpenChange = (v: boolean) => {
    if (!v && (saving || cutting)) return; // не закрываем, пока идёт обработка
    if (!v) reset();
    onOpenChange(v);
  };

  const handleFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        toast.error("нужна фотография вещи (jpg, png, webp)");
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        toast.error("фото больше 25 МБ — сожмите его, пожалуйста");
        return;
      }
      skipRef.current = { current: !removeBg }; // фон вырезаем, только если включили тумблер
      setStep("work");
      setProgress(0);
      setBgRunning(removeBg);
      if (!removeBg) setStageLabel("готовим фото…");
      try {
        const result = await processFile(file, {
          onProgress: (f, label) => {
            setProgress(Math.round(f * 100));
            setStageLabel(label);
          },
          onStage: (stage, label) => {
            if (stage === "bg") setStageLabel(label);
            if (stage === "color") setStageLabel(label);
          },
          skip: skipRef.current,
        });
        resultRef.current = { image: result.image, thumb: result.thumb };
        setBgRemoved(result.bgRemoved);
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        const url = URL.createObjectURL(result.image);
        previewUrlRef.current = url;
        setPreviewUrl(url);
        setAutoColor(true);
        setTags((t) => ({
          ...t,
          colorName: result.color.name,
          colorHex: result.color.hex,
        }));
        if (removeBg && !result.bgRemoved) {
          toast.info("фон удалить не удалось — сохраним с оригинальным фоном", {
            description: "модель ИИ не загрузилась. вещь всё равно можно добавить!",
          });
        }
      } catch (e) {
        toast.error("не удалось обработать фото", {
          description: e instanceof Error ? e.message : "попробуйте другое изображение",
        });
        reset();
        return;
      }
      setBgRunning(false);
      setStep("form");
    },
    [removeBg, reset],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (file) void handleFile(file);
    },
    [handleFile],
  );

  const skipBg = () => {
    skipRef.current.current = true;
    setStageLabel("пропускаем удаление фона…");
  };

  /** вырезать фон уже на превью — если передумали */
  const cutBg = async () => {
    if (!resultRef.current) return;
    setCutting(true);
    setProgress(0);
    try {
      const cut = await cutOutBackground(resultRef.current.image, (f, label) => {
        setProgress(Math.round(f * 100));
        setStageLabel(label);
      });
      const thumb = await makeThumb(cut);
      resultRef.current = { image: cut, thumb };
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const url = URL.createObjectURL(cut);
      previewUrlRef.current = url;
      setPreviewUrl(url);
      setBgRemoved(true);
      toast.success("фон вырезан");
    } catch {
      toast.error("не удалось вырезать фон", {
        description: "нейросеть не загрузилась — попробуйте ещё раз или оставьте как есть",
      });
    } finally {
      setCutting(false);
      setProgress(0);
      setStageLabel("");
    }
  };

  const submit = async () => {
    if (!resultRef.current) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("image", resultRef.current.image, "item.png");
      fd.append("thumb", resultRef.current.thumb, "thumb.webp");
      fd.append("name", tags.name);
      fd.append("category", tags.category);
      fd.append("colorName", tags.colorName);
      fd.append("colorHex", tags.colorHex);
      fd.append("season", tags.season);
      fd.append("note", tags.note);
      fd.append("bgRemoved", String(bgRemoved));
      const { item } = await api<{ item: ItemDTO }>("/api/items", { method: "POST", body: fd });
      addItem(item);
      toast.success("вещь в гардеробе!", {
        description: tags.name || undefined,
      });
      onOpenChange(false);
    } catch (e) {
      const msg =
        e instanceof ApiError ? e.message : "не удалось сохранить вещь, попробуйте ещё раз";
      toast.error(msg);
      setSaving(false);
    }
  };

  const patchTags = (patch: Partial<TagFormValue>) => setTags((t) => ({ ...t, ...patch }));

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[95vw] max-w-2xl overflow-y-auto scroll-slim">
        <DialogHeader>
          <DialogTitle className="display text-2xl">новая вещь</DialogTitle>
          <DialogDescription>
            перетащите фото или снимите вещь на телефон — цвет определим сами, фон при желании
            вырежем.
          </DialogDescription>
        </DialogHeader>

        {step === "pick" && (
          <div className="space-y-4">
            <div
              role="button"
              tabIndex={0}
              aria-label="зона загрузки фото: перетащите файл или нажмите для выбора"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={cn(
                "flex min-h-56 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-6 text-center transition-colors",
                dragOver
                  ? "border-accent bg-accent/5"
                  : "border-border hover:border-accent/60 hover:bg-secondary/40",
              )}
            >
              <div className="rounded-full bg-secondary p-4">
                <ImagePlus className="h-7 w-7 text-accent" aria-hidden />
              </div>
              <p className="font-medium">перетащите фото вещи сюда</p>
              <p className="text-sm text-muted-foreground">jpg, png, webp · до 25 МБ</p>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                <Button type="button" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-4 w-4" aria-hidden />
                  выбрать файл
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => cameraInputRef.current?.click()}
                >
                  <Camera className="h-4 w-4" aria-hidden />
                  снять на камеру
                </Button>
              </div>
            </div>

            {/* опция удаления фона — по умолчанию выключена */}
            <div className="flex items-start gap-3 rounded-xl border bg-secondary/40 p-3.5">
              <Switch
                id="upload-remove-bg"
                checked={removeBg}
                onCheckedChange={setRemoveBg}
                aria-label="удалить фон автоматически"
              />
              <label htmlFor="upload-remove-bg" className="cursor-pointer select-none">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <Wand2 className="h-4 w-4 text-accent" aria-hidden />
                  вырезать фон
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  нейросеть обрежет фон прямо в браузере (~минуту). выключено — фото сохранится
                  как есть, вырезать можно и потом на превью
                </span>
              </label>
            </div>
          </div>
        )}

        {step === "work" && (
          <div className="space-y-4 py-2" aria-live="polite">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-accent" aria-hidden />
              <div className="flex-1">
                <p className="text-sm font-medium">{stageLabel || "обрабатываем…"}</p>
                <p className="text-xs text-muted-foreground">
                  модель работает прямо в браузере — фото никуда не отправляется
                </p>
              </div>
              {bgRunning && (
                <Button type="button" variant="ghost" size="sm" onClick={skipBg}>
                  пропустить
                </Button>
              )}
            </div>
            {bgRunning ? (
              <Progress value={progress} aria-label={`прогресс обработки: ${progress}%`} />
            ) : (
              <Progress value={100} aria-hidden className="opacity-30" />
            )}
            <div className="flex h-40 items-center justify-center rounded-xl border">
              <Sparkles className="h-6 w-6 animate-pulse text-muted-foreground" aria-hidden />
            </div>
          </div>
        )}

        {step === "form" && previewUrl && (
          <div className="grid gap-5 sm:grid-cols-[220px_1fr]">
            <div className="space-y-2">
              {/* вещь прямо на фоне сайта — без клеточки */}
              <div className="relative overflow-hidden rounded-xl border">
                <img
                  src={previewUrl}
                  alt="предпросмотр фотографии вещи"
                  className="aspect-square w-full object-contain p-2"
                />
                <button
                  type="button"
                  onClick={() => handleOpenChange(false)}
                  className="absolute right-1.5 top-1.5 rounded-full bg-background/80 p-1 text-muted-foreground backdrop-blur hover:text-foreground"
                  aria-label="отменить загрузку"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
              <p className="text-center text-xs text-muted-foreground" aria-live="polite">
                {bgRemoved ? "фон вырезан ✓" : "фон оставлен"}
              </p>
              {!bgRemoved && (
                <div className="space-y-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => void cutBg()}
                    disabled={cutting || saving}
                  >
                    {cutting ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    ) : (
                      <Wand2 className="h-4 w-4" aria-hidden />
                    )}
                    {cutting ? stageLabel || "вырезаем…" : "вырезать фон"}
                  </Button>
                  {cutting && (
                    <Progress value={progress} aria-label={`прогресс вырезания фона: ${progress}%`} />
                  )}
                </div>
              )}
            </div>
            <div className="space-y-5">
              <TagForm value={tags} onChange={patchTags} autoColorHint={autoColor} idPrefix="up" />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={reset} disabled={saving || cutting}>
                  другое фото
                </Button>
                <Button type="button" onClick={submit} disabled={saving || cutting}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                  {saving ? "сохраняем…" : "добавить в гардероб"}
                </Button>
              </div>
            </div>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="выбрать фото вещи"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          aria-label="снять вещь на камеру"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
