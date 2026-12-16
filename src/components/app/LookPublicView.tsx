"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, LayoutGrid, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api-client";
import {
  DRESS_CODE_LABELS,
  PALETTE_LABELS,
  SEASON_LABELS,
  itemTitle,
  type LookDTO,
} from "@/lib/types";
import { useAppStore } from "@/store/app-store";
import { copyText, lookShareUrl } from "@/lib/share";
import { LookPreview } from "./LookPreview";

interface PublicData {
  look: LookDTO;
  author: string;
}

export function LookPublicView() {
  const shareId = useAppStore((s) => s.lookShareId);
  const openLook = useAppStore((s) => s.openLook);
  const user = useAppStore((s) => s.user);
  const setTab = useAppStore((s) => s.setTab);

  const [result, setResult] = useState<{
    shareId: string;
    data?: PublicData;
    error?: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<"stack" | "board">("stack");

  useEffect(() => {
    if (!shareId) return;
    let alive = true;
    api<PublicData>(`/api/looks/public/${shareId}`)
      .then((d) => {
        if (alive) setResult({ shareId, data: d });
      })
      .catch(() => {
        if (alive) setResult({ shareId, error: true });
      });
    return () => {
      alive = false;
    };
  }, [shareId]);

  const current = result?.shareId === shareId ? result : null;
  const state: "loading" | "ok" | "notfound" = !current
    ? "loading"
    : current.error
      ? "notfound"
      : "ok";
  const data = current?.data ?? null;

  useEffect(() => {
    if (state !== "ok" || !data) return;
    document.title = `${data.look.title} — гардероб`;
    return () => {
      document.title = "гардероб — твой цифровой гардероб";
    };
  }, [state, data]);

  if (!shareId) return null;

  const copyLink = async () => {
    const ok = await copyText(lookShareUrl(shareId));
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success("ссылка скопирована");
    } else {
      toast.error("не удалось скопировать — выделите ссылку в адресной строке");
    }
  };

  const close = () => {
    openLook(null);
    if (!user) setTab("gallery");
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-10 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-4">
          <button
            type="button"
            onClick={close}
            className="display text-2xl leading-none"
            aria-label="вернуться в гардероб"
          >
            гардероб
          </button>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={copyLink}>
              {copied ? (
                <Check className="h-4 w-4 text-green-600" aria-hidden />
              ) : (
                <Copy className="h-4 w-4" aria-hidden />
              )}
              <span className="hidden sm:inline">скопировать ссылку</span>
              <span className="sm:hidden">ссылка</span>
            </Button>
            {user && (
              <Button variant="ghost" size="icon" onClick={close} aria-label="закрыть и вернуться">
                <X className="h-4 w-4" aria-hidden />
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-10">
        {state === "loading" && (
          <div className="flex flex-col items-center gap-3 py-24" aria-live="polite">
            <Loader2 className="h-8 w-8 animate-spin text-accent" aria-hidden />
            <p className="text-sm text-muted-foreground">открываем образ…</p>
          </div>
        )}

        {state === "notfound" && (
          <div className="flex flex-col items-center gap-4 py-24 text-center">
            <p className="display text-3xl">образ не найден</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              ссылка недействительна или автор удалил образ. попросите свежую ссылку — или соберите
              свой гардероб.
            </p>
            <Button onClick={close}>собрать свой гардероб</Button>
          </div>
        )}

        {state === "ok" && data && (
          <article className="grid items-start gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
            <div className="mx-auto w-full max-w-sm md:max-w-none">
              <div className="mb-3 flex justify-end">
                <div className="flex rounded-lg border p-0.5" role="group" aria-label="вид образа">
                  <button
                    type="button"
                    aria-pressed={mode === "stack"}
                    onClick={() => setMode("stack")}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs transition-colors",
                      mode === "stack"
                        ? "bg-secondary font-medium"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    стопка
                  </button>
                  <button
                    type="button"
                    aria-pressed={mode === "board"}
                    onClick={() => setMode("board")}
                    className={cn(
                      "flex items-center gap-1 rounded-md px-2.5 py-1 text-xs transition-colors",
                      mode === "board"
                        ? "bg-secondary font-medium"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <LayoutGrid className="h-3 w-3" aria-hidden />
                    мудборд
                  </button>
                </div>
              </div>

              {mode === "stack" ? (
                <LookPreview items={data.look.items} className="border" />
              ) : (
                <div className="grid grid-cols-2 gap-2" role="list" aria-label="вещи образа мудбордом">
                  {data.look.items.map((it) => (
                    <div key={`${it.id}-${it.photoId ?? "main"}`} className="overflow-hidden rounded-xl border">
                      <img
                        src={it.thumb}
                        alt={itemTitle(it)}
                        loading="lazy"
                        className="aspect-square w-full object-contain"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <h1 className="display text-3xl sm:text-4xl">{data.look.title}</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  от {data.author.toLowerCase()} ·{" "}
                  {new Date(data.look.createdAt).toLocaleDateString("ru-RU", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <Badge>{DRESS_CODE_LABELS[data.look.dressCode]}</Badge>
                <Badge variant="secondary">{SEASON_LABELS[data.look.season]}</Badge>
                <Badge variant="secondary">{PALETTE_LABELS[data.look.palette]}</Badge>
              </div>

              {data.look.notes && (
                <blockquote className="rounded-xl border-l-2 border-accent bg-secondary/50 px-4 py-3 text-sm italic">
                  {data.look.notes}
                </blockquote>
              )}

              <section aria-label="вещи в образе">
                <h2 className="section-label mb-2">вещи в образе · {data.look.items.length}</h2>
                <ul className="space-y-1.5">
                  {data.look.items.map((it) => (
                    <li
                      key={`${it.id}-${it.photoId ?? "main"}`}
                      className="flex items-center gap-3 rounded-lg border bg-card px-2.5 py-1.5"
                    >
                      <img
                        src={it.thumb}
                        alt=""
                        loading="lazy"
                        className="h-10 w-10 rounded-md object-contain"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {itemTitle(it)}
                      </span>
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-black/10 dark:border-white/15"
                        style={{ backgroundColor: it.colorHex }}
                        aria-label={it.colorName}
                        role="img"
                      />
                    </li>
                  ))}
                </ul>
              </section>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button onClick={copyLink}>
                  {copied ? (
                    <Check className="h-4 w-4" aria-hidden />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden />
                  )}
                  {copied ? "скопировано!" : "поделиться с друзьями"}
                </Button>
                {!user && (
                  <Button variant="outline" onClick={close}>
                    <ExternalLink className="h-4 w-4" aria-hidden />
                    собрать свой гардероб
                  </Button>
                )}
              </div>
            </div>
          </article>
        )}
      </main>

      <footer className="border-t py-4 text-center text-xs text-muted-foreground">
        цифровой гардероб · без подписок и лимитов
      </footer>
    </div>
  );
}
