import { describe, expect, it } from "vitest";
import { nextSort } from "@/lib/table-sort";
import { sortDevices, sortLines } from "@/lib/devices/sort";

const dev = (o: Partial<Parameters<typeof sortDevices>[0][number]>) => ({
  source: "FR", doorName: "A", doorKey: "A", lineName: "L", ip: null as string | null, isActive: true, ...o,
});

describe("sortDevices", () => {
  const rows = [
    dev({ doorName: "b", ip: "10.0.0.10" }),
    dev({ doorName: "A", ip: "10.0.0.9" }),
    dev({ doorName: "c", ip: null }),
    dev({ doorName: "d", ip: "9.0.0.1", isActive: false }),
  ];
  const names = (key: Parameters<typeof sortDevices>[1]) => sortDevices(rows, key).map((r) => r.doorName);

  it("tanpa sort: urutan awal dipertahankan dan input tidak diubah", () => {
    expect(names(null)).toEqual(["b", "A", "c", "d"]);
    expect(rows.map((r) => r.doorName)).toEqual(["b", "A", "c", "d"]);
  });
  it("teks tidak peka huruf besar/kecil, asc dan desc", () => {
    expect(names({ key: "doorName", dir: "asc" })).toEqual(["A", "b", "c", "d"]);
    expect(names({ key: "doorName", dir: "desc" })).toEqual(["d", "c", "b", "A"]);
  });
  it("IP diurutkan per oktet, IP kosong selalu di akhir", () => {
    expect(names({ key: "ip", dir: "asc" })).toEqual(["d", "A", "b", "c"]);
    expect(names({ key: "ip", dir: "desc" })).toEqual(["b", "A", "d", "c"]);
  });
  it("status: aktif dulu saat asc, dan stabil untuk nilai sama", () => {
    expect(names({ key: "status", dir: "asc" })).toEqual(["b", "A", "c", "d"]);
    expect(names({ key: "status", dir: "desc" })).toEqual(["d", "b", "A", "c"]);
  });
});

describe("sortLines", () => {
  const rows = [
    { name: "SDM", site: "KARAWANG", activeDevices: 3, isActive: true },
    { name: "JAKARTA", site: "JAKARTA", activeDevices: 10, isActive: true },
    { name: "X", site: "BELUM_DITENTUKAN", activeDevices: 0, isActive: false },
    { name: "LINI A", site: "KARAWANG", activeDevices: 7, isActive: true },
  ];
  const names = (s: Parameters<typeof sortLines>[1]) => sortLines(rows, s).map((r) => r.name);

  it("jumlah device diurutkan numerik (10 setelah 3)", () => {
    expect(names({ key: "activeDevices", dir: "asc" })).toEqual(["X", "SDM", "LINI A", "JAKARTA"]);
    expect(names({ key: "activeDevices", dir: "desc" })).toEqual(["JAKARTA", "LINI A", "SDM", "X"]);
  });
  it("Site urut Jakarta, Karawang, Belum ditentukan, stabil di dalam grup", () => {
    expect(names({ key: "site", dir: "asc" })).toEqual(["JAKARTA", "SDM", "LINI A", "X"]);
  });
  it("nama asc", () => {
    expect(names({ key: "name", dir: "asc" })).toEqual(["JAKARTA", "LINI A", "SDM", "X"]);
  });
});

describe("nextSort", () => {
  it("naik, turun, lalu kembali ke urutan awal; kolom lain mulai dari naik", () => {
    const a = nextSort(null, "name");
    expect(a).toEqual({ key: "name", dir: "asc" });
    const b = nextSort(a, "name");
    expect(b).toEqual({ key: "name", dir: "desc" });
    expect(nextSort(b, "name")).toBeNull();
    expect(nextSort(b, "site")).toEqual({ key: "site", dir: "asc" });
  });
});
