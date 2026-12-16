"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Loader2, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api-client";
import { useAppStore } from "@/store/app-store";

/** кнопка google показывается, только если ключи настроены в .env */
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1";

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
    <path
      fill="currentColor"
      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
    />
  </svg>
);

export function LoginView() {
  const login = useAppStore((s) => s.login);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("похоже, в e-mail опечатка");
      return;
    }
    setLoading(true);
    try {
      await login(email.trim().toLowerCase(), name.trim());
      toast.success("добро пожаловать в гардероб!");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "не удалось войти, попробуйте ещё раз");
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
      // signIn сам получает csrf-токен и перенаправляет на выбор аккаунта google
      await signIn("google", { callbackUrl: "/" });
    } catch {
      setGoogleLoading(false);
      setError("не удалось начать вход через google, попробуйте ещё раз");
    }
  };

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
          <div className="space-y-2">
            <Label htmlFor="login-email">e-mail</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9"
                aria-invalid={!!error}
                aria-describedby={error ? "login-error" : undefined}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="login-name">
              имя <span className="font-normal text-muted-foreground">(необязательно)</span>
            </Label>
            <Input
              id="login-name"
              type="text"
              autoComplete="name"
              placeholder="как вас звать?"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
            />
          </div>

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
            {loading ? "входим…" : "войти в гардероб"}
          </Button>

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
            вход по e-mail без пароля: аккаунт создаётся сразу, письмо не отправляется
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
