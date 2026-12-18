import { auth } from "@/auth";
import { authorize, type AuthzResult, type Permission } from "./authorize";

const MESSAGES = {
  unauthenticated: "Sesi berakhir. Silakan login kembali.",
  inactive: "Akun Anda tidak aktif.",
  forbidden: "Anda tidak punya izin untuk aksi ini.",
} as const;

export function denialMessage(r: Extract<AuthzResult, { ok: false }>): string {
  return MESSAGES[r.reason];
}

/** Panggil di awal SETIAP server action. Mengembalikan hasil otorisasi, bukan melempar. */
export async function requireAccess(permission: Permission): Promise<AuthzResult> {
  const session = await auth();
  return authorize(session?.user, permission);
}
