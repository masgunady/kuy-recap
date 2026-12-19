"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";

// Sengaja tanpa requireAccess(): ini pintu masuk login untuk user yang belum punya sesi.
export async function loginAction(
  _prev: { error?: string } | undefined,
  formData: FormData,
): Promise<{ error?: string } | undefined> {
  try {
    await signIn("credentials", {
      identifier: formData.get("identifier"),
      password: formData.get("password"),
      redirectTo: "/",
    });
  } catch (e) {
    if (e instanceof AuthError) {
      if ((e as { code?: string }).code === "rate_limited")
        return { error: "Terlalu banyak percobaan gagal. Coba lagi dalam beberapa menit." };
      return { error: "Email/NP atau password salah." };
    }
    throw e; // NEXT_REDIRECT harus dilempar ulang
  }
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
