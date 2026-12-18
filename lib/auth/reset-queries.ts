// Query token reset password. Menerima executor (db atau transaksi) supaya bisa diuji dalam transaksi rollback.
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { auditLogs, db, passwordResetTokens, users } from "@/lib/db";
import { resetExpiry, RESET_TOKEN_TTL_MS } from "./reset-token";

export type Exec = Pick<typeof db, "select" | "insert" | "update" | "delete">;
export type TxExec = Exec & Pick<typeof db, "transaction">;

export type ResetUser = { id: string; email: string; name: string; isActive: boolean };

export async function findUserByEmail(exec: Exec, email: string): Promise<ResetUser | null> {
  const [u] = await exec
    .select({ id: users.id, email: users.email, name: users.name, isActive: users.isActive })
    .from(users)
    .where(eq(users.email, email));
  return u ?? null;
}

/** Batalkan semua token lama user (dipakai, kedaluwarsa, maupun aktif), buang token kedaluwarsa siapa pun, lalu simpan yang baru. */
export async function issueResetToken(exec: Exec, userId: string, tokenHash: string, now: Date, ttlMs: number = RESET_TOKEN_TTL_MS) {
  await exec.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId));
  await exec.delete(passwordResetTokens).where(lt(passwordResetTokens.expiresAt, now));
  await exec.insert(passwordResetTokens).values({ userId, tokenHash, expiresAt: resetExpiry(now, ttlMs) });
}

/** Tanpa mengubah apa pun: apakah token masih bisa dipakai (untuk halaman reset). */
export async function isResetTokenUsable(exec: Exec, tokenHash: string, now: Date): Promise<boolean> {
  const [row] = await exec
    .select({ id: passwordResetTokens.id })
    .from(passwordResetTokens)
    .innerJoin(users, eq(users.id, passwordResetTokens.userId))
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, now),
        eq(users.isActive, true),
      ),
    );
  return !!row;
}

/** Satu UPDATE atomik: dua permintaan serentak dengan token yang sama, hanya satu yang mendapat baris. */
export async function consumeResetToken(exec: Exec, tokenHash: string, now: Date): Promise<string | null> {
  const [row] = await exec
    .update(passwordResetTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, now),
      ),
    )
    .returning({ userId: passwordResetTokens.userId });
  return row?.userId ?? null;
}

class Abort extends Error {
  constructor(public reason: "invalid" | "same_password") {
    super(reason);
  }
}

export type ApplyResult =
  | { ok: true; user: { id: string; email: string; name: string } }
  | { ok: false; reason: "invalid" | "same_password" };

/**
 * Pakai token dan ganti password dalam satu transaksi. Bila user nonaktif atau password sama dengan yang lama,
 * transaksi dibatalkan sehingga token tidak terpakai.
 */
export async function applyPasswordReset(
  exec: TxExec,
  p: {
    tokenHash: string;
    newPassword: string;
    now: Date;
    hash: (pw: string) => Promise<string>;
    verify: (pw: string, hash: string) => Promise<boolean>;
  },
): Promise<ApplyResult> {
  const newHash = await p.hash(p.newPassword);
  try {
    return await exec.transaction(async (tx) => {
      const userId = await consumeResetToken(tx, p.tokenHash, p.now);
      if (!userId) throw new Abort("invalid");
      const [u] = await tx.select().from(users).where(eq(users.id, userId));
      if (!u || !u.isActive) throw new Abort("invalid");
      if (await p.verify(p.newPassword, u.passwordHash)) throw new Abort("same_password");
      await tx.update(users).set({ passwordHash: newHash, passwordChangedAt: p.now, updatedAt: p.now }).where(eq(users.id, userId));
      await tx.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId));
      await tx.insert(auditLogs).values({ userId, action: "password_reset.complete", entityType: "user", entityId: userId });
      return { ok: true as const, user: { id: u.id, email: u.email, name: u.name } };
    });
  } catch (e) {
    if (e instanceof Abort) return { ok: false, reason: e.reason };
    throw e;
  }
}

// Tanpa token, tanpa email: hanya id user dan aksi.
export async function writeUserAudit(exec: Exec, userId: string, action: "password_reset.request") {
  await exec.insert(auditLogs).values({ userId, action, entityType: "user", entityId: userId });
}

/** Jumlah query setara issueResetToken, untuk email yang tidak bisa direset (waktu respons seragam). Tidak mengubah data. */
export async function idleResetWork(exec: Exec, now: Date) {
  await exec.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, "00000000-0000-0000-0000-000000000000"));
  await exec.delete(passwordResetTokens).where(lt(passwordResetTokens.expiresAt, now));
  await exec.select({ id: users.id }).from(users).where(eq(users.id, "00000000-0000-0000-0000-000000000000"));
}
