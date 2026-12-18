import type { NextAuthConfig } from "next-auth";

// Konfigurasi ringan tanpa akses DB, dipakai proxy.ts. Proxy hanya memeriksa ada tidaknya sesi.
// Pemeriksaan is_active dan role dilakukan di auth.ts (callback jwt) dan di setiap server action.
// Hanya route ini yang terbuka tanpa sesi. Pencocokan persis, bukan prefix.
export const PUBLIC_PATHS: readonly string[] = ["/login", "/forgot-password", "/reset-password"];

export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  providers: [],
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      // Route publik selalu terbuka. Jangan redirect user yang "login" dari /login: proxy hanya melihat JWT,
      // sedangkan user nonaktif ditolak di layout, sehingga redirect itu akan membuat loop.
      if (PUBLIC_PATHS.includes(nextUrl.pathname)) return true;
      return !!auth?.user;
    },
  },
} satisfies NextAuthConfig;
