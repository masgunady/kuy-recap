// Validasi input forgot/reset password (murni).
import { z } from "zod";
import { validatePassword } from "./password-policy";
import { looksLikeToken } from "./reset-token";

export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

const requestSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email wajib diisi.")
    .max(254, "Email terlalu panjang.")
    .pipe(z.email("Format email tidak valid.")),
});

export function parseRequestInput(raw: unknown): Parsed<{ email: string }> {
  const r = requestSchema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, error: r.error.issues[0].message };
}

export type ResetInput = { token: string; password: string };

export function parseResetInput(raw: { token?: unknown; password?: unknown; confirm?: unknown }): Parsed<ResetInput> {
  if (!looksLikeToken(raw.token)) return { ok: false, error: "Tautan reset tidak valid atau sudah kedaluwarsa." };
  if (typeof raw.password !== "string" || typeof raw.confirm !== "string")
    return { ok: false, error: "Password wajib diisi." };
  const bad = validatePassword(raw.password);
  if (bad) return { ok: false, error: bad };
  if (raw.password !== raw.confirm) return { ok: false, error: "Konfirmasi password tidak sama." };
  return { ok: true, data: { token: raw.token, password: raw.password } };
}
