import { describe, expect, it } from "vitest";
import { parseDeviceRow, parseDevices, parseEmployees, siteOfLine } from "../lib/db/import-parse";

describe("parseDeviceRow", () => {
  it("FR dikunci dengan kode Fnnn", () => {
    const d = parseDeviceRow("FR-UGAM-PRODUKSI-3 (F010)", "UGAM");
    expect(d).toMatchObject({ source: "FR", doorKey: "F010", deviceCode: "F010" });
  });
  it("Biostar dikunci dengan nama lokasi tanpa [nn], ternormalisasi", () => {
    const d = parseDeviceRow("[06] UTAS  Selatan LT.1 B", "LINI A");
    expect(d).toMatchObject({ source: "BIOSTAR", doorKey: "UTASSELATANLT.1B", deviceCode: "06" });
  });
  it("nomor [nn] yang bergeser tidak mengubah kunci", () => {
    expect(parseDeviceRow("[25] HARWAT", "LINI A").doorKey).toBe(parseDeviceRow("[29] HARWAT", "LINI A").doorKey);
  });
});

describe("parseDevices", () => {
  it("membuang header dan baris kosong, melaporkan bentrok kunci", () => {
    const r = parseDevices([["DOOR", "LINE"], ["[01] A B", "X"], ["[02] AB", "Y"], ["", ""], ["FR-X (F001)", "X"]]);
    expect(r.devices).toHaveLength(2);
    expect(r.collisions).toHaveLength(1);
    expect(r.blank).toBe(1);
  });
});

describe("parseEmployees", () => {
  it("menormalkan NIK, melaporkan duplikat dan notasi ilmiah, mengabaikan baris kosong", () => {
    const r = parseEmployees([["NP", "Nama"], ["Q211", "A"], ["90211", "B"], [""], ["2.6E+8", "C"]]);
    expect(r.employees.map((e) => e.nik)).toEqual(["90211", "2.6E+8"]);
    expect(r.employees[0].npAsli).toBe("Q211");
    expect(r.report).toMatchObject({ blank: 1, duplicates: ["90211"], scientific: ["2.6E+8"] });
  });
});

describe("siteOfLine", () => {
  it("sama dengan aturan computeRecap", () => {
    expect(siteOfLine("JAKARTA")).toBe("JAKARTA");
    expect(siteOfLine("LINI A")).toBe("KARAWANG");
    expect(siteOfLine("BELUM DITENTUKAN")).toBe("BELUM_DITENTUKAN");
  });
});
