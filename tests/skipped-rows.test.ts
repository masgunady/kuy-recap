import { describe, expect, it } from "vitest";
import { computeRecap } from "@/lib/recap";
import { countSkippedRows } from "@/lib/recap-meta";

const H = "NIK (Cardholder),First name,Last name,Event timestamp,Door,SEKSI (Cardholder),Event,Side";
const ok = "1,A,B,16/12/2026 06:00:00,FR-X (F001),SEKSI,Access granted,Reader - In";
const wrapped = '"2,C,D,16/12/2026 06:01:00,FR-X (F001),""Design, Plan"",Access granted,Reader - In"';
const bio = "2026-12-16 06:00:00,[02] LOBBY,Verify Success,Masuk,3,E";

describe("countSkippedRows", () => {
  it("berkas sehat: 0", () => {
    expect(countSkippedRows(`${H}\n${ok}\n`, `${bio}\n`)).toEqual({ fr: 0, biostar: 0 });
  });
  it("baris FR terbungkus kutip dihitung", () => {
    expect(countSkippedRows(`${H}\n${ok}\n${wrapped}\n`, `${bio}\n`)).toEqual({ fr: 1, biostar: 0 });
  });
  it("baris Biostar satu kolom dihitung", () => {
    expect(countSkippedRows(`${H}\n${ok}\n`, `${bio}\n"x,y,z"\n`)).toEqual({ fr: 0, biostar: 1 });
  });
  it("tap keluar atau NIK kosong yang sah tidak dihitung rusak", () => {
    const out = ok.replace("Reader - In", "Reader - Out");
    const noNik = ok.replace("1,A", ",A");
    expect(countSkippedRows(`${H}\n${out}\n${noNik}\n`, `${bio}\n`)).toEqual({ fr: 0, biostar: 0 });
  });
  it("hasil computeRecap tidak berubah oleh keberadaan baris rusak", () => {
    const base = { biostarCsv: "", startTime: "04:00", endTime: "08:00", securityNiks: new Set<string>(), doorToLine: { "FR-X(F001)": "LINI A", "F001": "LINI A" } };
    const a = computeRecap({ ...base, frCsv: `${H}\n${ok}\n` });
    const b = computeRecap({ ...base, frCsv: `${H}\n${ok}\n${wrapped}\n` });
    expect(b).toEqual(a);
  });
});
