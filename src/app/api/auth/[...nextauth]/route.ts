import NextAuth from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import { db } from '@/lib/db';

/**
 * Вход через Google (next-auth). Активируется ключами в .env:
 *   GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET (+ NEXTAUTH_SECRET).
 * Без ключей роут просто не регистрирует провайдера — приложение
 * продолжает работать со входом по e-mail.
 *
 * Redirect URI в Google Cloud Console:
 *   http://localhost:3000/api/auth/callback/google        (локально)
 *   https://<домен>/api/auth/callback/google               (прод)
 */

const googleConfigured = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const authOptions = {
  secret:
    process.env.NEXTAUTH_SECRET ||
    process.env.AUTH_SECRET ||
    'dev-only-insecure-secret-change-me',
  session: { strategy: 'jwt' as const },
  // понятная страница ошибки вместо стандартной «Error» next-auth
  pages: { error: '/auth/error' },
  providers: googleConfigured
    ? [
        GoogleProvider({
          clientId: process.env.GOOGLE_CLIENT_ID!,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          authorization: {
            params: { prompt: 'select_account' },
          },
        }),
      ]
    : [],
  callbacks: {
    /** при входе через google создаём/находим пользователя по e-mail */
    async signIn({ user }: { user: { email?: string | null; name?: string | null } }) {
      const email = user?.email?.toLowerCase();
      if (!email) return false;
      const existing = await db.user.findUnique({ where: { email } });
      if (!existing) {
        const name = (user?.name || email.split('@')[0] || 'модник').slice(0, 60);
        await db.user.create({ data: { email, name } });
      }
      return true;
    },
    /** кладём id пользователя БД в jwt — его читает src/lib/auth.ts */
    async jwt({ token }: { token: { email?: string | null; userId?: string } & Record<string, unknown> }) {
      const email = token.email?.toLowerCase();
      if (email && !token.userId) {
        const u = await db.user.findUnique({ where: { email }, select: { id: true } });
        if (u) token.userId = u.id;
      }
      return token;
    },
    async session({ session, token }: { session: Record<string, unknown>; token: { userId?: string } & Record<string, unknown> }) {
      if (session.user && token.userId) {
        (session.user as Record<string, unknown>).id = token.userId;
      }
      return session;
    },
  },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
