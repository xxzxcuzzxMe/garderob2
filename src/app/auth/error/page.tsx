import Link from "next/link";

/** Страница ошибок входа через google (next-auth приводит сюда с ?error=<код>). */

const MESSAGES: Record<string, { title: string; hint: string }> = {
  OAuthCallback: {
    title: "google не принял ключи приложения",
    hint: "чаще всего client secret недействителен или скопирован с пробелом. зайдите в google cloud console → apis & services → credentials → ваш oauth client: если секрет пересоздавали — возьмите действующий, впишите его в .env в GOOGLE_CLIENT_SECRET (без кавычек и пробелов) и перезапустите dev-сервер.",
  },
  Configuration: {
    title: "конфигурация oauth не сошлась",
    hint: "проверьте в google cloud console → credentials → authorized redirect uris точную строку http://localhost:3000/api/auth/callback/google (для деплоя — https://<домен>/api/auth/callback/google) и что client id в .env совпадает.",
  },
  AccessDenied: {
    title: "вход запрещён",
    hint: "аккаунт google не дал доступ к e-mail, либо приложение в режиме testing и ваш e-mail не добавлен в test users (google cloud console → oauth consent screen).",
  },
  Verification: {
    title: "проверка безопасности не прошла",
    hint: "cookie-проверки не сошлись — закройте вкладку, откройте заново и попробуйте ещё раз. если повторяется — очистите cookie сайта localhost:3000.",
  },
  Default: {
    title: "не удалось войти",
    hint: "посмотрите последние строки в терминале, где запущен dev-сервер — там указана точная причина.",
  },
};

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const known = error && MESSAGES[error] ? error : "Default";
  const { title, hint } = MESSAGES[known];

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-destructive/10 blur-3xl" />
      </div>

      <main className="relative w-full max-w-sm">
        <div className="mb-10 text-center">
          <h1 className="display text-5xl leading-none tracking-tight">гардероб</h1>
        </div>

        <div className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
          <div className="space-y-1 text-center">
            <p className="text-sm font-medium uppercase tracking-wide text-destructive">
              вход не получился
            </p>
            <p className="text-lg font-medium leading-snug lowercase">{title}</p>
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground lowercase">{hint}</p>

          {error && error !== "Default" && (
            <p className="rounded-lg border bg-muted/40 px-3 py-2 text-center font-mono text-xs text-muted-foreground">
              код: {error}
            </p>
          )}

          <Link
            href="/"
            className="block w-full rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            попробовать снова
          </Link>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground lowercase">
          вход по e-mail без пароля работает независимо — можно войти им.
        </p>
      </main>
    </div>
  );
}
