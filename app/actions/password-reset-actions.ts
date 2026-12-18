"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { createMailer, getAppOrigin } from "@/lib/mail/mailer";
import { passwordChangedEmail } from "@/lib/mail/templates";
import { pgAttemptStore } from "@/lib/auth/rate-limit-store";
import { requestPasswordReset } from "@/lib/auth/password-reset";
import { parseRequestInput, parseResetInput } from "@/lib/auth/reset-validation";
import { hashResetToken } from "@/lib/auth/reset-token";
import { applyPasswordReset, findUserByEmail, idleResetWork, issueResetToken, writeUserAudit } from "@/lib/auth/reset-queries";

// Dua action ini sengaja publik (tanpa requireAccess): pengguna belum punya sesi.
// Pagarnya: rate limit (permintaan) dan token sekali pakai (penggantian).

type State = { ok: boolean; message?: string; error?: string } | undefined;

export async function requestResetAction(_prev: State, formData: FormData): Promise<State> {
  const parsed = parseRequestInput({ email: formData.get("email") });
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const out = await requestPasswordReset(
    {
      store: pgAttemptStore,
      findUser: (email) => findUserByEmail(db, email),
      issueToken: (userId, hash, now) => issueResetToken(db, userId, hash, now),
      idleWork: () => idleResetWork(db, new Date()),
      audit: (userId) => writeUserAudit(db, userId, "password_reset.request"),
      mailer: () => createMailer(),
      origin: () => getAppOrigin(),
      defer: (task) => after(task),
      log: (m) => console.error(m),
    },
    parsed.data.email,
    ip,
  );
  return out.ok ? { ok: true, message: out.message } : { ok: false, error: out.error };
}

export async function resetPasswordAction(_prev: State, formData: FormData): Promise<State> {
  const parsed = parseResetInput({
    token: formData.get("token"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const result = await applyPasswordReset(db, {
    tokenHash: hashResetToken(parsed.data.token),
    newPassword: parsed.data.password,
    now: new Date(),
    hash: (pw) => bcrypt.hash(pw, 12),
    verify: (pw, h) => bcrypt.compare(pw, h),
  });
  if (!result.ok) {
    return {
      ok: false,
      error:
        result.reason === "same_password"
          ? "Password baru tidak boleh sama dengan password lama."
          : "Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan baru.",
    };
  }
  // Pemilik akun login ulang dengan password baru; hitungan gagal login dibersihkan karena kepemilikan email terbukti.
  await pgAttemptStore.reset(`email:${result.user.email}`);
  after(async () => {
    try {
      await createMailer().send(passwordChangedEmail({ to: result.user.email, name: result.user.name }));
    } catch (e) {
      console.error(`Gagal mengirim pemberitahuan password diganti: ${e instanceof Error ? e.name : "error"}`);
    }
  });
  return { ok: true, message: "Password berhasil diganti. Silakan masuk dengan password baru." };
}
