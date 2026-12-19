import { describe, expect, it } from "vitest";
import { checkDateTimeRange, checkTimeRange, computeRecap } from "@/lib/recap";
import { buildDeviceMaster } from "@/lib/devices/master";
import { parseDeviceInput } from "@/lib/devices/validation";
import { parseRecapOptions } from "@/lib/recap-options";

describe("checkDateTimeRange (shift malam lintas tanggal)", () => {
  const ok = (ts: string) => checkDateTimeRange(ts, "2026-12-19", "22:00", "2026-12-20", "02:00");
  it("memakai tanggal: 19/12 22:00 sampai 20/12 02:00, kedua format timestamp", () => {
    expect(ok("19/12/2026 22:00:00")).toBe(true);
    expect(ok("2026-12-19 23:59:59")).toBe(true);
    expect(ok("20/12/2026 00:30:00")).toBe(true);
    expect(ok("2026-12-20 02:00:59")).toBe(true); // batas akhir inklusif sampai menit, detik diabaikan
  });
  it("menolak di luar rentang walau jamnya cocok aturan jam-saja", () => {
    expect(ok("2026-12-19 21:59:59")).toBe(false);
    expect(ok("2026-12-20 02:01:00")).toBe(false);
    // 23:00 pada tanggal sebelumnya: checkTimeRange lama meloloskan, rentang tanggal menolak.
    expect(checkTimeRange("2026-12-18 23:00:00", "22:00", "02:00")).toBe(true);
    expect(ok("2026-12-18 23:00:00")).toBe(false);
    expect(ok("21/12/2026 01:00:00")).toBe(false);
  });
  it("timestamp tak terbaca diloloskan seperti checkTimeRange", () => {
    expect(ok("")).toBe(true);
    expect(ok("rusak")).toBe(true);
  });
});

const FR_HEAD = "Side,NIK (Cardholder),Event timestamp,Door,First name,Last name";
const fr = (...rows: string[]) => [FR_HEAD, ...rows].join("\n");
const biostar = (...rows: string[]) => rows.join("\n");
const bio = (ts: string, door: string, nik: string) => `${ts},${door},Verify Success,Masuk,${nik},Nama ${nik}`;
const frRow = (ts: string, door: string, nik: string) => `Reader - In,${nik},${ts},${door},Nama,${nik}`;

const master = buildDeviceMaster([
  { source: "FR", doorName: "UTAS A (F001)", doorKey: "F001", lineName: "UTAS", lineSite: "KARAWANG" },
  { source: "FR", doorName: "JKT LOBI (F002)", doorKey: "F002", lineName: "JAKARTA LOBI", lineSite: "JAKARTA" },
  { source: "BIOSTAR", doorName: "[28] READER MOBILE", doorKey: "READERMOBILE", lineName: "MOBILE", lineSite: "BELUM_DITENTUKAN", isMobile: true },
]);
const base = { securityNiks: new Set<string>(), doorToLine: master.doorToLine, lineSites: master.lineSites, mobileKeys: master.mobileKeys };

describe("computeRecap dengan rentang tanggal", () => {
  const frCsv = fr(
    frRow("18/12/2026 23:00:00", "UTAS A (F001)", "1"), // hari sebelumnya
    frRow("19/12/2026 22:30:00", "UTAS A (F001)", "2"),
    frRow("20/12/2026 01:15:00", "JKT LOBI (F002)", "3"),
    frRow("20/12/2026 03:00:00", "UTAS A (F001)", "4"), // setelah rentang
  );
  const noBio = biostar();
  it("tanpa tanggal: perilaku lama (jam saja, semua tanggal), termasuk tap hari sebelumnya", () => {
    const r = computeRecap({ ...base, frCsv, biostarCsv: noBio, startTime: "22:00", endTime: "02:00" });
    expect(r.totalHadir).toBe(3); // 1, 2, 3 (4 jam 03:00 di luar)
  });
  it("dengan tanggal: hanya tap di dalam 19/12 22:00 sampai 20/12 02:00", () => {
    const r = computeRecap({ ...base, frCsv, biostarCsv: noBio, startTime: "22:00", endTime: "02:00", startDate: "2026-12-19", endDate: "2026-12-20" });
    expect(r.totalHadir).toBe(2);
    expect(r.hadirJakarta).toBe(1);
    expect(r.hadirKarawang).toBe(1);
  });
  it("hanya satu tanggal terisi: diabaikan (perilaku lama); validasi ada di parseRecapOptions", () => {
    const r = computeRecap({ ...base, frCsv, biostarCsv: noBio, startTime: "22:00", endTime: "02:00", startDate: "2026-12-19" });
    expect(r.totalHadir).toBe(3);
  });
});

describe("perangkat bergerak (Reader Mobile)", () => {
  const frCsv = fr(frRow("19/12/2026 08:00:00", "UTAS A (F001)", "1"));
  const bioCsv = biostar(
    bio("2026-12-19 09:00:00", "[28] READER MOBILE", "1"), // tap terakhir orang 1 di Reader Mobile
    bio("2026-12-19 09:05:00", "[28] READER MOBILE", "2"),
    bio("2026-12-19 09:06:00", "[28] reader  mobile", "2"),
  );
  const run = (over: Record<string, unknown> = {}) =>
    computeRecap({ ...base, frCsv, biostarCsv: bioCsv, startTime: "00:00", endTime: "23:59", ...over });
  const lines = (r: ReturnType<typeof run>) => Object.fromEntries(r.lineStats.map((l) => [l.lineName, l.total]));

  it("bawaan: dihitung di Line master (MOBILE, belum ditentukan) dan dilaporkan di mobileUsage", () => {
    const r = run();
    expect(lines(r)).toEqual({ MOBILE: 2 });
    expect(r.hadirBelumDitentukan).toBe(2);
    expect(r.unknownDoors).toEqual([]);
    expect(r.mobileUsage).toEqual([{ source: "BIOSTAR", doorName: "[28] READER MOBILE", taps: 3, people: 2 }]);
  });
  it("mobileLine: orang yang tap di Reader Mobile dihitung di Line pilihan dan Site mengikuti Line itu", () => {
    const r = run({ mobileLine: "JAKARTA LOBI" });
    expect(lines(r)).toEqual({ "JAKARTA LOBI": 2 });
    expect(r.hadirJakarta).toBe(2);
    expect(r.hadirBelumDitentukan).toBe(0);
  });
  it("Line final tetap dari tap terakhir: tap mesin biasa setelah Reader Mobile mengembalikan orang ke Line-nya", () => {
    const later = fr(frRow("19/12/2026 10:00:00", "UTAS A (F001)", "1"));
    const r = computeRecap({ ...base, frCsv: later, biostarCsv: bioCsv, startTime: "00:00", endTime: "23:59", mobileLine: "JAKARTA LOBI" });
    expect(lines(r)).toEqual({ UTAS: 1, "JAKARTA LOBI": 1 });
  });
  it("tanpa perangkat bergerak di CSV: mobileUsage kosong, mobileLine tidak berpengaruh", () => {
    const r = computeRecap({ ...base, frCsv, biostarCsv: biostar(), startTime: "00:00", endTime: "23:59", mobileLine: "JAKARTA LOBI" });
    expect(r.mobileUsage).toEqual([]);
    expect(lines(r)).toEqual({ UTAS: 1 });
  });
  it("tanpa mobileKeys (pemanggil lama): perilaku lama persis", () => {
    const { mobileKeys: _omit, ...old } = base;
    void _omit;
    const r = computeRecap({ ...old, frCsv, biostarCsv: bioCsv, startTime: "00:00", endTime: "23:59", mobileLine: "JAKARTA LOBI" });
    expect(lines(r)).toEqual({ MOBILE: 2 });
    expect(r.mobileUsage).toEqual([]);
  });
});

describe("master device dan validasi", () => {
  it("buildDeviceMaster mengumpulkan kunci perangkat bergerak saja", () => {
    expect([...master.mobileKeys].sort()).toEqual(["BIOSTAR:READERMOBILE", "[28]READERMOBILE"]);
  });
  it("input device menerima isMobile (default false)", () => {
    const base = { source: "BIOSTAR", doorName: "[28] READER MOBILE", lineId: "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b" };
    expect(parseDeviceInput(base)).toMatchObject({ ok: true, data: { isMobile: false } });
    expect(parseDeviceInput({ ...base, isMobile: true })).toMatchObject({ ok: true, data: { isMobile: true } });
    expect(parseDeviceInput({ ...base, isMobile: "ya" }).ok).toBe(false);
  });
});

describe("parseRecapOptions", () => {
  it("bawaan, tanpa tanggal", () => {
    expect(parseRecapOptions({})).toEqual({ ok: true, data: { startTime: "00:00", endTime: "23:59" } });
    expect(parseRecapOptions({ startTime: "22:00", endTime: "02:00", startDate: "", endDate: "" })).toEqual({ ok: true, data: { startTime: "22:00", endTime: "02:00" } });
  });
  it("rentang lintas tanggal valid", () => {
    expect(parseRecapOptions({ startTime: "22:00", endTime: "02:00", startDate: "2026-12-19", endDate: "2026-12-20", mobileLine: " JAKARTA LOBI " })).toEqual({
      ok: true,
      data: { startTime: "22:00", endTime: "02:00", startDate: "2026-12-19", endDate: "2026-12-20", mobileLine: "JAKARTA LOBI" },
    });
  });
  it("menolak: satu tanggal saja, tanggal/jam buruk, awal setelah akhir", () => {
    expect(parseRecapOptions({ startDate: "2026-12-19" })).toMatchObject({ ok: false, error: expect.stringMatching(/sekaligus/) });
    expect(parseRecapOptions({ startDate: "2026-02-30", endDate: "2026-03-01" }).ok).toBe(false);
    expect(parseRecapOptions({ startDate: "19/12/2026", endDate: "20/12/2026" }).ok).toBe(false);
    expect(parseRecapOptions({ startTime: "25:00" }).ok).toBe(false);
    expect(parseRecapOptions({ startTime: "22:00", endTime: "02:00", startDate: "2026-12-20", endDate: "2026-12-19" })).toMatchObject({ ok: false, error: expect.stringMatching(/setelah/) });
    // Hari yang sama, jam awal setelah jam akhir: bukan shift malam bila tanggalnya sama.
    expect(parseRecapOptions({ startTime: "22:00", endTime: "02:00", startDate: "2026-12-19", endDate: "2026-12-19" }).ok).toBe(false);
    expect(parseRecapOptions({ mobileLine: "x".repeat(61) }).ok).toBe(false);
  });
});
