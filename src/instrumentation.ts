/**
 * Хук Next.js: выполняется один раз при старте сервера (в том числе на
 * холодном старте serverless-функции Vercel). Здесь — автоинициализация
 * базы на хостинге: таблицы + аккаунт владельца (только для Postgres).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  try {
    const { db } = await import('@/lib/db');
    const { ensureDbReady } = await import('@/lib/db-init');
    await ensureDbReady(db);
  } catch (e) {
    // не роняем сервер: роуты входа повторят попытку и покажут понятную ошибку
    console.error('db init error', e);
  }
}
