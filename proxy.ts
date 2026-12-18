import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

// Pagar pertama: redirect ke /login bila tidak ada sesi. Bukan satu-satunya pagar:
// setiap server action memanggil requireAccess() (lib/auth/guard.ts).
const { auth } = NextAuth(authConfig);
export default auth;

export const config = {
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)"],
};
