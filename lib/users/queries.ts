// Query manajemen user. Menerima executor (db atau transaksi) supaya bisa diuji dalam transaksi rollback.
// Tidak ada password_hash di hasil mana pun.
import { and, asc, count, eq, max } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { auditLogs, db, passwordResetTokens, users } from "@/lib/db";
import { issueResetToken } from "@/lib/auth/reset-queries";
import { INVITE_TOKEN_TTL_MS } from "@/lib/auth/reset-token";
import { checkChange, type RuleDenial } from "./rules";
import type { CreateUserInput, UserRole } from "./validation";

export type Exec = Pick<typeof db, "select" | "insert" | "update" | "delete">;
export type TxExec = Exec & Pick<typeof db, "transaction">;

export async function listUsers(exec: Exec = db) {
  const creator = alias(users, "creator");
  return exec
    .select({
      id: users.id,
      email: users.email,
      np: users.np,
      name: users.name,
      role: users.role,
      isActive: users.isActive,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      passwordChangedAt: users.passwordChangedAt,
      createdByName: creator.name,
    })
    .from(users)
    .leftJoin(creator, eq(creator.id, users.createdBy))
    .orderBy(asc(users.createdAt), asc(users.id));
}

export async function countActiveAdmins(exec: Exec = db): Promise<number> {
  const [r] = await exec
    .select({ n: count() })
    .from(users)
    .where(and(eq(users.role, "admin"), eq(users.isActive, true)));
  return r?.n ?? 0;
}

export type AuditAction = "user.create" | "user.np_change" | "user.role_change" | "user.activate" | "user.deactivate" | "user.invite_send" | "user.reset_send";

/** Audit tanpa data sensitif: hanya id pelaku, id target, aksi, dan meta non-rahasia (role, status, jenis email). */
export async function writeAdminAudit(
  exec: Exec,
  p: { actorId: string; targetId: string; action: AuditAction; meta?: Record<string, unknown> },
) {
  await exec.insert(auditLogs).values({
    userId: p.actorId,
    action: p.action,
    entityType: "user",
    entityId: p.targetId,
    meta: p.meta ?? null,
  });
}

export type CreateResult = { ok: true; id: string } | { ok: false; reason: "duplicate" | "duplicate_np" };

/** Buat akun + token undangan + audit dalam satu transaksi. Email yang sudah ada: reason "duplicate". */
export async function createUserWithInvite(
  exec: TxExec,
  p: { actorId: string; input: CreateUserInput; passwordHash: string; tokenHash: string; now: Date },
): Promise<CreateResult> {
  try {
    return await exec.transaction(async (tx) => {
      const [u] = await tx
        .insert(users)
        .values({
          email: p.input.email,
          np: p.input.np,
          name: p.input.name,
          role: p.input.role,
          passwordHash: p.passwordHash,
          createdBy: p.actorId,
        })
        .returning({ id: users.id });
      await issueResetToken(tx, u.id, p.tokenHash, p.now, INVITE_TOKEN_TTL_MS);
      await writeAdminAudit(tx, { actorId: p.actorId, targetId: u.id, action: "user.create", meta: { role: p.input.role } });
      return { ok: true as const, id: u.id };
    });
  } catch (e) {
    const code = (e as { code?: string; cause?: { code?: string } })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;
    if (code === "23505") return { ok: false, reason: uniqueConstraint(e) === "users_np_uq" ? "duplicate_np" : "duplicate" };
    throw e;
  }
}

function uniqueConstraint(e: unknown): string | undefined {
  const x = e as { constraint_name?: string; constraint?: string; cause?: { constraint_name?: string; constraint?: string } };
  return x?.constraint_name ?? x?.constraint ?? x?.cause?.constraint_name ?? x?.cause?.constraint;
}

export type NpResult = { ok: true } | { ok: false; reason: "duplicate_np" | "target_missing" };

/** Ubah NP user (null = hapus) + audit dalam satu transaksi. Meta audit hanya menyatakan ada/tidaknya NP. */
export async function setUserNp(
  exec: TxExec,
  p: { actorId: string; targetId: string; np: string | null; now: Date },
): Promise<NpResult> {
  try {
    return await exec.transaction(async (tx) => {
      const rows = await tx
        .update(users)
        .set({ np: p.np, updatedAt: p.now })
        .where(eq(users.id, p.targetId))
        .returning({ id: users.id });
      if (rows.length === 0) return { ok: false as const, reason: "target_missing" as const };
      await writeAdminAudit(tx, { actorId: p.actorId, targetId: p.targetId, action: "user.np_change", meta: { hasNp: p.np !== null } });
      return { ok: true as const };
    });
  } catch (e) {
    const code = (e as { code?: string; cause?: { code?: string } })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;
    if (code === "23505") return { ok: false, reason: "duplicate_np" };
    throw e;
  }
}

export type UserChange = { kind: "role"; role: UserRole } | { kind: "active"; isActive: boolean };
export type ChangeResult = { ok: true } | { ok: false; reason: RuleDenial };

/**
 * Ubah role atau status aktif dengan pengaman admin. Semua admin aktif dikunci (SELECT ... FOR UPDATE, urut id)
 * sebelum aturan diperiksa, jadi dua permintaan serentak diserialkan: yang kedua melihat hasil yang pertama.
 */
export async function applyUserChange(
  exec: TxExec,
  p: { actorId: string; targetId: string; change: UserChange; now: Date },
): Promise<ChangeResult> {
  return exec.transaction(async (tx) => {
    const admins = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, "admin"), eq(users.isActive, true)))
      .orderBy(asc(users.id))
      .for("update");
    const [target] = await tx
      .select({ id: users.id, role: users.role, isActive: users.isActive })
      .from(users)
      .where(eq(users.id, p.targetId))
      .for("update");
    const c = p.change;
    const denial = checkChange(p.actorId, target, c.kind === "role" ? { role: c.role } : { isActive: c.isActive }, admins);
    if (denial) return { ok: false as const, reason: denial };
    if (c.kind === "role") {
      await tx.update(users).set({ role: c.role, updatedAt: p.now }).where(eq(users.id, p.targetId));
      await writeAdminAudit(tx, {
        actorId: p.actorId,
        targetId: p.targetId,
        action: "user.role_change",
        meta: { from: target.role, to: c.role },
      });
    } else {
      await tx.update(users).set({ isActive: c.isActive, updatedAt: p.now }).where(eq(users.id, p.targetId));
      await writeAdminAudit(tx, {
        actorId: p.actorId,
        targetId: p.targetId,
        action: c.isActive ? "user.activate" : "user.deactivate",
        meta: { from: target.isActive, to: c.isActive },
      });
    }
    return { ok: true as const };
  });
}

export type AccessTarget = {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
  lastLoginAt: Date | null;
  passwordChangedAt: Date | null;
};

export async function findAccessTarget(exec: Exec, id: string): Promise<AccessTarget | null> {
  const [u] = await exec
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      isActive: users.isActive,
      lastLoginAt: users.lastLoginAt,
      passwordChangedAt: users.passwordChangedAt,
    })
    .from(users)
    .where(eq(users.id, id));
  return u ?? null;
}

/** Waktu token terakhir diterbitkan untuk user (issueResetToken menyisakan satu token per user). */
export async function lastTokenIssuedAt(exec: Exec, userId: string): Promise<Date | null> {
  const [r] = await exec
    .select({ at: max(passwordResetTokens.createdAt) })
    .from(passwordResetTokens)
    .where(eq(passwordResetTokens.userId, userId));
  return r?.at ?? null;
}

export async function touchLastLogin(exec: Exec, userId: string, now: Date) {
  await exec.update(users).set({ lastLoginAt: now }).where(eq(users.id, userId));
}
