// Test terhadap DB (dev). Semua penulisan dilakukan di dalam transaksi yang selalu di-rollback.
// Dilewati bila DATABASE_URL tidak ada.
import { config } from "dotenv";
import { existsSync, readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { buildDeviceMaster } from "@/lib/devices/master";
import { computeRecap } from "@/lib/recap";
import { BASELINE } from "./baseline-expected";

config({ path: ".env.local" });
const dir = "docs/samples/";
const hasDb = !!process.env.DATABASE_URL;
const hasSamples = ["absensi-fr.csv", "absensi-biostar.csv"].every((f) => existsSync(dir + f));

class Rollback extends Error {}
async function inTx<T>(fn: (tx: never) => Promise<T>): Promise<T> {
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

describe.skipIf(!hasDb)("karyawan di DB", () => {
  const emp = (nik: string, extra = {}) => ({
    nik, npAsli: nik, nama: null, jabatan: null, kodeUnit: null, unitKerja: null, departemen: null, ...extra,
  });

  it("countEmployees: total dan aktif benar (agregat, bukan 0)", async () => {
    const q = await import("@/lib/employees/queries");
    const { securityEmployees } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    const r = await inTx(async (tx) => {
      const before = await q.countEmployees(tx);
      await q.applyEmployeeImport(tx, [emp("990000001"), emp("990000002")], [], false);
      await (tx as never as { update: typeof import("@/lib/db").db.update })
        .update(securityEmployees).set({ isActive: false }).where(eq(securityEmployees.nik, "990000002"));
      return { before, after: await q.countEmployees(tx) };
    });
    expect(r.before.total).toBeGreaterThan(0);
    expect(r.after.total).toBe(r.before.total + 2);
    expect(r.after.active).toBe(r.before.active + 1);
  });

  it("impor: tambah baru, lewati yang ada, perbarui hanya bila diminta, status aktif tidak disentuh", async () => {
    const q = await import("@/lib/employees/queries");
    const { securityEmployees } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    const r = await inTx(async (tx) => {
      const t = tx as never as import("@/lib/employees/queries").Exec;
      await q.applyEmployeeImport(t, [emp("990000010", { nama: "Lama", jabatan: "J" })], [], false);
      await t.update(securityEmployees).set({ isActive: false }).where(eq(securityEmployees.nik, "990000010"));
      const skip = await q.applyEmployeeImport(t, [emp("990000010")], [emp("990000010", { nama: "Baru", jabatan: null })], false);
      const rowAfterSkip = await t.select().from(securityEmployees).where(eq(securityEmployees.nik, "990000010"));
      const upd = await q.applyEmployeeImport(t, [], [emp("990000010", { nama: "Baru", jabatan: null })], true);
      const rowAfterUpd = await t.select().from(securityEmployees).where(eq(securityEmployees.nik, "990000010"));
      return { skip, upd, rowAfterSkip: rowAfterSkip[0], rowAfterUpd: rowAfterUpd[0] };
    });
    expect(r.skip).toEqual({ added: 0, updated: 0 });
    expect(r.rowAfterSkip.nama).toBe("Lama");
    expect(r.upd).toEqual({ added: 0, updated: 1 });
    expect(r.rowAfterUpd).toMatchObject({ nama: "Baru", jabatan: "J", isActive: false });
  });

  it("rollback: tidak ada data uji yang tersisa", async () => {
    const q = await import("@/lib/employees/queries");
    expect((await q.existingNiks()).has("990000001")).toBe(false);
  });

  it("loadSecurityNiks hanya karyawan aktif", async () => {
    const q = await import("@/lib/employees/queries");
    const { securityEmployees } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    const r = await inTx(async (tx) => {
      const t = tx as never as import("@/lib/employees/queries").Exec;
      await q.applyEmployeeImport(t, [emp("990000020"), emp("990000021")], [], false);
      await t.update(securityEmployees).set({ isActive: false }).where(eq(securityEmployees.nik, "990000021"));
      return q.loadSecurityNiks(t);
    });
    expect(r.has("990000020")).toBe(true);
    expect(r.has("990000021")).toBe(false);
  });

  describe.skipIf(!hasSamples)("dampak ke rekap (CSV sample)", () => {
    async function recap(niks: Set<string>, range = BASELINE["00:00-23:59"]) {
      const { db, devices, lines } = await import("@/lib/db");
      const { eq } = await import("drizzle-orm");
      const devs = await db
        .select({ source: devices.source, doorName: devices.doorName, doorKey: devices.doorKey, lineName: lines.name, lineSite: lines.site })
        .from(devices).innerJoin(lines, eq(devices.lineId, lines.id)).where(eq(devices.isActive, true));
      const { doorToLine, lineSites } = buildDeviceMaster(devs);
      return computeRecap({
        frCsv: readFileSync(dir + "absensi-fr.csv", "utf8"),
        biostarCsv: readFileSync(dir + "absensi-biostar.csv", "utf8"),
        startTime: range.start, endTime: range.end, securityNiks: niks, doorToLine, lineSites,
      });
    }

    it("loadSecurityNiks menghasilkan angka baseline (Pengamanan 128)", async () => {
      const { loadSecurityNiks } = await import("@/lib/employees/queries");
      const r = await recap(await loadSecurityNiks());
      expect(r).toMatchObject(BASELINE["00:00-23:59"].totals);
    });

    it("menonaktifkan satu pengamanan mengurangi Pengamanan 1 tetapi Total dan Line tidak berubah", async () => {
      const { loadSecurityNiks } = await import("@/lib/employees/queries");
      const { securityEmployees } = await import("@/lib/db");
      const { eq } = await import("drizzle-orm");
      const base = await recap(await loadSecurityNiks());
      // Cari NIK yang benar-benar dihitung sebagai Pengamanan: nonaktifkan satu per satu di transaksi sampai angkanya turun.
      const niks = [...(await loadSecurityNiks())];
      let found: { nik: string; after: Awaited<ReturnType<typeof recap>> } | null = null;
      for (const nik of niks) {
        const after = await inTx(async (tx) => {
          const t = tx as never as import("@/lib/employees/queries").Exec;
          await t.update(securityEmployees).set({ isActive: false }).where(eq(securityEmployees.nik, nik));
          return recap(await loadSecurityNiks(t));
        });
        if (after.totalSecurity < base.totalSecurity) {
          found = { nik, after };
          break;
        }
      }
      expect(found).not.toBeNull();
      expect(found!.after.totalSecurity).toBe(base.totalSecurity - 1);
      expect(found!.after.totalHadir).toBe(base.totalHadir);
      expect(found!.after.hadirJakarta).toBe(base.hadirJakarta);
      expect(found!.after.lineStats).toEqual(base.lineStats);
    });
  });
});
