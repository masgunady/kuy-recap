import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseDeviceInput, parseLineInput, deviceCodeFromName } from "@/lib/devices/validation";
import { buildDeviceMaster } from "@/lib/devices/master";
import { computeRecap } from "@/lib/recap";

const LINE_ID = "0198f6f0-0000-7000-8000-000000000001";

describe("validasi line", () => {
  it("merapikan spasi dan menerima site valid", () => {
    expect(parseLineInput({ name: "  LINI   A ", site: "KARAWANG" })).toEqual({
      ok: true,
      data: { name: "LINI A", site: "KARAWANG" },
    });
  });
  it("menolak nama kosong, terlalu panjang, dan site tak dikenal", () => {
    expect(parseLineInput({ name: "   ", site: "JAKARTA" }).ok).toBe(false);
    expect(parseLineInput({ name: "x".repeat(61), site: "JAKARTA" }).ok).toBe(false);
    expect(parseLineInput({ name: "A", site: "BANDUNG" }).ok).toBe(false);
    expect(parseLineInput({ name: "A" }).ok).toBe(false);
    expect(parseLineInput(null).ok).toBe(false);
  });
});

describe("validasi device", () => {
  const ok = (o = {}) => parseDeviceInput({ source: "FR", doorName: "FR-BARU (F099)", lineId: LINE_ID, ...o });

  it("FR: kunci dari kode Fnnn, kode diisi otomatis", () => {
    const r = ok();
    expect(r).toMatchObject({ ok: true, data: { doorKey: "F099", deviceCode: "F099", ip: null, deviceId: null } });
  });
  it("Biostar: kunci dari lokasi tanpa [nn], nomor jadi kode, spasi ganda dirapikan", () => {
    const r = parseDeviceInput({ source: "BIOSTAR", doorName: "[10] UTAS  UTARA LT.1 B", lineId: LINE_ID });
    expect(r).toMatchObject({
      ok: true,
      data: { doorName: "[10] UTAS UTARA LT.1 B", doorKey: "UTASUTARALT.1B", deviceCode: "10" },
    });
  });
  it("kode manual menang atas kode dari nama", () => {
    expect(ok({ deviceCode: "X1" })).toMatchObject({ ok: true, data: { deviceCode: "X1" } });
  });
  it("menolak sumber, door, line, dan IP yang tidak valid", () => {
    expect(ok({ source: "ZK" }).ok).toBe(false);
    expect(ok({ doorName: "  " }).ok).toBe(false);
    expect(ok({ lineId: "bukan-uuid" }).ok).toBe(false);
    expect(ok({ lineId: "" }).ok).toBe(false);
    expect(ok({ ip: "999.1.1.1" }).ok).toBe(false);
    expect(ok({ ip: "abc" }).ok).toBe(false);
    expect(ok({ doorName: "x".repeat(201) }).ok).toBe(false);
  });
  it("IP kosong menjadi null, IP valid diterima", () => {
    expect(ok({ ip: "" })).toMatchObject({ ok: true, data: { ip: null } });
    expect(ok({ ip: "10.0.0.5" })).toMatchObject({ ok: true, data: { ip: "10.0.0.5" } });
  });
  it("deviceCodeFromName", () => {
    expect(deviceCodeFromName("FR", "FR-X (f031)")).toBe("F031");
    expect(deviceCodeFromName("FR", "FR-X")).toBeNull();
    expect(deviceCodeFromName("BIOSTAR", "LOBI")).toBeNull();
  });
});

describe("buildDeviceMaster + computeRecap: tambah device menyelesaikan peringatan", () => {
  const FR_CSV = [
    "NIK (Cardholder),First name,Last name,Event timestamp,Door,Side",
    "1,A,B,16/12/2026 07:00:00,FR-BARU (F099),Reader - In",
  ].join("\n");
  const run = (rows: Parameters<typeof buildDeviceMaster>[0]) => {
    const m = buildDeviceMaster(rows);
    return computeRecap({
      frCsv: FR_CSV, biostarCsv: "", startTime: "00:00", endTime: "23:59",
      securityNiks: new Set(), doorToLine: m.doorToLine, lineSites: m.lineSites,
    });
  };

  it("sebelum ditambah: peringatan dan kategori sendiri; sesudah: terhitung di Line-nya", () => {
    expect(run([]).unknownDoors).toHaveLength(1);
    const after = run([{ source: "FR", doorName: "FR-BARU (F099)", doorKey: "F099", lineName: "KOTA JAKARTA", lineSite: "JAKARTA" }]);
    expect(after.unknownDoors).toEqual([]);
    expect(after.hadirJakarta).toBe(1);
    expect(after.hadirBelumDitentukan).toBe(0);
  });
  it("device ber-Line BELUM DITENTUKAN tidak memicu peringatan tetapi masuk kategori sendiri", () => {
    const r = run([{ source: "FR", doorName: "FR-BARU (F099)", doorKey: "F099", lineName: "BELUM DITENTUKAN", lineSite: "BELUM_DITENTUKAN" }]);
    expect(r.unknownDoors).toEqual([]);
    expect(r.hadirBelumDitentukan).toBe(1);
    expect(r.hadirKarawang).toBe(0);
  });
  it("device cocok lewat kode Fnnn walau ejaan nama door di CSV berbeda", () => {
    const r = run([{ source: "FR", doorName: "FR-NAMA LAMA (F099)", doorKey: "F099", lineName: "LINI A", lineSite: "KARAWANG" }]);
    expect(r.unknownDoors).toEqual([]);
    expect(r.lineStats).toEqual([{ lineName: "LINI A", total: 1 }]);
  });
  it("Site dari Line (bukan substring nama): Line ber-site Jakarta tanpa kata JAKARTA", () => {
    const r = run([{ source: "FR", doorName: "FR-BARU (F099)", doorKey: "F099", lineName: "KANTOR PUSAT", lineSite: "JAKARTA" }]);
    expect(r.hadirJakarta).toBe(1);
  });
});

// Otorisasi server action: operator ditolak sebelum menyentuh database.
const dbTouched = vi.fn();
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: () => { dbTouched(); throw new Error("db tidak boleh disentuh"); } }),
  devices: {},
  lines: {},
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const requireAccess = vi.fn();
vi.mock("@/lib/auth/guard", () => ({
  requireAccess: (p: string) => requireAccess(p),
  denialMessage: (r: { reason: string }) => `ditolak:${r.reason}`,
}));

describe("server action device: otorisasi", () => {
  beforeEach(() => {
    dbTouched.mockClear();
    requireAccess.mockReset();
  });

  const validDevice = { source: "FR", doorName: "FR-X (F001)", lineId: LINE_ID };
  const calls = async () => {
    const a = await import("@/app/actions/device-actions");
    return {
      createLine: () => a.createLineAction({ name: "A", site: "JAKARTA" }),
      updateLine: () => a.updateLineAction(LINE_ID, { name: "A", site: "JAKARTA" }),
      setLineActive: () => a.setLineActiveAction(LINE_ID, false),
      createDevice: () => a.createDeviceAction(validDevice),
      updateDevice: () => a.updateDeviceAction(LINE_ID, validDevice),
      setDeviceActive: () => a.setDeviceActiveAction(LINE_ID, false),
      listLines: () => a.listActiveLinesAction(),
      addFromWarning: () => a.addDeviceFromWarningAction(validDevice),
    };
  };

  it("operator ditolak di semua action dan database tidak disentuh", async () => {
    requireAccess.mockResolvedValue({ ok: false, reason: "forbidden" });
    for (const [name, fn] of Object.entries(await calls())) {
      expect(await fn(), name).toEqual({ ok: false, error: "ditolak:forbidden" });
    }
    expect(requireAccess).toHaveBeenCalledTimes(8);
    expect(new Set(requireAccess.mock.calls.map((c) => c[0]))).toEqual(new Set(["manage_devices"]));
    expect(dbTouched).not.toHaveBeenCalled();
  });

  it("tanpa sesi juga ditolak", async () => {
    requireAccess.mockResolvedValue({ ok: false, reason: "unauthenticated" });
    expect(await (await calls()).createDevice()).toEqual({ ok: false, error: "ditolak:unauthenticated" });
    expect(dbTouched).not.toHaveBeenCalled();
  });

  it("admin dengan input tidak valid ditolak oleh validasi sebelum database", async () => {
    requireAccess.mockResolvedValue({ ok: true, userId: "u", role: "admin" });
    const a = await import("@/app/actions/device-actions");
    const r = await a.createDeviceAction({ source: "FR", doorName: "", lineId: LINE_ID });
    expect(r.ok).toBe(false);
    expect((await a.createLineAction({ name: "", site: "JAKARTA" })).ok).toBe(false);
    expect(dbTouched).not.toHaveBeenCalled();
  });
});
