"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, LogOut, Moon, Sun, UserRoundPen } from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api-client";
import type { TabId } from "@/lib/types";
import { useAppStore } from "@/store/app-store";

const TABS: { id: TabId; label: string }[] = [
  { id: "gallery", label: "галерея" },
  { id: "generator", label: "редактор" },
  { id: "saved", label: "аутфиты" },
];

export function Header() {
  const user = useAppStore((s) => s.user);
  const tab = useAppStore((s) => s.tab);
  const setTab = useAppStore((s) => s.setTab);
  const openLook = useAppStore((s) => s.openLook);
  const renameUser = useAppStore((s) => s.renameUser);
  const logout = useAppStore((s) => s.logout);
  const { resolvedTheme, setTheme } = useTheme();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // диалог профиля
  const [profileOpen, setProfileOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profileOpen) setName(user?.name ?? "");
  }, [profileOpen, user?.name]);

  const initials = (user?.name ?? user?.email ?? "?")
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  const onTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const next = (idx + dir + TABS.length) % TABS.length;
    const el = tabRefs.current[next];
    el?.focus();
    setTab(TABS[next].id);
  };

  /** клик по имени пользователя возвращает в галерею */
  const goHome = () => {
    openLook(null);
    setTab("gallery");
  };

  const saveName = async () => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === user?.name) {
      setProfileOpen(false);
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      await renameUser(trimmed);
      toast.success("профиль сохранён");
      setProfileOpen(false);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "не удалось сохранить профиль, попробуйте ещё раз",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        к содержимому
      </a>
      <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-2 px-3 sm:gap-4 sm:px-5">
        {/* пользователь — слева, как на макете; клик возвращает в галерею */}
        <div className="flex min-w-0 items-center gap-2.5 lg:w-64">
          <button
            type="button"
            onClick={goHome}
            title="вернуться в галерею"
            className="flex min-w-0 items-center gap-2.5 rounded-full p-1 pr-2 transition-colors hover:bg-secondary/70"
            aria-label={`вернуться в галерею — ${user?.name ?? "профиль"}`}
          >
            <Avatar className="h-9 w-9 border" aria-hidden>
              <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
                {initials}
              </AvatarFallback>
            </Avatar>
            <span className="hidden max-w-40 truncate text-left text-sm font-medium leading-tight lowercase sm:block">
              {user?.name ?? user?.email}
            </span>
          </button>
        </div>

        {/* вкладки — по центру, как на макете */}
        <nav
          className="flex min-w-0 flex-1 justify-center"
          aria-label="разделы гардероба"
        >
          <div role="tablist" className="flex items-center">
            {TABS.map((t, i) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  ref={(el) => {
                    tabRefs.current[i] = el;
                  }}
                  role="tab"
                  aria-selected={active}
                  aria-controls="main"
                  tabIndex={active ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  onKeyDown={(e) => onTabKeyDown(e, i)}
                  className={cn(
                    "relative whitespace-nowrap px-2.5 py-4 text-sm transition-colors sm:px-4",
                    active
                      ? "font-medium text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-colors sm:inset-x-3",
                      active ? "bg-accent" : "bg-transparent",
                    )}
                  />
                </button>
              );
            })}
          </div>
        </nav>

        {/* действия — справа: тема, профиль, выход */}
        <div className="flex items-center justify-end gap-1 lg:w-64">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            aria-label={
              resolvedTheme === "dark" ? "включить светлую тему" : "включить тёмную тему"
            }
          >
            {resolvedTheme === "dark" ? (
              <Sun className="h-4 w-4" aria-hidden />
            ) : (
              <Moon className="h-4 w-4" aria-hidden />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setProfileOpen(true)}
            aria-label="профиль — изменить имя"
          >
            <UserRoundPen className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              void logout();
              toast.info("вы вышли из аккаунта — до встречи!");
            }}
            aria-label="выйти из аккаунта"
          >
            <LogOut className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>

      {/* профиль: имя хранится в базе — сохраняется и после перезапуска */}
      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>профиль</DialogTitle>
            <DialogDescription>
              имя хранится в вашем гардеробе — так вас увидят на странице образа, если поделитесь ссылкой
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border bg-muted/30 p-3">
              <Avatar className="h-11 w-11 border" aria-hidden>
                <AvatarFallback className="bg-accent text-sm font-semibold text-accent-foreground">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium lowercase">
                  {user?.name ?? "без имени"}
                </p>
                <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-name">имя</Label>
              <Input
                id="profile-name"
                type="text"
                autoComplete="name"
                placeholder="как вас звать?"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void saveName();
                  }
                }}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setProfileOpen(false)}
              disabled={saving}
            >
              отмена
            </Button>
            <Button type="button" onClick={() => void saveName()} disabled={saving || !name.trim()}>
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <span aria-hidden className="text-sm">
                  ✓
                </span>
              )}
              сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </header>
  );
}
