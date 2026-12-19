// Test query manajemen user terhadap DB dev. Penulisan dalam transaksi yang selalu di-rollback, kecuali satu test
// konkurensi yang butuh dua koneksi (data uji dibuat dengan email *.test dan dihapus di finally).
import { config } from "dotenv";
import { describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";

config({ path: ".env.local" });
const hasDb = !!process.env.DATABASE_URL;

class Rollback extends Error {}
type Tx = import("@/lib/users/queries").TxExec;
async function inTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const { db } = await import("@/lib/db");
  let out!: T;
  await db.transaction(async (tx) => { out = await fn(tx as never); throw new Rollback(); }).catch((e) => { if (!(e instanceof Rollback)) throw e; });
  return out;
}
async function newUser(tx: Tx, over: Record<string, unknown> = {}) {
  const { users } = await import("@/lib/db");
  const [u] = await tx.insert(users).values({ email: `uji-user-${Math.random().toString(36).slice(2)}@example.test`, passwordHash: "hash-lama", name: "Uji User", ...over }).returning();
  return u;
}
/** Dalam transaksi uji: nonaktifkan semua admin lain supaya hitungan admin terkendali. */
async function isolateAdmins(tx: Tx, keep: string[]) {
  const { users } = await import("@/lib/db");
  const all = await tx.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
  const others = all.map((a) => a.id).filter((i) => !keep.includes(i));
  if (others.length) await tx.update(users).set({ isActive: false }).where(inArray(users.id, others));
}
const now = new Date("2026-12-19T10:00:00Z");

describe.skipIf(!hasDb)("manajemen user terhadap DB", () => {
  it("countActiveAdmins menghitung hanya admin aktif", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/users/queries");
      const a = await newUser(tx, { role: "admin" });
      await isolateAdmins(tx, [a.id]);
      expect(await q.countActiveAdmins(tx)).toBe(1);
      await newUser(tx, { role: "admin", isActive: false });
      await newUser(tx, { role: "operator" });
      expect(await q.countActiveAdmins(tx)).toBe(1);
      await newUser(tx, { role: "admin" });
      expect(await q.countActiveAdmins(tx)).toBe(2);
    });
  });

  it("buat akun: created_by terisi, email dinormalisasi oleh validasi, token undangan 72 jam, audit tanpa data sensitif", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/users/queries");
      const { users, passwordResetTokens, auditLogs } = await import("@/lib/db");
      const admin = await newUser(tx, { role: "admin", name: "Admin Pembuat" });
      const email = `baru-${Math.random().toString(36).slice(2)}@example.test`;
      const r = await q.createUserWithInvite(tx, { actorId: admin.id, input: { email, np: null, name: "Baru", role: "operator" }, passwordHash: "h", tokenHash: "tok-hash", now });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      const [u] = await tx.select().from(users).where(eq(users.id, r.id));
      expect(u).toMatchObject({ email, role: "operator", isActive: true, createdBy: admin.id, lastLoginAt: null, passwordChangedAt: null });
      const [t] = await tx.select().from(passwordResetTokens).where(eq(passwordResetTokens.userId, r.id));
      expect(t.expiresAt.toISOString()).toBe(new Date(now.getTime() + 72 * 3600_000).toISOString());
      const logs = await tx.select().from(auditLogs).where(eq(auditLogs.entityId, r.id));
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({ userId: admin.id, action: "user.create", entityType: "user", meta: { role: "operator" } });
      expect(JSON.stringify(logs[0])).not.toMatch(/@|tok-hash|hash/);
      const list = await q.listUsers(tx);
      expect(list.find((x) => x.id === r.id)).toMatchObject({ createdByName: "Admin Pembuat" });
      expect(list[0]).not.toHaveProperty("passwordHash");
    });
  });

  it("email yang sudah ada ditolak (duplicate) tanpa membatalkan transaksi luar", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/users/queries");
      const admin = await newUser(tx, { role: "admin" });
      const existing = await newUser(tx);
      // Savepoint: pelanggaran unik di dalam transaksi uji tidak boleh membatalkan transaksi luar.
      const r = await tx.transaction((sp) =>
        q.createUserWithInvite(sp as never, { actorId: admin.id, input: { email: existing.email, np: null, name: "X", role: "operator" }, passwordHash: "h", tokenHash: "t2", now }),
      );
      expect(r).toEqual({ ok: false, reason: "duplicate" });
    });
  });

  it("created_by berubah null bila admin pembuat dihapus (set null); seed bernilai null", async () => {
    await inTx(async (tx) => {
      const { users } = await import("@/lib/db");
      const admin = await newUser(tx, { role: "admin" });
      const child = await newUser(tx, { createdBy: admin.id });
      expect(admin.createdBy).toBeNull();
      await tx.delete(users).where(eq(users.id, admin.id));
      const [c] = await tx.select().from(users).where(eq(users.id, child.id));
      expect(c.createdBy).toBeNull();
    });
  });

  it("ubah role / status: tersimpan dan diaudit dengan nilai lama dan baru", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/users/queries");
      const { users, auditLogs } = await import("@/lib/db");
      const a = await newUser(tx, { role: "admin" });
      const o = await newUser(tx, { role: "operator" });
      expect(await q.applyUserChange(tx, { actorId: a.id, targetId: o.id, change: { kind: "role", role: "admin" }, now })).toEqual({ ok: true });
      expect(await q.applyUserChange(tx, { actorId: a.id, targetId: o.id, change: { kind: "active", isActive: false }, now })).toEqual({ ok: true });
      expect(await q.applyUserChange(tx, { actorId: a.id, targetId: o.id, change: { kind: "active", isActive: true }, now })).toEqual({ ok: true });
      const [u] = await tx.select().from(users).where(eq(users.id, o.id));
      expect(u).toMatchObject({ role: "admin", isActive: true });
      const logs = await tx.select().from(auditLogs).where(eq(auditLogs.entityId, o.id));
      expect(logs.map((l) => [l.action, l.meta, l.userId])).toEqual([
        ["user.role_change", { from: "operator", to: "admin" }, a.id],
        ["user.deactivate", { from: true, to: false }, a.id],
        ["user.activate", { from: false, to: true }, a.id],
      ]);
      expect(JSON.stringify(logs)).not.toMatch(/@|hash/);
    });
  });

  it("penolakan: diri sendiri, bukan admin, target tak ada, tanpa perubahan; DB tidak berubah dan tanpa audit", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/users/queries");
      const { users, auditLogs } = await import("@/lib/db");
      const a = await newUser(tx, { role: "admin" });
      const b = await newUser(tx, { role: "admin" });
      const o = await newUser(tx, { role: "operator" });
      const ch = (actorId: string, targetId: string, change: import("@/lib/users/queries").UserChange) => q.applyUserChange(tx, { actorId, targetId, change, now });
      expect(await ch(a.id, a.id, { kind: "role", role: "operator" })).toEqual({ ok: false, reason: "self_change" });
      expect(await ch(a.id, a.id, { kind: "active", isActive: false })).toEqual({ ok: false, reason: "self_change" });
      expect(await ch(o.id, b.id, { kind: "role", role: "operator" })).toEqual({ ok: false, reason: "actor_not_admin" });
      expect(await ch(a.id, "00000000-0000-0000-0000-000000000000", { kind: "active", isActive: false })).toEqual({ ok: false, reason: "target_missing" });
      expect(await ch(a.id, b.id, { kind: "role", role: "admin" })).toEqual({ ok: false, reason: "no_change" });
      const rows = await tx.select({ id: users.id, role: users.role, isActive: users.isActive }).from(users).where(inArray(users.id, [a.id, b.id, o.id]));
      expect(rows.every((r) => r.isActive) && rows.filter((r) => r.role === "admin")).toHaveLength(2);
      expect(await tx.select().from(auditLogs).where(inArray(auditLogs.entityId, [a.id, b.id, o.id]))).toHaveLength(0);
    });
  });

  it("admin tunggal tidak bisa dilumpuhkan: tidak bisa menyentuh dirinya, dan tetap ≥ 1 admin aktif setelah perubahan lain", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/users/queries");
      const a = await newUser(tx, { role: "admin" });
      const o = await newUser(tx, { role: "operator" });
      await isolateAdmins(tx, [a.id]);
      expect((await q.applyUserChange(tx, { actorId: a.id, targetId: a.id, change: { kind: "role", role: "operator" }, now })).ok).toBe(false);
      expect((await q.applyUserChange(tx, { actorId: a.id, targetId: o.id, change: { kind: "active", isActive: false }, now })).ok).toBe(true);
      expect(await q.countActiveAdmins(tx)).toBe(1);
      // Admin yang sudah nonaktif tidak bisa bertindak.
      await q.applyUserChange(tx, { actorId: a.id, targetId: o.id, change: { kind: "role", role: "admin" }, now });
      expect((await q.applyUserChange(tx, { actorId: o.id, targetId: a.id, change: { kind: "role", role: "operator" }, now })).ok).toBe(false);
      expect(await q.countActiveAdmins(tx)).toBe(1);
    });
  });

  it("lastTokenIssuedAt, findAccessTarget, dan touchLastLogin", async () => {
    await inTx(async (tx) => {
      const q = await import("@/lib/users/queries");
      const rq = await import("@/lib/auth/reset-queries");
      const u = await newUser(tx);
      expect(await q.lastTokenIssuedAt(tx, u.id)).toBeNull();
      await rq.issueResetToken(tx, u.id, "tok-x", now);
      expect(await q.lastTokenIssuedAt(tx, u.id)).toBeInstanceOf(Date);
      await q.touchLastLogin(tx, u.id, now);
      const t = await q.findAccessTarget(tx, u.id);
      expect(t?.lastLoginAt?.toISOString()).toBe(now.toISOString());
      expect(await q.findAccessTarget(tx, "00000000-0000-0000-0000-000000000000")).toBeNull();
    });
  });

  it("serentak: dua admin saling menurunkan, hanya satu yang berhasil (kunci baris admin)", async () => {
    const { db, users, auditLogs } = await import("@/lib/db");
    const q = await import("@/lib/users/queries");
    const tag = Math.random().toString(36).slice(2);
    const mkU = async (n: string) => (await db.insert(users).values({ email: `uji-konkuren-${n}-${tag}@example.test`, passwordHash: "x", name: n, role: "admin" }).returning())[0];
    const a = await mkU("a");
    const b = await mkU("b");
    try {
      const results = await Promise.all([
        q.applyUserChange(db, { actorId: a.id, targetId: b.id, change: { kind: "role", role: "operator" }, now }),
        q.applyUserChange(db, { actorId: b.id, targetId: a.id, change: { kind: "role", role: "operator" }, now }),
      ]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.find((r) => !r.ok)).toMatchObject({ ok: false, reason: "actor_not_admin" });
      const rows = await db.select({ role: users.role }).from(users).where(inArray(users.id, [a.id, b.id]));
      expect(rows.filter((r) => r.role === "admin")).toHaveLength(1);
    } finally {
      await db.delete(auditLogs).where(inArray(auditLogs.entityId, [a.id, b.id]));
      await db.delete(users).where(inArray(users.id, [a.id, b.id]));
    }
  }, 30_000);
});
