"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Loader2, Lock, Mail, Send, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api-client";
import { useAppStore } from "@/store/app-store";

/** кнопка google показывается, только если ключи настроены в .env */
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1";

type Mode = "login" | "register";

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
    <path
      fill="currentColor"
      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
    />
  </svg>
);

export function LoginView() {
  const loginAction = useAppStore((s) => s.login);
  const registerAction = useAppStore((s) => s.register);

  const [mode, setMode] = useState<Mode>("login");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setPassword2("");
  };

  // логин: имя пользователя (sssabiiinkaa) или e-mail
  const loginLooksValid = (v: string) =>
    /^[a-zA-Z0-9_.-]{3,60}$/.test(v) || /^\S+@\S+\.\S+$/.test(v);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);

    if (!loginLooksValid(login.trim())) {
      setError("похоже, в логине опечатка");
      return;
    }
    if (password.length < 6) {
      setError("пароль — минимум 6 символов");
      return;
    }
    if (mode === "register" && password !== password2) {
      setError("пароли не совпадают");
      return;
    }

    setLoading(true);
    try {
      const norm = login.trim().toLowerCase();
      if (mode === "login") {
        await loginAction(norm, password);
        toast.success("с возвращением!");
      } else {
        await registerAction(norm, password, name.trim());
        toast.success("аккаунт создан — добро пожаловать в гардероб!");
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        // аккаунта нет — сразу подсказываем переключиться на регистрацию
        setError("аккаунта с таким логином нет — зарегистрируйтесь");
        setMode("register");
      } else {
        setError(
          err instanceof ApiError ? err.message : "не получилось, попробуйте ещё раз",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  /** начало oauth-потока google (next-auth): дальше — окно выбора аккаунта */
  const [googleLoading, setGoogleLoading] = useState(false);
  const googleLogin = async () => {
    if (googleLoading) return;
    setGoogleLoading(true);
    try {
      await signIn("google", { callbackUrl: "/" });
    } catch {
      setGoogleLoading(false);
      setError("не удалось начать вход через google, попробуйте ещё раз");
    }
  };

  const isLogin = mode === "login";

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-10">
      {/* лёгкий декоративный фон */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-accent/15 blur-3xl" />
        <div className="absolute -right-24 bottom-1/4 h-72 w-72 rounded-full bg-chart-2/15 blur-3xl" />
      </div>

      <main className="relative w-full max-w-sm">
        <div className="mb-10 text-center">
          <h1 className="display text-5xl leading-none tracking-tight">гардероб</h1>
        </div>

        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm"
          noValidate
        >
          {/* переключатель вход / регистрация */}
          <div
            role="tablist"
            aria-label="вход или регистрация"
            className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
          >
            {(
              [
                ["login", "вход"],
                ["register", "регистрация"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                onClick={() => switchMode(value)}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  mode === value
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <Label htmlFor="login-name">логин</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                id="login-name"
                type="text"
                autoComplete="username"
                placeholder="имя пользователя или e-mail"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                className="pl-9"
                aria-invalid={!!error}
                aria-describedby={error ? "login-error" : undefined}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="login-password">пароль</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                id="login-password"
                type="password"
                autoComplete={isLogin ? "current-password" : "new-password"}
                placeholder="минимум 6 символов"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                maxLength={200}
                className="pl-9"
                aria-invalid={!!error}
                aria-describedby={error ? "login-error" : undefined}
                required
              />
            </div>
          </div>

          {!isLogin && (
            <>
              <div className="space-y-2">
                <Label htmlFor="login-password2">повторите пароль</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    id="login-password2"
                    type="password"
                    autoComplete="new-password"
                    placeholder="ещё раз"
                    value={password2}
                    onChange={(e) => setPassword2(e.target.value)}
                    maxLength={200}
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="login-username">
                  имя <span className="font-normal text-muted-foreground">(необязательно)</span>
                </Label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    id="login-username"
                    type="text"
                    autoComplete="name"
                    placeholder="как вас звать?"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={60}
                    className="pl-9"
                  />
                </div>
              </div>
            </>
          )}

          {error && (
            <p id="login-error" role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Send className="h-4 w-4" aria-hidden />
            )}
            {loading
              ? isLogin
                ? "входим…"
                : "создаём аккаунт…"
              : isLogin
                ? "войти в гардероб"
                : "создать аккаунт"}
          </Button>

          {isLogin && (
            <button
              type="button"
              onClick={() => switchMode("register")}
              className="block w-full text-center text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              нет аккаунта? зарегистрируйтесь
            </button>
          )}

          {GOOGLE_ENABLED && (
            <>
              <div className="flex items-center gap-3 py-1" aria-hidden>
                <span className="h-px flex-1 bg-border" />
                <span className="text-xs text-muted-foreground">или</span>
                <span className="h-px flex-1 bg-border" />
              </div>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                size="lg"
                onClick={() => void googleLogin()}
                disabled={googleLoading}
              >
                {googleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <GoogleIcon />
                )}
                {googleLoading ? "открываем google…" : "продолжить с google"}
              </Button>
            </>
          )}

          <p className="text-center text-xs text-muted-foreground">
            логин — имя пользователя или e-mail; пароль хранится только в виде хэша
            {GOOGLE_ENABLED ? " — или воспользуйтесь google" : ""}.
          </p>
        </form>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          без подписки. без лимитов на вещи. конфиденциально: фото обрабатываются на устройстве.
        </p>
      </main>
    </div>
  );
}
