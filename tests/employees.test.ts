import { beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { checkNp, parseEmployeeInput } from "@/lib/employees/validation";
import { analyzeEmployeeRows, ImportFormatError, MAX_IMPORT_ROWS } from "@/lib/employees/import";
import { parseCsvText, parseUpload, cellToString } from "@/lib/employees/file-parse";
import { nextSort, sortEmployees } from "@/lib/employees/sort";

describe("validasi NP", () => {
  it("angka murni dipakai apa adanya, prefix huruf dinormalisasi", () => {
    expect(checkNp(" 6901 ")).toEqual({ ok: true, nik: "6901", npAsli: "6901" });
    expect(checkNp("AC123")).toEqual({ ok: true, nik: "25123", npAsli: "AC123" });
    expect(checkNp("q55")).toMatchObject({ ok: true, nik: "9055" });
  });
  it("menolak kosong, notasi ilmiah, dan format tak dikenal", () => {
    expect(checkNp("  ")).toMatchObject({ ok: false, reason: "empty" });
    expect(checkNp(undefined)).toMatchObject({ ok: false, reason: "empty" });
    expect(checkNp("2.60000392E8")).toMatchObject({ ok: false, reason: "scientific" });
    expect(checkNp("2E+8")).toMatchObject({ ok: false, reason: "scientific" });
    expect(checkNp("X123")).toMatchObject({ ok: false, reason: "unknown_format" });
    expect(checkNp("12 34")).toMatchObject({ ok: false, reason: "unknown_format" });
    expect(checkNp("AC12X")).toMatchObject({ ok: false, reason: "unknown_format" });
  });
});

describe("validasi input karyawan", () => {
  it("menyimpan NIK ternormalisasi, NP asli, dan teks dirapikan", () => {
    expect(parseEmployeeInput({ np: "AC77", nama: "  Budi   S ", jabatan: "" })).toEqual({
      ok: true,
      data: { nik: "2577", npAsli: "AC77", nama: "Budi S", jabatan: null, kodeUnit: null, unitKerja: null, departemen: null },
    });
  });
  it("menolak NP tidak valid, hilang, dan teks terlalu panjang", () => {
    expect(parseEmployeeInput({ np: "2.6E8" }).ok).toBe(false);
    expect(parseEmployeeInput({}).ok).toBe(false);
    expect(parseEmployeeInput(null).ok).toBe(false);
    expect(parseEmployeeInput({ np: "1", nama: "x".repeat(121) }).ok).toBe(false);
    expect(parseEmployeeInput({ np: "1".repeat(31) }).ok).toBe(false);
  });
});

const HEADER = ["NP", "Nama", "Jabatan", "Kode Unit", "Unit Kerja", "Departemen"];

describe("analisis impor", () => {
  const rows = [
    HEADER,
    ["100", "A", "J", "K", "U", "D"],
    ["AC200", "B", "", "", "", ""],
    ["300", "Sudah Ada", "", "", "", ""],
    ["100", "Kembar", "", "", "", ""], // duplikat dengan baris 2
    ["", "", "", "", "", ""], // kosong
    ["2.60000392E8", "Ilmiah", "", "", "", ""],
    ["Z9", "Prefix asing", "", "", "", ""],
    ["", "Tanpa NP", "", "", "", ""],
    ["400", "x".repeat(200), "", "", "", ""],
  ];
  const r = analyzeEmployeeRows(rows, new Set(["300"]));

  it("menghitung tambah, sudah ada, duplikat, kosong, tak dikenal", () => {
    expect(r.totalRows).toBe(9);
    expect(r.toAdd.map((e) => e.nik)).toEqual(["100", "25200"]);
    expect(r.existing.map((e) => e.nik)).toEqual(["300"]);
    expect(r.duplicates).toEqual([{ row: 5, nik: "100" }]);
    expect(r.blank).toBe(1);
    expect(r.unknown.map((u) => u.row)).toEqual([7, 8, 9, 10]);
    expect(r.unknown[0]).toMatchObject({ value: "2.60000392E8" });
  });
  it("baris pertama dari NIK kembar yang dipakai", () => {
    expect(r.toAdd[0].nama).toBe("A");
  });
  it("NP yang beda tulisan tapi NIK sama dianggap duplikat", () => {
    const x = analyzeEmployeeRows([HEADER, ["AC5", "a"], ["255", "b"]], new Set());
    expect(x.toAdd).toHaveLength(1);
    expect(x.duplicates).toEqual([{ row: 3, nik: "255" }]);
  });
  it("kolom dikenali dari nama header, urutan bebas, kolom tak dikenal diabaikan", () => {
    const x = analyzeEmployeeRows([["Nama", "Foo", " np "], ["Siti", "z", "77"]], new Set());
    expect(x.toAdd).toEqual([
      { nik: "77", npAsli: "77", nama: "Siti", jabatan: null, kodeUnit: null, unitKerja: null, departemen: null },
    ]);
  });
  it("tanpa kolom NP, file kosong, atau terlalu banyak baris ditolak", () => {
    expect(() => analyzeEmployeeRows([["Nama"], ["a"]], new Set())).toThrow(ImportFormatError);
    expect(() => analyzeEmployeeRows([], new Set())).toThrow(ImportFormatError);
    const many = [["NP"], ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => [String(i + 1)])];
    expect(() => analyzeEmployeeRows(many, new Set())).toThrow(/Terlalu banyak/);
  });
});

describe("parser file", () => {
  it("CSV: BOM dibuang, kutip dan koma di dalam sel dibaca benar", () => {
    const out = parseCsvText('﻿NP,Nama\n1,"Budi, S"\n');
    expect(out[0]).toEqual(["NP", "Nama"]);
    expect(out[1]).toEqual(["1", "Budi, S"]);
  });
  it("nilai sel xlsx: angka, rich text, formula, kosong", () => {
    expect(cellToString(260000392)).toBe("260000392");
    expect(cellToString({ richText: [{ text: "A" }, { text: "B" }] })).toBe("AB");
    expect(cellToString({ formula: "1+1", result: 2 })).toBe("2");
    expect(cellToString(null)).toBe("");
  });
  it("xlsx: memakai sheet BIOSTAR bila ada, sel angka dibaca sebagai teks", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("MORPHO").addRows([["NP"], ["999"]]);
    wb.addWorksheet("BIOSTAR").addRows([["NP", "Nama"], [6901, "Andi"], [], ["AC1", "Budi"]]);
    const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    const rows = await parseUpload({ name: "x.XLSX", size: buf.byteLength, arrayBuffer: async () => buf });
    const r = analyzeEmployeeRows(rows, new Set());
    expect(r.toAdd.map((e) => e.nik)).toEqual(["6901", "251"]);
    expect(r.blank).toBe(1);
  });
  it("menolak ekstensi lain, file kosong, terlalu besar, dan xlsx rusak", async () => {
    const f = (name: string, size: number, bytes = new Uint8Array(4).buffer) => ({ name, size, arrayBuffer: async () => bytes });
    await expect(parseUpload(f("a.txt", 4))).rejects.toThrow(/tidak didukung/);
    await expect(parseUpload(f("a.csv", 0))).rejects.toThrow(/kosong/);
    await expect(parseUpload(f("a.csv", 3 * 1024 * 1024))).rejects.toThrow(/terlalu besar/);
    await expect(parseUpload(f("a.xlsx", 4))).rejects.toThrow(/tidak bisa dibaca/);
  });
});

// Otorisasi: setiap action ekspor harus menolak non-admin SEBELUM menyentuh DB.
const requireAccess = vi.fn();
const dbTouched = vi.fn();
vi.mock("@/lib/auth/guard", () => ({
  requireAccess: (p: string) => requireAccess(p),
  denialMessage: (r: { reason: string }) => `ditolak:${r.reason}`,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => {
  const trap = () => new Proxy(() => dbTouched(), { get: () => trap(), apply: () => dbTouched() });
  return { db: trap(), securityEmployees: {} };
});

describe("otorisasi server action karyawan", () => {
  beforeEach(() => {
    requireAccess.mockReset();
    dbTouched.mockReset();
  });

  async function calls() {
    const mod = await import("@/app/actions/employee-actions");
    const fd = new FormData();
    fd.set("file", new File(["NP\n1"], "a.csv"));
    const args: Record<string, unknown[]> = {
      createEmployeeAction: [{ np: "1" }],
      updateEmployeeAction: ["id", { np: "1" }],
      setEmployeeActiveAction: ["id", false],
      previewEmployeeImportAction: [fd],
      applyEmployeeImportAction: [fd],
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
    // Setiap action ekspor harus punya argumen uji (action baru tanpa test akan menggagalkan ini).
    expect(names.sort()).toEqual(Object.keys(args).sort());
    for (const n of names) {
      const res = await (mod as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[n](...args[n]);
      expect(res).toEqual({ ok: false, error: `ditolak:${(denial as { reason: string }).reason}` });
    }
    expect(requireAccess).toHaveBeenCalledTimes(names.length);
    expect(requireAccess).toHaveBeenCalledWith("manage_employees");
    expect(dbTouched).not.toHaveBeenCalled();
  });
});

describe("pengurutan tabel karyawan", () => {
  const mk = (nik: string, nama: string | null, jabatan: string | null, unitKerja: string | null, isActive = true) => ({
    nik, nama, jabatan, unitKerja, isActive,
  });
  const rows = [
    mk("6901", "Budi", "Danru", "Karawang"),
    mk("26000392", "ani", null, "Jakarta", false),
    mk("755", "Citra", "Anggota", null),
    mk("7000", null, "Anggota", "Jakarta"),
  ];
  const niks = (s: Parameters<typeof sortEmployees>[1]) => sortEmployees(rows, s).map((r) => r.nik);

  it("tanpa sort: urutan awal dipertahankan dan input tidak diubah", () => {
    expect(niks(null)).toEqual(["6901", "26000392", "755", "7000"]);
    expect(rows[0].nik).toBe("6901");
  });
  it("NIK diurutkan secara numerik, bukan teks", () => {
    expect(niks({ key: "nik", dir: "asc" })).toEqual(["755", "6901", "7000", "26000392"]);
    expect(niks({ key: "nik", dir: "desc" })).toEqual(["26000392", "7000", "6901", "755"]);
  });
  it("teks: tidak peka huruf besar-kecil, nilai kosong selalu di akhir di kedua arah", () => {
    expect(niks({ key: "nama", dir: "asc" })).toEqual(["26000392", "6901", "755", "7000"]);
    expect(niks({ key: "nama", dir: "desc" })).toEqual(["755", "6901", "26000392", "7000"]);
    expect(niks({ key: "unitKerja", dir: "asc" }).at(-1)).toBe("755");
    expect(niks({ key: "unitKerja", dir: "desc" }).at(-1)).toBe("755");
  });
  it("urutan stabil untuk nilai sama (Anggota: 755 lalu 7000)", () => {
    expect(niks({ key: "jabatan", dir: "asc" })).toEqual(["755", "7000", "6901", "26000392"]);
  });
  it("status: asc = aktif dulu, desc = nonaktif dulu", () => {
    expect(niks({ key: "status", dir: "asc" })[3]).toBe("26000392");
    expect(niks({ key: "status", dir: "desc" })[0]).toBe("26000392");
  });
  it("klik berulang: naik, turun, kembali ke awal; kolom lain mulai dari naik", () => {
    const a = nextSort(null, "nama");
    expect(a).toEqual({ key: "nama", dir: "asc" });
    const d = nextSort(a, "nama");
    expect(d).toEqual({ key: "nama", dir: "desc" });
    expect(nextSort(d, "nama")).toBeNull();
    expect(nextSort(d, "nik")).toEqual({ key: "nik", dir: "asc" });
  });
});
