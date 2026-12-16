"use client";

import { useEffect } from "react";
import { useAppStore } from "@/store/app-store";
import { Header } from "./Header";
import { LoginView } from "./LoginView";
import { GalleryView } from "./GalleryView";
import { GeneratorView } from "./GeneratorView";
import { SavedView } from "./SavedView";
import { LookPublicView } from "./LookPublicView";

function Splash() {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-3"
      aria-live="polite"
    >
      <p className="display animate-pulse text-4xl">гардероб</p>
    </div>
  );
}

export function AppShell() {
  const authChecked = useAppStore((s) => s.authChecked);
  const user = useAppStore((s) => s.user);
  const tab = useAppStore((s) => s.tab);
  const lookShareId = useAppStore((s) => s.lookShareId);
  const init = useAppStore((s) => s.init);

  useEffect(() => {
    void init();
  }, [init]);

  if (!authChecked) return <Splash />;

  // публичная страница образа — доступна всем, без регистрации
  if (lookShareId) return <LookPublicView />;

  if (!user) return <LoginView />;

  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <main
        id="main"
        role="tabpanel"
        aria-label={tab === "gallery" ? "галерея" : tab === "generator" ? "редактор" : "аутфиты"}
        className="min-h-0 flex-1"
      >
        {tab === "gallery" && <GalleryView />}
        {tab === "generator" && <GeneratorView />}
        {tab === "saved" && <SavedView />}
      </main>
    </div>
  );
}
