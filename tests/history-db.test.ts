// Test history terhadap DB (dev). Semua penulisan di dalam transaksi yang selalu di-rollback.
// Dilewati bila DATABASE_URL tidak ada.
import { config } from "dotenv";
import { describe, expect, it } from "vitest";
import type { RecapStats } from "@/lib/recap";

config({ path: ".env.local" });
const hasDb = !!process.env.DATABASE_URL;

class Rollback extends Error {}
async function inTx<T>(fn: (tx: import("@/lib/history/queries").Exec) => Promise<T>): Promise<T> {
  const { db } = await import("@/lib/db");
  let out!: T;
  await db
    .transaction(async (tx) => {
      out = await fn(tx as never);
      throw new Rollback();
    })
    .catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });
  return out;
}

const stats = (over: Partial<RecapStats> = {}): RecapStats => ({
  totalHadir: 15, hadirJakarta: 5, hadirKarawang: 9, hadirBelumDitentukan: 1,
  totalSecurity: 4, securityJakarta: 1, securityKarawang: 3, securityBelumDitentukan: 0,
  mobileUsage: [],
  unknownDoors: [
    { source: "FR", doorName: "F999", taps: 4, people: 3 },
    { source: "BIOSTAR", doorName: "LOBI BARU", taps: 2, people: 1 },
  ],
  lineStats: [{ lineName: "ZZ LINE UJI", total: 9 }, { lineName: "ZZ JAKARTA UJI", total: 5 }, { lineName: "Belum Terklasifikasi", total: 1 }],
  multiLine: [
    { nik: "1", name: "A", finalLine: "X", isSecurity: false, taps: [] },
    { nik: "2", name: "B", finalLine: "X", isSecurity: false, taps: [] },
  ],
  ...over,
});
const input = (over = {}) => ({
  startTime: "06:00", endTime: "10:59", dataDateFrom: "2026-12-16", dataDateTo: "2026-12-16", note: "uji" as string | null, force: false, ...over,
});

async function newUser(tx: import("@/lib/history/queries").Exec, name = "Uji History") {
  const { users } = await import("@/lib/db");
  const [u] = await tx
    .insert(users)
    .values({ email: `uji-history-${Math.random().toString(36).slice(2)}@example.test`, passwordHash: "x", name })
    .returning({ id: users.id });
  return u.id;
}

describe.skipIf(!hasDb)("history di DB", () => {
  it("snapshot tersimpan persis sama dengan hasil rekap, termasuk urutan Line dan door tak dikenal", async () => {
    const q = await import("@/lib/history/queries");
    const s = stats();
    const d = await inTx(async (tx) => {
      const userId = await newUser(tx);
      const id = await q.insertRecap(tx, { userId, input: input(), fileHash: "h".repeat(64), stats: s });
      return q.getRecapDetail(tx, id);
    });
    expect(d).toMatchObject({
      totalHadir: 15, hadirJakarta: 5, hadirKarawang: 9, hadirBelumDitentukan: 1,
      totalSecurity: 4, securityJakarta: 1, securityKarawang: 3, securityBelumDitentukan: 0,
      multiLineCount: 2, startTime: "06:00", endTime: "10:59", dataDateFrom: "2026-12-16", note: "uji", creatorName: "Uji History",
    });
    expect(d!.lineStats).toEqual(s.lineStats);
    expect(d!.unclassified.map((u) => [u.source, u.doorName, u.taps, u.people])).toEqual([["FR", "F999", 4, 3], ["BIOSTAR", "LOBI BARU", 2, 1]]);
  });

  it("snapshot tidak ikut berubah saat master Line dan karyawan diubah", async () => {
    const q = await import("@/lib/history/queries");
    const { lines, securityEmployees } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    const r = await inTx(async (tx) => {
      const t = tx as never as import("@/lib/employees/queries").Exec & import("@/lib/history/queries").Exec;
      const userId = await newUser(tx);
      await t.insert(lines).values({ name: "ZZ LINE UJI", site: "KARAWANG" });
      await t.insert(securityEmployees).values({ nik: "990000777", npAsli: "990000777" });
      const id = await q.insertRecap(tx, { userId, input: input(), fileHash: "s".repeat(64), stats: stats() });
      const before = await q.getRecapDetail(tx, id);
      // Ubah master: ganti nama Line, nonaktifkan karyawan, lalu hapus Line.
      await (tx as never as { update: typeof import("@/lib/db").db.update }).update(lines).set({ name: "ZZ DIGANTI", isActive: false }).where(eq(lines.name, "ZZ LINE UJI"));
      await (tx as never as { update: typeof import("@/lib/db").db.update }).update(securityEmployees).set({ isActive: false }).where(eq(securityEmployees.nik, "990000777"));
      await tx.delete(lines).where(eq(lines.name, "ZZ DIGANTI"));
      return { before, after: await q.getRecapDetail(tx, id) };
    });
    expect(r.after).toEqual(r.before);
    expect(r.after!.lineStats[0]).toEqual({ lineName: "ZZ LINE UJI", total: 9 });
  });

  it("daftar: hitungan door tak dikenal benar (agregat) dan baris tidak berlipat ganda", async () => {
    const q = await import("@/lib/history/queries");
    const r = await inTx(async (tx) => {
      const userId = await newUser(tx);
      const a = await q.insertRecap(tx, { userId, input: input(), fileHash: "a".repeat(64), stats: stats() });
      const b = await q.insertRecap(tx, { userId, input: input(), fileHash: "b".repeat(64), stats: stats({ unknownDoors: [] }) });
      const c = await q.insertRecap(tx, { userId, input: input(), fileHash: "c".repeat(64), stats: stats({ unknownDoors: [{ source: "FR", doorName: "F1", taps: 1, people: 1 }] }) });
      const rows = await q.listRecaps(tx);
      return { a, b, c, rows, creators: await q.listCreators(tx), userId };
    });
    const by = (id: string) => r.rows.filter((x) => x.id === id);
    expect(by(r.a)).toHaveLength(1);
    expect(by(r.a)[0].unclassifiedDoors).toBe(2);
    expect(by(r.b)[0].unclassifiedDoors).toBe(0);
    expect(by(r.c)[0].unclassifiedDoors).toBe(1);
    expect(by(r.a)[0]).toMatchObject({ totalHadir: 15, creatorName: "Uji History", createdBy: r.userId });
    expect(r.creators.filter((c) => c.id === r.userId)).toEqual([{ id: r.userId, name: "Uji History" }]);
  });

  it("deteksi duplikat lewat hash: sama persis, rentang berbeda, dan tidak ada", async () => {
    const q = await import("@/lib/history/queries");
    const r = await inTx(async (tx) => {
      const userId = await newUser(tx, "Pembuat Uji");
      const wide = await q.insertRecap(tx, { userId, input: input({ startTime: "00:00", endTime: "23:59" }), fileHash: "d".repeat(64), stats: stats() });
      const narrow = await q.insertRecap(tx, { userId, input: input(), fileHash: "d".repeat(64), stats: stats() });
      return {
        wide, narrow,
        exact: await q.findDuplicate(tx, "d".repeat(64), "06:00", "10:59"),
        exactWide: await q.findDuplicate(tx, "d".repeat(64), "00:00", "23:59"),
        other: await q.findDuplicate(tx, "d".repeat(64), "07:00", "08:00"),
        none: await q.findDuplicate(tx, "e".repeat(64), "06:00", "10:59"),
      };
    });
    expect(r.exact).toMatchObject({ id: r.narrow, sameRange: true, creatorName: "Pembuat Uji" });
    expect(r.exactWide).toMatchObject({ id: r.wide, sameRange: true });
    expect(r.other).toMatchObject({ sameRange: false });
    expect(r.none).toBeNull();
  });

  it("duplikat dengan filter tanggal: jam sama tetapi tanggal berbeda bukan rentang yang sama", async () => {
    const q = await import("@/lib/history/queries");
    const r = await inTx(async (tx) => {
      const userId = await newUser(tx, "Pembuat Uji");
      const night = await q.insertRecap(tx, {
        userId,
        input: input({ startTime: "22:00", endTime: "02:00", dataDateFrom: "2026-12-19", dataDateTo: "2026-12-20" }),
        fileHash: "f".repeat(64),
        stats: stats(),
      });
      return {
        night,
        same: await q.findDuplicate(tx, "f".repeat(64), "22:00", "02:00", { from: "2026-12-19", to: "2026-12-20" }),
        otherDay: await q.findDuplicate(tx, "f".repeat(64), "22:00", "02:00", { from: "2026-12-20", to: "2026-12-21" }),
        noDates: await q.findDuplicate(tx, "f".repeat(64), "22:00", "02:00"),
      };
    });
    expect(r.same).toMatchObject({ id: r.night, sameRange: true });
    expect(r.otherDay).toMatchObject({ id: r.night, sameRange: false });
    expect(r.noDates).toMatchObject({ sameRange: true });
  });

  it("hapus: tabel anak ikut terhapus, rekap lain utuh, audit log bertahan", async () => {
    const q = await import("@/lib/history/queries");
    const { recapLineStats, recapUnclassified, auditLogs } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    const r = await inTx(async (tx) => {
      const userId = await newUser(tx);
      const a = await q.insertRecap(tx, { userId, input: input(), fileHash: "f".repeat(64), stats: stats() });
      const b = await q.insertRecap(tx, { userId, input: input(), fileHash: "g".repeat(64), stats: stats() });
      const removed = await q.deleteRecapRow(tx, a);
      await q.writeAudit(tx, { userId, action: "recap.delete", entityId: a, meta: { startTime: "06:00" } });
      const again = await q.deleteRecapRow(tx, a);
      return {
        removed, again,
        gone: await q.getRecapDetail(tx, a),
        kept: await q.getRecapDetail(tx, b),
        childLines: await tx.select().from(recapLineStats).where(eq(recapLineStats.recapId, a)),
        childDoors: await tx.select().from(recapUnclassified).where(eq(recapUnclassified.recapId, a)),
        audit: await tx.select().from(auditLogs).where(eq(auditLogs.entityId, a)),
        userId,
      };
    });
    expect(r.removed).toMatchObject({ startTime: "06:00", endTime: "10:59" });
    expect(r.again).toBeNull();
    expect(r.gone).toBeNull();
    expect(r.kept!.lineStats).toHaveLength(3);
    expect(r.childLines).toHaveLength(0);
    expect(r.childDoors).toHaveLength(0);
    expect(r.audit).toHaveLength(1);
    expect(r.audit[0]).toMatchObject({ action: "recap.delete", entityType: "recap", userId: r.userId, meta: { startTime: "06:00" } });
  });

  it("audit log mencatat simpan, simpan duplikat, dan ekspor tanpa data pribadi", async () => {
    const q = await import("@/lib/history/queries");
    const { auditLogs } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    const rows = await inTx(async (tx) => {
      const userId = await newUser(tx);
      const id = await q.insertRecap(tx, { userId, input: input(), fileHash: "k".repeat(64), stats: stats() });
      for (const action of ["recap.save", "recap.save_duplicate", "recap.export"] as const) {
        await q.writeAudit(tx, { userId, action, entityId: id, meta: { dataDateFrom: "2026-12-16" } });
      }
      return tx.select().from(auditLogs).where(eq(auditLogs.entityId, id));
    });
    expect(rows.map((r) => r.action).sort()).toEqual(["recap.export", "recap.save", "recap.save_duplicate"]);
    expect(Object.keys(rows[0].meta ?? {})).toEqual(["dataDateFrom"]);
  });

  it("rekap dengan hasil kosong (tanpa Line dan door) tetap tersimpan", async () => {
    const q = await import("@/lib/history/queries");
    const d = await inTx(async (tx) => {
      const userId = await newUser(tx);
      const id = await q.insertRecap(tx, { userId, input: input({ note: null }), fileHash: "z".repeat(64), stats: stats({ lineStats: [], unknownDoors: [], multiLine: [], totalHadir: 0 }) });
      return q.getRecapDetail(tx, id);
    });
    expect(d).toMatchObject({ totalHadir: 0, note: null, multiLineCount: 0, lineStats: [], unclassified: [] });
  });
});
