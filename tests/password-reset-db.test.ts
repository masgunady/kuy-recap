// Test query reset password terhadap DB dev. Semua penulisan dalam transaksi yang selalu di-rollback,
// kecuali satu test konkurensi yang butuh dua koneksi (data dibuat dengan email uji dan dihapus di finally).
import { config } from "dotenv";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

config({ path: ".env.local" });
const hasDb = !!process.env.DATABASE_URL;

class Rollback extends Error {}
type Tx = import("@/lib/auth/reset-queries").TxExec;
async function inTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const { db } = await import("@/lib/db");
  let out!: T;
  await db.transaction(async (tx) => { out = await fn(tx as never); throw new Rollback(); }).catch((e) => { if (!(e instanceof Rollback)) throw e; });
  return out;
}
async function newUser(tx: Tx, over: Record<string, unknown> = {}) {
  const { users } = await import("@/lib/db");
  const [u] = await tx.insert(users).values({ email: `uji-reset-${Math.random().toString(36).slice(2)}@example.test`, passwordHash: "hash-lama", name: "Uji Reset", ...over }).returning();
  return u;
}
const hasher = { hash: async (p: string) => `h:${p}`, verify: async (p: string, h: string) => h === `h:${p}` };
const now = new Date("2026-12-19T10:00:00Z");
const later = (min: number) => new Date(now.getTime() + min * 60_000);

describe.skipIf(!hasDb)("reset password terhadap DB", () => {
  it("issue: hanya hash tersimpan, kedaluwarsa 30 menit, token lama user dibatalkan, token kedaluwarsa dibuang", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/auth/reset-queries");
      const { passwordResetTokens } = await import("@/lib/db");
      const u = await newUser(tx);
      const other = await newUser(tx);
      await q.issueResetToken(tx, u.id, "hash-a", new Date(now.getTime() - 3 * 3600_000)); // sudah kedaluwarsa pada `now`
      await q.issueResetToken(tx, other.id, "hash-o", now);
      await q.issueResetToken(tx, u.id, "hash-b", now);
      const rows = await tx.select().from(passwordResetTokens).where(eq(passwordResetTokens.userId, u.id));
      expect(rows.map((r) => r.tokenHash)).toEqual(["hash-b"]);
      expect(rows[0].expiresAt.toISOString()).toBe(later(30).toISOString());
      expect(await q.consumeResetToken(tx, "hash-a", now)).toBeNull();
      expect(await tx.select().from(passwordResetTokens).where(eq(passwordResetTokens.userId, other.id))).toHaveLength(1);
    });
  });

  it("consume: sekali pakai, kedaluwarsa ditolak, hash tak dikenal ditolak", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/auth/reset-queries");
      const u = await newUser(tx);
      await q.issueResetToken(tx, u.id, "hash-x", now);
      expect(await q.consumeResetToken(tx, "hash-salah", later(1))).toBeNull();
      expect(await q.consumeResetToken(tx, "hash-x", later(31))).toBeNull(); // lewat 30 menit
      expect(await q.isResetTokenUsable(tx, "hash-x", later(1))).toBe(true);
      expect(await q.consumeResetToken(tx, "hash-x", later(1))).toBe(u.id);
      expect(await q.consumeResetToken(tx, "hash-x", later(2))).toBeNull(); // kedua kali gagal
      expect(await q.isResetTokenUsable(tx, "hash-x", later(2))).toBe(false);
    });
  });

  it("apply: mengganti password, mengisi password_changed_at, menghapus token, mencatat audit tanpa token", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/auth/reset-queries");
      const { users, passwordResetTokens, auditLogs } = await import("@/lib/db");
      const u = await newUser(tx);
      await q.issueResetToken(tx, u.id, "hash-ok", now);
      const r = await q.applyPasswordReset(tx, { tokenHash: "hash-ok", newPassword: "passwordbaru-123", now: later(5), ...hasher });
      expect(r).toEqual({ ok: true, user: { id: u.id, email: u.email, name: "Uji Reset" } });
      const [after] = await tx.select().from(users).where(eq(users.id, u.id));
      expect(after.passwordHash).toBe("h:passwordbaru-123");
      expect(after.passwordChangedAt?.toISOString()).toBe(later(5).toISOString());
      expect(await tx.select().from(passwordResetTokens).where(eq(passwordResetTokens.userId, u.id))).toHaveLength(0);
      const logs = await tx.select().from(auditLogs).where(eq(auditLogs.entityId, u.id));
      expect(logs.map((l) => l.action)).toEqual(["password_reset.complete"]);
      expect(JSON.stringify(logs)).not.toMatch(/hash-ok|passwordbaru/);
      // token yang sama tidak bisa dipakai ulang
      expect(await q.applyPasswordReset(tx, { tokenHash: "hash-ok", newPassword: "passwordlain-456", now: later(6), ...hasher })).toEqual({ ok: false, reason: "invalid" });
    });
  });

  it("apply: user nonaktif ditolak dan password tidak berubah", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/auth/reset-queries");
      const { users } = await import("@/lib/db");
      const u = await newUser(tx, { isActive: false });
      await q.issueResetToken(tx, u.id, "hash-off", now);
      expect(await q.isResetTokenUsable(tx, "hash-off", later(1))).toBe(false);
      expect(await q.applyPasswordReset(tx, { tokenHash: "hash-off", newPassword: "passwordbaru-123", now: later(1), ...hasher })).toEqual({ ok: false, reason: "invalid" });
      const [after] = await tx.select().from(users).where(eq(users.id, u.id));
      expect(after.passwordHash).toBe("hash-lama");
      expect(after.passwordChangedAt).toBeNull();
    });
  });

  it("apply: password sama dengan yang lama ditolak dan token tetap bisa dipakai", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/auth/reset-queries");
      const u = await newUser(tx, { passwordHash: "h:passwordlama-123" });
      await q.issueResetToken(tx, u.id, "hash-same", now);
      expect(await q.applyPasswordReset(tx, { tokenHash: "hash-same", newPassword: "passwordlama-123", now: later(1), ...hasher })).toEqual({ ok: false, reason: "same_password" });
      expect((await q.applyPasswordReset(tx, { tokenHash: "hash-same", newPassword: "passwordbaru-123", now: later(2), ...hasher })).ok).toBe(true);
    });
  });

  it("apply: token kedaluwarsa ditolak", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/auth/reset-queries");
      const u = await newUser(tx);
      await q.issueResetToken(tx, u.id, "hash-exp", now);
      expect(await q.applyPasswordReset(tx, { tokenHash: "hash-exp", newPassword: "passwordbaru-123", now: later(31), ...hasher })).toEqual({ ok: false, reason: "invalid" });
    });
  });

  it("idleResetWork tidak mengubah data", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/auth/reset-queries");
      const { passwordResetTokens } = await import("@/lib/db");
      const u = await newUser(tx);
      await q.issueResetToken(tx, u.id, "hash-idle", now);
      await q.idleResetWork(tx, now);
      expect(await tx.select().from(passwordResetTokens).where(eq(passwordResetTokens.userId, u.id))).toHaveLength(1);
    });
  });

  it("dua permintaan serentak dengan token sama: tepat satu yang berhasil", async () => {
    const { db, users, auditLogs } = await import("@/lib/db");
    const q = await import("@/lib/auth/reset-queries");
    const email = `uji-reset-konkuren-${Math.random().toString(36).slice(2)}@example.test`;
    const [u] = await db.insert(users).values({ email, passwordHash: "hash-lama", name: "Uji Konkuren" }).returning();
    try {
      await q.issueResetToken(db, u.id, "hash-konkuren", new Date());
      const run = (pw: string) => q.applyPasswordReset(db, { tokenHash: "hash-konkuren", newPassword: pw, now: new Date(), ...hasher });
      const results = await Promise.all([run("passwordsatu-123"), run("passworddua-456")]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, reason: "invalid" }]);
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.entityId, u.id)); // audit_logs tanpa FK
      await db.delete(users).where(eq(users.id, u.id)); // token ikut terhapus (cascade)
    }
  });
});
