import { describe, expect, it } from "vitest";
import {
  checkTimeRange,
  computeRecap,
  CsvFormatError,
  toSortKey,
  UNCLASSIFIED_LINE,
} from "@/lib/recap";
import { normalizeNik } from "@/lib/nik-normalizer";
import { doorKey } from "@/lib/door-name";

describe("checkTimeRange", () => {
  it("shift normal, batas inklusif, detik diabaikan", () => {
    expect(checkTimeRange("2026-12-16 06:00:59", "06:00", "10:59")).toBe(true);
    expect(checkTimeRange("2026-12-16 10:59:59", "06:00", "10:59")).toBe(true);
    expect(checkTimeRange("2026-12-16 11:00:00", "06:00", "10:59")).toBe(false);
    expect(checkTimeRange("16/12/2026 05:59:59", "06:00", "10:59")).toBe(false);
  });
  it("shift malam (start > end)", () => {
    expect(checkTimeRange("2026-12-16 22:00:00", "21:00", "06:00")).toBe(true);
    expect(checkTimeRange("2026-12-16 05:59:00", "21:00", "06:00")).toBe(true);
    expect(checkTimeRange("2026-12-16 12:00:00", "21:00", "06:00")).toBe(false);
  });
  it("timestamp tak terbaca diloloskan", () => {
    expect(checkTimeRange("", "06:00", "10:00")).toBe(true);
    expect(checkTimeRange("rusak", "06:00", "10:00")).toBe(true);
  });
});

describe("normalizeNik", () => {
  it("mengubah prefix huruf ke angka", () => {
    expect(normalizeNik("Q211")).toBe("90211");
    expect(normalizeNik("R169")).toBe("970169");
    expect(normalizeNik("ac12")).toBe("2512");
    expect(normalizeNik(" 6901 ")).toBe("6901");
  });
  it("prefix tak dikenal dan kosong", () => {
    expect(normalizeNik("Z99")).toBe("Z99");
    expect(normalizeNik(undefined)).toBe("");
  });
});

describe("doorKey", () => {
  it("mengabaikan spasi dan huruf besar/kecil", () => {
    expect(doorKey("[10] UTAS UTARA LT.1 UJUNG  B")).toBe(doorKey("[10] utas utara lt.1 ujung b "));
    expect(doorKey("JAKARTA DEPJUL 2")).toBe(doorKey("JAKARTA DEP JUL 2"));
    expect(doorKey(undefined)).toBe("");
  });
});

describe("toSortKey", () => {
  it("menyamakan format FR dan Biostar", () => {
    expect(toSortKey("16/12/2026 07:49:18")).toBe("20261216074918");
    expect(toSortKey("2026-12-16 07:49:18")).toBe("20261216074918");
    expect(toSortKey("rusak")).toBe("");
  });
});

const FR_HEADER = "NIK (Cardholder),First name,Last name,Event timestamp,Door,Side";
const fr = (...rows: string[]) => [FR_HEADER, ...rows].join("\n");
const bio = (...rows: string[]) => rows.join("\n");

const base = {
  startTime: "00:00",
  endTime: "23:59",
  securityNiks: new Set(["90211"]),
  doorToLine: {
    [doorKey("FR-A (F001)")]: "LINI A",
    [doorKey("[01] SDM")]: "SDM",
    [doorKey("[02] KOTA JAKARTA")]: "JAKARTA",
  },
};

describe("computeRecap", () => {
  it("hanya hitung tap masuk, unik per NIK, NP berhuruf cocok dengan NP angka", () => {
    const r = computeRecap({
      ...base,
      frCsv: fr(
        "Q211,Budi,X,16/12/2026 07:00:00,FR-A (F001),Reader - In",
        "Q300,Out,X,16/12/2026 07:00:00,FR-A (F001),Reader - Out",
      ),
      biostarCsv: bio(
        "2026-12-16 07:05:00,[01] SDM,Verify Success,Masuk,90211,Budi",
        "2026-12-16 07:06:00,[01] SDM,Verify Fail,Masuk,111,A",
        "2026-12-16 07:07:00,[01] SDM,Verify Success,PULANG,222,B",
        "2026-12-16 07:08:00,[01] SDM,Verify Success(Card Only),masuk,333,C",
      ),
    });
    expect(r.totalHadir).toBe(2); // 90211 (FR+Biostar) dan 333
    expect(r.totalSecurity).toBe(1);
    expect(r.lineStats).toEqual([{ lineName: "SDM", total: 2 }]);
  });

  it("satu orang satu Line: Line dari tap terakhir, antar-mesin", () => {
    const r = computeRecap({
      ...base,
      frCsv: fr("6901,A,B,16/12/2026 07:28:03,FR-A (F001),Reader - In"),
      biostarCsv: bio("2026-12-16 06:59:45,[01] SDM,Verify Success,Masuk,6901,A"),
    });
    expect(r.lineStats).toEqual([{ lineName: "LINI A", total: 1 }]);
    expect(r.multiLine).toHaveLength(1);
    expect(r.multiLine[0].finalLine).toBe("LINI A");
    expect(r.multiLine[0].taps.map((t) => t.lineName)).toEqual(["SDM", "LINI A"]);
  });

  it("waktu sama persis: FR menang atas Biostar", () => {
    const r = computeRecap({
      ...base,
      frCsv: fr("1,A,B,16/12/2026 07:00:00,FR-A (F001),Reader - In"),
      biostarCsv: bio("2026-12-16 07:00:00,[01] SDM,Verify Success,Masuk,1,A"),
    });
    expect(r.lineStats).toEqual([{ lineName: "LINI A", total: 1 }]);
  });

  it("Jakarta ditentukan dari Line final; jumlah per Line = Total", () => {
    const r = computeRecap({
      ...base,
      frCsv: fr("1,A,B,16/12/2026 07:00:00,FR-A (F001),Reader - In"),
      biostarCsv: bio(
        "2026-12-16 08:00:00,[02] KOTA JAKARTA,Verify Success,Masuk,1,A",
        "2026-12-16 08:00:00,[02] KOTA JAKARTA,Verify Success,Masuk,2,B",
      ),
    });
    expect(r.totalHadir).toBe(2);
    expect(r.hadirJakarta).toBe(2);
    expect(r.hadirKarawang).toBe(0);
    expect(r.lineStats.reduce((a, l) => a + l.total, 0)).toBe(r.totalHadir);
  });

  it("door tak dikenal menjadi Belum Terklasifikasi dan dihitung Karawang", () => {
    const r = computeRecap({
      ...base,
      frCsv: fr("1,A,B,16/12/2026 07:00:00,FR-BARU (F099),Reader - In"),
      biostarCsv: bio(),
    });
    expect(r.lineStats).toEqual([{ lineName: UNCLASSIFIED_LINE, total: 1 }]);
    expect(r.hadirKarawang).toBe(1);
  });

  it("door dengan spasi ganda tetap terpetakan", () => {
    const r = computeRecap({
      ...base,
      doorToLine: { [doorKey("[10] UTAS UTARA LT.1 UJUNG B")]: "LINI A" },
      frCsv: fr(),
      biostarCsv: bio("2026-12-16 07:00:00,[10] UTAS UTARA LT.1 UJUNG  B,Verify Success,Masuk,1,A"),
    });
    expect(r.lineStats).toEqual([{ lineName: "LINI A", total: 1 }]);
  });

  it("filter rentang jam diterapkan ke kedua mesin", () => {
    const r = computeRecap({
      ...base,
      startTime: "06:00",
      endTime: "10:59",
      frCsv: fr(
        "1,A,B,16/12/2026 05:59:00,FR-A (F001),Reader - In",
        "2,A,B,16/12/2026 06:00:00,FR-A (F001),Reader - In",
      ),
      biostarCsv: bio(
        "2026-12-16 11:00:00,[01] SDM,Verify Success,Masuk,3,A",
        "2026-12-16 10:59:00,[01] SDM,Verify Success,Masuk,4,A",
      ),
    });
    expect(r.totalHadir).toBe(2);
  });

  it("CSV FR tanpa kolom wajib atau Biostar tanpa kolom cukup -> CsvFormatError", () => {
    expect(() =>
      computeRecap({ ...base, frCsv: "a,b\n1,2", biostarCsv: bio() }),
    ).toThrow(CsvFormatError);
    expect(() =>
      computeRecap({ ...base, frCsv: fr(), biostarCsv: "a,b\nc,d" }),
    ).toThrow(CsvFormatError);
  });
});
