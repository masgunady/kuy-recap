import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, users } from "@/lib/db";
import { authConfig } from "./auth.config";
import { canLogin } from "@/lib/auth/authorize";
import { createLoginLimiter, loginKeys } from "@/lib/auth/rate-limit";
import { pgAttemptStore } from "@/lib/auth/rate-limit-store";

export class RateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}

type AppToken = { id?: string; role?: string; isActive?: boolean };

const limiter = createLoginLimiter(pgAttemptStore);
// Hash tiruan supaya waktu respons email tak dikenal mirip dengan password salah.
const DUMMY_HASH = bcrypt.hashSync("dummy-password", 12);

function clientIp(request: Request): string | null {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials, request) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;

        const keys = loginKeys(email, clientIp(request));
        const status = await limiter.check(keys);
        if (status.blocked) throw new RateLimitedError();

        const [user] = await db.select().from(users).where(eq(users.email, email));
        const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

        if (!user || !passwordOk || !canLogin(user)) {
          await limiter.fail(keys);
          return null;
        }
        await limiter.succeed(keys);
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    // Dijalankan setiap auth() dipanggil di server: role dan is_active selalu dibaca ulang dari DB,
    // jadi user yang dinonaktifkan langsung ditolak walau JWT masih berlaku. Gagal DB = ditolak.
    async jwt({ token: rawToken, user }) {
      const token = rawToken as typeof rawToken & AppToken;
      if (user?.id) token.id = user.id;
      if (!token.id) return token;
      try {
        const [row] = await db
          .select({ role: users.role, isActive: users.isActive })
          .from(users)
          .where(eq(users.id, token.id));
        token.role = row?.role;
        token.isActive = row?.isActive === true;
      } catch {
        token.isActive = false;
      }
      return token;
    },
    async session({ session, token: rawToken }) {
      const token = rawToken as typeof rawToken & AppToken;
      session.user.id = token.id ?? "";
      session.user.role = token.role ?? "";
      session.user.isActive = token.isActive === true;
      return session;
    },
  },
});
