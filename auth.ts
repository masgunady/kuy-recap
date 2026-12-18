import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, users } from "@/lib/db";
import { authConfig } from "./auth.config";
import { canLogin } from "@/lib/auth/authorize";
import { createLoginLimiter, loginKeys } from "@/lib/auth/rate-limit";
import { refreshToken, type AppToken } from "@/lib/auth/session";
import { pgAttemptStore } from "@/lib/auth/rate-limit-store";
import { touchLastLogin } from "@/lib/users/queries";

export class RateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}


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
        // Informasi saja: gagal mencatat tidak boleh menggagalkan login.
        await touchLastLogin(db, user.id, new Date()).catch(() => {});
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    // Dijalankan setiap auth() dipanggil di server: role, is_active, dan password_changed_at dibaca ulang dari DB.
    // User nonaktif atau sesi yang terbit sebelum password diganti langsung ditolak. Gagal DB = ditolak.
    async jwt({ token, user }) {
      return refreshToken(token as typeof token & AppToken, user, async (id) => {
        const [row] = await db
          .select({ role: users.role, isActive: users.isActive, passwordChangedAt: users.passwordChangedAt })
          .from(users)
          .where(eq(users.id, id));
        return row;
      });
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
