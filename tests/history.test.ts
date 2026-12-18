import { beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { authorize, can } from "@/lib/auth/authorize";
import { hashCsvPair } from "@/lib/history/hash";
import { isUuid, parseSaveInput } from "@/lib/history/validation";
import { formatDataDate, nextSort, sortHistory, type HistoryRow } from "@/lib/history/sort";
import { extractDataDates } from "@/lib/recap-meta";
import { buildRecapWorkbook } from "@/lib/history/export";
import type { RecapDetail } from "@/lib/history/queries";

describe("permission history", () => {
  it("operator boleh history tetapi tidak delete_history, admin boleh keduanya", () => {
    expect(can("operator", "history")).toBe(true);
    expect(can("operator", "delete_history")).toBe(false);
    expect(can("admin", "history")).toBe(true);
    expect(can("admin", "delete_history")).toBe(true);
    expect(authorize({ id: "u", role: "operator", isActive: true }, "delete_history")).toEqual({ ok: false, reason: "forbidden" });
  });
});

describe("validasi simpan history", () => {
  const ok = { startTime: "06:00", endTime: "10:59", dataDateFrom: "2026-12-16", dataDateTo: "2026-12-16" };
  it("menerima input valid dan merapikan catatan", () => {
    expect(parseSaveInput({ ...ok, note: "  shift   pagi " })).toEqual({
      ok: true,
      data: { ...ok, note: "shift pagi", force: false },
    });
    expect(parseSaveInput({ ...ok, note: "  ", force: true })).toMatchObject({ ok: true, data: { note: null, force: true } });
  });
  it("menolak jam, tanggal, rentang tanggal, dan catatan tak valid", () => {
    expect(parseSaveInput({ ...ok, startTime: "6:00" }).ok).toBe(false);
    expect(parseSaveInput({ ...ok, endTime: "24:00" }).ok).toBe(false);
    expect(parseSaveInput({ ...ok, dataDateFrom: "2026-02-30" }).ok).toBe(false);
    expect(parseSaveInput({ ...ok, dataDateFrom: "16/12/2026" }).ok).toBe(false);
    expect(parseSaveInput({ ...ok, dataDateFrom: "2026-12-17" }).ok).toBe(false); // dari > sampai
    expect(parseSaveInput({ ...ok, note: "x".repeat(201) }).ok).toBe(false);
    expect(parseSaveInput(null).ok).toBe(false);
    expect(parseSaveInput({}).ok).toBe(false);
  });
  it("isUuid", () => {
    expect(isUuid("0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b")).toBe(true);
    expect(isUuid("x")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});

describe("hash file", () => {
  it("deterministik, peka pada isi dan urutan, dan tidak memindahkan batas antar file", () => {
    expect(hashCsvPair("a", "b")).toBe(hashCsvPair("a", "b"));
    expect(hashCsvPair("a", "b")).not.toBe(hashCsvPair("a", "c"));
    expect(hashCsvPair("a", "b")).not.toBe(hashCsvPair("b", "a"));
    expect(hashCsvPair("ab", "c")).not.toBe(hashCsvPair("a", "bc"));
    expect(hashCsvPair("a", "b")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashCsvPair(new TextEncoder().encode("a"), "b")).toBe(hashCsvPair("a", "b"));
  });
});

describe("tanggal data dari CSV", () => {
  const FR = "Side,NIK (Cardholder),Event timestamp,Door\nReader - In,1,16/12/2026 07:49:18,F001\nReader - In,2,17/12/2026 00:10:00,F001\n";
  const BIO = "2026-12-15 23:59:10,DOOR,Verify Success,Masuk,3,Budi\n2026-12-16 08:00:00,DOOR,Verify Success,Masuk,4,Ani\n";
  it("mengambil tanggal terawal dan terakhir dari kedua CSV", () => {
    expect(extractDataDates(FR, BIO)).toEqual({ from: "2026-12-15", to: "2026-12-17" });
  });
  it("satu hari saja", () => {
    expect(extractDataDates(FR.split("\n").slice(0, 2).join("\n"), "")).toEqual({ from: "2026-12-16", to: "2026-12-16" });
  });
  it("null bila tidak ada timestamp terbaca", () => {
    expect(extractDataDates("Side,Event timestamp\n", "")).toBeNull();
    expect(extractDataDates("", "")).toBeNull();
  });
});

describe("pengurutan history", () => {
  const mk = (d: string, total: number, creator: string | null, createdAt: string): HistoryRow => ({
    dataDateFrom: d, startTime: "00:00", endTime: "23:59", totalHadir: total, totalSecurity: 1, creatorName: creator, createdAt,
  });
  const rows = [mk("2026-12-16", 10, "Budi", "2026-12-16T10:00:00Z"), mk("2026-12-15", 30, null, "2026-12-15T10:00:00Z"), mk("2026-12-17", 20, "ani", "2026-12-17T10:00:00Z")];
  it("urut tanggal, total, dan pembuat (kosong di akhir)", () => {
    expect(sortHistory(rows, { key: "dataDate", dir: "asc" }).map((r) => r.dataDateFrom)).toEqual(["2026-12-15", "2026-12-16", "2026-12-17"]);
    expect(sortHistory(rows, { key: "total", dir: "desc" }).map((r) => r.totalHadir)).toEqual([30, 20, 10]);
    expect(sortHistory(rows, { key: "creator", dir: "desc" }).map((r) => r.creatorName)).toEqual(["Budi", "ani", null]);
    expect(sortHistory(rows, null)).toEqual(rows);
    expect(nextSort(null, "total")).toEqual({ key: "total", dir: "asc" });
  });
  it("format tanggal", () => {
    expect(formatDataDate("2026-12-16", "2026-12-16")).toBe("16/12/2026");
    expect(formatDataDate("2026-12-16", "2026-12-17")).toBe("16/12/2026 – 17/12/2026");
  });
});

describe("ekspor xlsx", () => {
  const detail: RecapDetail = {
    id: "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b", dataDateFrom: "2026-12-16", dataDateTo: "2026-12-16", startTime: "06:00", endTime: "10:59",
    note: "uji", totalHadir: 15, hadirJakarta: 5, hadirKarawang: 10, hadirBelumDitentukan: 0, totalSecurity: 3, securityJakarta: 1,
    securityKarawang: 2, securityBelumDitentukan: 0, multiLineCount: 2, creatorName: "Budi", createdAt: "2026-12-16T10:00:00.000Z",
    lineStats: [{ lineName: "LINI A", total: 10 }, { lineName: "JAKARTA", total: 5 }],
    unclassified: [{ source: "FR", doorName: "F999", taps: 4, people: 3 }],
  };
  it("memuat tiga sheet dengan angka yang sama dan tanpa NIK atau nama orang", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await buildRecapWorkbook(detail)) as never);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Ringkasan", "Per Line", "Door tak dikenal"]);
    expect(wb.getWorksheet("Ringkasan")!.getRow(7).values).toEqual([undefined, "Total pegawai masuk", 15]);
    const lines = wb.getWorksheet("Per Line")!;
    expect(lines.getRow(2).values).toEqual([undefined, 1, "LINI A", 10]);
    expect(lines.getRow(4).values).toEqual([undefined, "", "Total", 15]);
    expect(wb.getWorksheet("Door tak dikenal")!.getRow(2).values).toEqual([undefined, "FR", "F999", 4, 3]);
  });
});

// ---- otorisasi server action dan route ----
const requireAccess = vi.fn();
const dbTouched = vi.fn();
vi.mock("@/lib/auth/guard", () => ({
  requireAccess: (p: string) => requireAccess(p),
  denialMessage: (r: { reason: string }) => `ditolak:${r.reason}`,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/recap-run", () => ({ runRecap: () => dbTouched() }));
vi.mock("@/lib/db", () => {
  const trap = () => new Proxy(() => dbTouched(), { get: () => trap(), apply: () => dbTouched() });
  return { db: trap(), recaps: {}, recapLineStats: {}, recapUnclassified: {}, auditLogs: {}, users: {} };
});

describe("otorisasi server action history", () => {
  beforeEach(() => {
    requireAccess.mockReset();
    dbTouched.mockReset();
  });

  async function calls() {
    const mod = await import("@/app/actions/history-actions");
    const fd = new FormData();
    fd.set("fileFr", new File(["a"], "fr.csv"));
    fd.set("fileBiostar", new File(["b"], "bio.csv"));
    const args: Record<string, { args: unknown[]; permission: string }> = {
      saveRecapAction: { args: [fd], permission: "history" },
      deleteRecapAction: { args: ["0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b"], permission: "delete_history" },
    };
    return { mod, args };
  }

  it.each([
    ["operator", { ok: false, reason: "forbidden" }],
    ["tanpa sesi", { ok: false, reason: "unauthenticated" }],
    ["user nonaktif", { ok: false, reason: "inactive" }],
  ])("menolak %s di semua action dan tidak menyentuh DB", async (_n, denial) => {
    requireAccess.mockResolvedValue(denial);
    const { mod, args } = await calls();
    const names = Object.keys(mod).filter((k) => typeof (mod as Record<string, unknown>)[k] === "function");
    // Action baru tanpa argumen uji menggagalkan test ini.
    expect(names.sort()).toEqual(Object.keys(args).sort());
    for (const n of names) {
      const res = await (mod as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[n](...args[n].args);
      expect(res).toEqual({ ok: false, error: `ditolak:${(denial as { reason: string }).reason}` });
      expect(requireAccess).toHaveBeenCalledWith(args[n].permission);
    }
    expect(requireAccess).toHaveBeenCalledTimes(names.length);
    expect(dbTouched).not.toHaveBeenCalled();
  });

  it("operator ditolak hapus tetapi lolos otorisasi simpan (ditolak validasi, bukan akses)", async () => {
    requireAccess.mockImplementation(async (p: string) =>
      p === "history" ? { ok: true, userId: "u", role: "operator" } : { ok: false, reason: "forbidden" },
    );
    const { mod } = await calls();
    expect(await mod.deleteRecapAction("0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b")).toEqual({ ok: false, error: "ditolak:forbidden" });
    const res = await mod.saveRecapAction(new FormData());
    expect(res).toEqual({ ok: false, error: "Harap sertakan kedua file CSV." });
    expect(dbTouched).not.toHaveBeenCalled();
  });

  it("save menolak input tak valid sebelum menyentuh DB", async () => {
    requireAccess.mockResolvedValue({ ok: true, userId: "u", role: "admin" });
    const { mod } = await calls();
    const fd = new FormData();
    fd.set("fileFr", new File(["a"], "fr.csv"));
    fd.set("fileBiostar", new File(["b"], "bio.csv"));
    fd.set("startTime", "6:00");
    const res = await mod.saveRecapAction(fd);
    expect(res.ok).toBe(false);
    expect(dbTouched).not.toHaveBeenCalled();
  });
});

describe("otorisasi route ekspor", () => {
  beforeEach(() => {
    requireAccess.mockReset();
    dbTouched.mockReset();
  });
  const ctx = { params: Promise.resolve({ id: "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b" }) };

  it.each([
    ["tanpa sesi", { ok: false, reason: "unauthenticated" }, 401],
    ["user nonaktif", { ok: false, reason: "inactive" }, 403],
    ["role tak berizin", { ok: false, reason: "forbidden" }, 403],
  ])("menolak %s sebelum menyentuh DB", async (_n, denial, status) => {
    requireAccess.mockResolvedValue(denial);
    const { GET } = await import("@/app/(dashboard)/history/[id]/export/route");
    const res = await GET(new Request("http://x"), ctx);
    expect(res.status).toBe(status);
    expect(requireAccess).toHaveBeenCalledWith("history");
    expect(dbTouched).not.toHaveBeenCalled();
  });

  it("id bukan UUID: 404 tanpa menyentuh DB", async () => {
    requireAccess.mockResolvedValue({ ok: true, userId: "u", role: "operator" });
    const { GET } = await import("@/app/(dashboard)/history/[id]/export/route");
    const res = await GET(new Request("http://x"), { params: Promise.resolve({ id: "bukan-uuid" }) });
    expect(res.status).toBe(404);
    expect(dbTouched).not.toHaveBeenCalled();
  });
});
