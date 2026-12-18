// Regresi terhadap baseline ANALYZE.md bagian 6. Memakai data pegawai asli di
// docs/samples (di-gitignore), jadi dilewati otomatis bila file tidak ada.
import { existsSync, readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { computeRecap } from "@/lib/recap";

const dir = "docs/samples/";
const files = ["absensi-fr.csv", "absensi-biostar.csv", "sheet-snapshot.json"];
const available = files.every((f) => existsSync(dir + f));

function run(startTime: string, endTime: string) {
  const snap = JSON.parse(readFileSync(dir + "sheet-snapshot.json", "utf8"));
  const r = computeRecap({
    frCsv: readFileSync(dir + "absensi-fr.csv", "utf8"),
    biostarCsv: readFileSync(dir + "absensi-biostar.csv", "utf8"),
    startTime,
    endTime,
    securityNiks: new Set<string>(snap.securityNiks),
    doorToLine: snap.doorToLine,
  });
  return {
    r,
    lines: Object.fromEntries(r.lineStats.map((l) => [l.lineName, l.total])),
  };
}

describe.skipIf(!available)("baseline sample 16/12/2026", () => {
  it("06:00-10:59", () => {
    const { r, lines } = run("06:00", "10:59");
    expect(r).toMatchObject({
      totalHadir: 1822, hadirJakarta: 258, hadirKarawang: 1564,
      totalSecurity: 121, securityJakarta: 10, securityKarawang: 111,
    });
    expect(lines).toEqual({
      "LINI A": 480, "LINI B": 228, SDM: 190, TASGANU: 159, "PITA CUKAI": 143,
      UGAM: 120, MAKO: 104, DAFASUM: 59, UTILITAS: 32, PUSYANTEK: 19,
      BML: 19, WTP: 6, LSP: 5, JAKARTA: 258,
    });
    expect(r.multiLine.map((p) => p.nik).sort()).toEqual(["6901", "7048", "7223"]);
  });

  it("00:00-23:59", () => {
    const { r, lines } = run("00:00", "23:59");
    expect(r).toMatchObject({
      totalHadir: 1853, hadirJakarta: 268, hadirKarawang: 1585,
      totalSecurity: 128, securityJakarta: 10, securityKarawang: 118,
    });
    expect(lines).toEqual({
      "LINI A": 482, "LINI B": 229, SDM: 192, TASGANU: 159, "PITA CUKAI": 143,
      UGAM: 120, MAKO: 111, DAFASUM: 68, UTILITAS: 32, PUSYANTEK: 19,
      BML: 19, WTP: 6, LSP: 5, JAKARTA: 268,
    });
  });
});
