// Alur permintaan reset password. Semua I/O diinjeksi supaya bisa diuji tanpa DB dan tanpa SMTP.
import { createLoginLimiter, type AttemptStore, type RateLimitConfig } from "./rate-limit";
import { generateResetToken } from "./reset-token";
import type { ResetUser } from "./reset-queries";
import type { Mailer } from "@/lib/mail/mailer";
import { resetEmail, resetUrl } from "@/lib/mail/templates";

const HOUR = 60 * 60 * 1000;
export const RESET_EMAIL_LIMIT: RateLimitConfig = { maxFailures: 3, windowMs: HOUR };
export const RESET_IP_LIMIT: RateLimitConfig = { maxFailures: 10, windowMs: HOUR };

export const resetEmailKey = (email: string) => `reset-email:${email.trim().toLowerCase()}`;
export const resetIpKey = (ip: string) => `reset-ip:${ip}`;

export const GENERIC_REQUEST_MESSAGE =
  "Jika email terdaftar, tautan untuk mengatur ulang password sudah dikirim. Periksa kotak masuk Anda; tautan berlaku 30 menit.";
export const IP_LIMITED_MESSAGE = "Terlalu banyak permintaan dari jaringan ini. Coba lagi nanti.";

export type RequestDeps = {
  store: AttemptStore;
  findUser(email: string): Promise<ResetUser | null>;
  issueToken(userId: string, tokenHash: string, now: Date): Promise<void>;
  /** Pekerjaan setara untuk email yang tidak bisa direset, supaya waktu respons seragam. */
  idleWork(): Promise<void>;
  audit(userId: string): Promise<void>;
  mailer(): Mailer;
  origin(): string;
  /** Jalankan setelah respons dikirim (next/server after). Kegagalan tidak boleh sampai ke user. */
  defer(task: () => Promise<void>): void;
  log(message: string): void;
  now?: () => Date;
};

export type RequestOutcome = { ok: true; message: string } | { ok: false; error: string };

export async function requestPasswordReset(deps: RequestDeps, email: string, ip: string | null): Promise<RequestOutcome> {
  const now = (deps.now ?? (() => new Date()))();
  const emailLimiter = createLoginLimiter(deps.store, RESET_EMAIL_LIMIT);
  const ipLimiter = createLoginLimiter(deps.store, RESET_IP_LIMIT);
  const emailKeys = [resetEmailKey(email)];
  const ipKeys = ip ? [resetIpKey(ip)] : [];

  // Blokir per IP tidak bergantung pada email, jadi aman ditampilkan. Blokir per email tetap generik.
  if (ipKeys.length && (await ipLimiter.check(ipKeys, now)).blocked) return { ok: false, error: IP_LIMITED_MESSAGE };
  const emailBlocked = (await emailLimiter.check(emailKeys, now)).blocked;
  if (!emailBlocked) {
    await emailLimiter.fail(emailKeys, now);
    if (ipKeys.length) await ipLimiter.fail(ipKeys, now);
  }
  const generic: RequestOutcome = { ok: true, message: GENERIC_REQUEST_MESSAGE };
  if (emailBlocked) {
    await deps.idleWork();
    return generic;
  }

  const user = await deps.findUser(email);
  if (!user || !user.isActive) {
    await deps.idleWork();
    return generic;
  }

  const { token, hash } = generateResetToken();
  await deps.issueToken(user.id, hash, now);
  await deps.audit(user.id);
  deps.defer(async () => {
    try {
      const url = resetUrl(deps.origin(), token);
      await deps.mailer().send(resetEmail({ to: user.email, name: user.name, url }));
    } catch (e) {
      // Tanpa tautan, token, maupun isi pesan galat (bisa memuat alamat email).
      deps.log(`Gagal mengirim email reset password: ${e instanceof Error ? e.name : "error"}`);
    }
  });
  return generic;
}
