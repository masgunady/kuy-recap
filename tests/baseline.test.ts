// Regresi terhadap baseline ANALYZE.md bagian 6. Memakai data pegawai asli di
// docs/samples (di-gitignore), jadi dilewati otomatis bila file tidak ada.
import { existsSync, readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { computeRecap } from "@/lib/recap";
import { BASELINE } from "./baseline-expected";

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
  for (const [name, b] of Object.entries(BASELINE)) {
    it(name, () => {
      const { r, lines } = run(b.start, b.end);
      expect(r).toMatchObject(b.totals);
      expect(lines).toEqual(b.lines);
      if (b.multiLine) expect(r.multiLine.map((p) => p.nik).sort()).toEqual(b.multiLine);
    });
  }
});
