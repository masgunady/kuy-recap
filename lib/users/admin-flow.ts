// Alur admin: buat akun lalu kirim undangan, dan kirim ulang undangan/reset. I/O diinjeksi supaya bisa diuji
// dengan FakeMailer dan tanpa DB. Admin tidak pernah melihat atau mengetahui password.
import { randomBytes } from "node:crypto";
import type { Mailer } from "@/lib/mail/mailer";
import { inviteEmail, resetEmail, resetUrl } from "@/lib/mail/templates";
import { generateResetToken, INVITE_TOKEN_TTL_MS, RESET_TOKEN_TTL_MS } from "@/lib/auth/reset-token";
import { cooldownLeft, isPendingInvite } from "./rules";
import type { AccessTarget, AuditAction, CreateResult } from "./queries";
import type { CreateUserInput } from "./validation";

export type FlowResult<T> = { ok: true; data: T } | { ok: false; error: string };

export type MailDeps = {
  mailer(): Mailer;
  origin(): string;
  log(message: string): void;
  now?: () => Date;
};

export const EMAIL_FAILED_NOTE = "Email gagal terkirim. Gunakan tombol kirim ulang undangan.";

/** Kirim email; kegagalan tidak boleh melempar dan tidak boleh mencetak tautan, token, atau alamat. */
async function trySend(deps: MailDeps, build: () => Parameters<Mailer["send"]>[0]): Promise<boolean> {
  try {
    await deps.mailer().send(build());
    return true;
  } catch (e) {
    deps.log(`Gagal mengirim email manajemen user: ${e instanceof Error ? e.name : "error"}`);
    return false;
  }
}

export type CreateDeps = MailDeps & {
  hash(pw: string): Promise<string>;
  createUser(p: { actorId: string; input: CreateUserInput; passwordHash: string; tokenHash: string; now: Date }): Promise<CreateResult>;
};

export const DUPLICATE_EMAIL_MESSAGE = "Email sudah terdaftar. Cek daftar user (akun mungkin nonaktif).";
export const DUPLICATE_NP_MESSAGE = "NP sudah dipakai user lain.";

export async function createUserFlow(
  deps: CreateDeps,
  actorId: string,
  input: CreateUserInput,
): Promise<FlowResult<{ id: string; emailSent: boolean }>> {
  const now = (deps.now ?? (() => new Date()))();
  // Password acak yang tidak diketahui siapa pun; akun baru bisa dipakai setelah pemilik mengatur password lewat tautan.
  const passwordHash = await deps.hash(randomBytes(32).toString("base64url"));
  const { token, hash: tokenHash } = generateResetToken();
  const created = await deps.createUser({ actorId, input, passwordHash, tokenHash, now });
  if (!created.ok) return { ok: false, error: created.reason === "duplicate_np" ? DUPLICATE_NP_MESSAGE : DUPLICATE_EMAIL_MESSAGE };
  const emailSent = await trySend(deps, () =>
    inviteEmail({ to: input.email, name: input.name, url: resetUrl(deps.origin(), token) }),
  );
  return { ok: true, data: { id: created.id, emailSent } };
}

export type AccessDeps = MailDeps & {
  findTarget(id: string): Promise<AccessTarget | null>;
  lastIssuedAt(id: string): Promise<Date | null>;
  issueToken(userId: string, tokenHash: string, now: Date, ttlMs: number): Promise<void>;
  audit(p: { actorId: string; targetId: string; action: AuditAction; meta: Record<string, unknown> }): Promise<void>;
};

export type AccessKind = "invite" | "reset";

/** Kirim undangan (akun belum pernah dipakai) atau tautan reset (akun lain). Jenis ditentukan server. */
export async function sendAccessEmailFlow(
  deps: AccessDeps,
  actorId: string,
  targetId: string,
): Promise<FlowResult<{ kind: AccessKind; emailSent: boolean }>> {
  const now = (deps.now ?? (() => new Date()))();
  if (actorId === targetId)
    return { ok: false, error: "Untuk akun Anda sendiri, gunakan halaman Lupa password." };
  const target = await deps.findTarget(targetId);
  if (!target) return { ok: false, error: "User tidak ditemukan." };
  if (!target.isActive) return { ok: false, error: "Akun nonaktif. Aktifkan dulu sebelum mengirim tautan." };
  const wait = cooldownLeft(await deps.lastIssuedAt(targetId), now);
  if (wait > 0)
    return { ok: false, error: `Tautan baru saja dikirim. Coba lagi dalam ${Math.ceil(wait / 60000)} menit.` };

  const kind: AccessKind = isPendingInvite(target) ? "invite" : "reset";
  const { token, hash } = generateResetToken();
  await deps.issueToken(targetId, hash, now, kind === "invite" ? INVITE_TOKEN_TTL_MS : RESET_TOKEN_TTL_MS);
  const url = resetUrl(deps.origin(), token);
  const emailSent = await trySend(deps, () =>
    kind === "invite"
      ? inviteEmail({ to: target.email, name: target.name, url })
      : resetEmail({ to: target.email, name: target.name, url }),
  );
  await deps.audit({
    actorId,
    targetId,
    action: kind === "invite" ? "user.invite_send" : "user.reset_send",
    meta: { emailSent },
  });
  return { ok: true, data: { kind, emailSent } };
}
