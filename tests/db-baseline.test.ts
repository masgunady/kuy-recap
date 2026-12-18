// Membandingkan hasil rekap dengan master dari DATABASE (bukan Sheets) terhadap baseline ANALYZE.md bagian 6.
// Dilewati bila DATABASE_URL atau file sample tidak ada.
import { config } from "dotenv";
import { existsSync, readFileSync } from "fs";
import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import { doorKey, lookupKey } from "@/lib/door-name";
import { buildDeviceMaster } from "@/lib/devices/master";
import { computeRecap } from "@/lib/recap";
import { BASELINE } from "./baseline-expected";

config({ path: ".env.local" });
const dir = "docs/samples/";
const available =
  !!process.env.DATABASE_URL && ["absensi-fr.csv", "absensi-biostar.csv"].every((f) => existsSync(dir + f));

describe.skipIf(!available)("baseline dengan master dari DB", () => {
  async function loadMaster() {
    const { db, devices, lines, securityEmployees } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    const devs = await db
      .select({ source: devices.source, doorName: devices.doorName, doorKey: devices.doorKey, line: lines.name, lineName: lines.name, lineSite: lines.site })
      .from(devices)
      .innerJoin(lines, eq(devices.lineId, lines.id))
      .where(eq(devices.isActive, true));
    const emps = await db
      .select({ nik: securityEmployees.nik })
      .from(securityEmployees)
      .where(eq(securityEmployees.isActive, true));
    return { devs, securityNiks: new Set(emps.map((e) => e.nik)) };
  }

  const frCsv = () => readFileSync(dir + "absensi-fr.csv", "utf8");
  const biostarCsv = () => readFileSync(dir + "absensi-biostar.csv", "utf8");

  for (const [name, b] of Object.entries(BASELINE)) {
    it(`angka identik dengan baseline ${name}`, async () => {
      const { devs, securityNiks } = await loadMaster();
      const { doorToLine, lineSites } = buildDeviceMaster(devs);
      const r = computeRecap({
        frCsv: frCsv(), biostarCsv: biostarCsv(),
        startTime: b.start, endTime: b.end, securityNiks, doorToLine, lineSites,
      });
      expect(r).toMatchObject(b.totals);
      expect(r.unknownDoors).toEqual([]);
      expect(r.hadirBelumDitentukan).toBe(0);
      expect(Object.fromEntries(r.lineStats.map((l) => [l.lineName, l.total]))).toEqual(b.lines);
      if (b.multiLine) expect(r.multiLine.map((p) => p.nik).sort()).toEqual(b.multiLine);
    });
  }

  it("setiap door di CSV ditemukan lewat kunci device (FR: Fnnn, Biostar: lokasi tanpa [nn]) ke Line yang sama", async () => {
    const { devs } = await loadMaster();
    const byKey = new Map(devs.map((d) => [`${d.source}:${d.doorKey}`, d.line]));
    const byFullName = new Map(devs.map((d) => [doorKey(d.doorName), d.line]));

    const frDoors = new Set(
      Papa.parse<Record<string, string>>(frCsv(), { header: true, skipEmptyLines: true }).data
        .map((r) => r["Door"]?.trim()).filter(Boolean),
    );
    const bioDoors = new Set(
      Papa.parse<string[]>(biostarCsv(), { skipEmptyLines: true }).data
        .map((r) => r[1]?.trim()).filter(Boolean),
    );
    const mismatches: string[] = [];
    for (const [source, doors] of [["FR", frDoors], ["BIOSTAR", bioDoors]] as const) {
      for (const d of doors) {
        const viaKey = byKey.get(`${source}:${lookupKey(source, d)}`);
        const viaName = byFullName.get(doorKey(d));
        if (viaKey !== viaName) mismatches.push(`${source} ${d}: key=${viaKey} nama=${viaName}`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("jumlah device aktif per Line (halaman Line) sama dengan hitungan join langsung", async () => {
    const { listLines } = await import("@/lib/devices/queries");
    const { devs } = await loadMaster();
    const expected = new Map<string, number>();
    for (const d of devs) expected.set(d.lineName, (expected.get(d.lineName) ?? 0) + 1);
    const rows = await listLines();
    for (const l of rows) expect(l.activeDevices, l.name).toBe(expected.get(l.name) ?? 0);
    expect(rows.reduce((a, l) => a + l.activeDevices, 0)).toBe(devs.length);
    expect(devs.length).toBeGreaterThan(0);
  });
});
