// Parser murni untuk skrip migrasi (tanpa I/O): baris sheet -> baris tabel.
import { doorKey } from "../door-name";
import { normalizeNik } from "../nik-normalizer";

export type Site = "JAKARTA" | "KARAWANG" | "BELUM_DITENTUKAN";

export const UNDETERMINED_LINE = "BELUM DITENTUKAN";

// Sama dengan aturan di computeRecap: Line yang namanya mengandung JAKARTA = Jakarta, selainnya Karawang.
export function siteOfLine(lineName: string): Site {
  if (lineName === UNDETERMINED_LINE) return "BELUM_DITENTUKAN";
  return lineName.toUpperCase().includes("JAKARTA") ? "JAKARTA" : "KARAWANG";
}

export type ParsedDevice = {
  source: "FR" | "BIOSTAR";
  doorName: string;
  doorKey: string;
  deviceCode: string | null;
  lineName: string;
};

// FR: "FR-UGAM-PRODUKSI-3 (F010)" -> kunci "F010".
// Biostar: "[06] UTAS SELATAN LT.1 B" -> kunci doorKey("UTAS SELATAN LT.1 B"), nomor [nn] hanya disimpan sebagai device_code.
export function parseDeviceRow(doorName: string, lineName: string): ParsedDevice {
  const name = doorName.trim();
  const fr = name.match(/^FR-.*\((F\d{3})\)\s*$/i);
  if (fr) {
    const code = fr[1].toUpperCase();
    return { source: "FR", doorName: name, doorKey: code, deviceCode: code, lineName: lineName.trim() };
  }
  const bio = name.match(/^\[(\d+)\]\s*(.*)$/);
  const location = bio ? bio[2] : name;
  return {
    source: "BIOSTAR",
    doorName: name,
    doorKey: doorKey(location),
    deviceCode: bio ? bio[1] : null,
    lineName: lineName.trim(),
  };
}

export type ParsedEmployee = {
  nik: string;
  npAsli: string;
  nama: string | null;
  jabatan: string | null;
  kodeUnit: string | null;
  unitKerja: string | null;
  departemen: string | null;
};

const orNull = (v: string | undefined) => (v?.trim() ? v.trim() : null);

export type Report = { blank: number; duplicates: string[]; scientific: string[] };

export function parseEmployees(rows: string[][]): { employees: ParsedEmployee[]; report: Report } {
  const report: Report = { blank: 0, duplicates: [], scientific: [] };
  const seen = new Set<string>();
  const employees: ParsedEmployee[] = [];
  rows.forEach((row, i) => {
    const np = row[0]?.trim() ?? "";
    if (i === 0 && np.toLowerCase() === "np") return;
    if (!np) {
      report.blank++;
      return;
    }
    if (/^\d+(\.\d+)?E\+?\d+$/i.test(np)) report.scientific.push(np);
    const nik = normalizeNik(np);
    if (seen.has(nik)) {
      report.duplicates.push(nik);
      return;
    }
    seen.add(nik);
    employees.push({
      nik,
      npAsli: np,
      nama: orNull(row[1]),
      jabatan: orNull(row[2]),
      kodeUnit: orNull(row[3]),
      unitKerja: orNull(row[4]),
      departemen: orNull(row[5]),
    });
  });
  return { employees, report };
}

export function parseDevices(rows: string[][]): {
  devices: ParsedDevice[];
  collisions: string[];
  blank: number;
} {
  const devices: ParsedDevice[] = [];
  const seen = new Map<string, string>();
  const collisions: string[] = [];
  let blank = 0;
  rows.forEach((row, i) => {
    const door = row[0]?.trim();
    const line = row[1]?.trim();
    if (i === 0 && door?.toLowerCase() === "door") return;
    if (!door || !line) {
      blank++;
      return;
    }
    const d = parseDeviceRow(door, line);
    const k = `${d.source}:${d.doorKey}`;
    if (seen.has(k)) {
      collisions.push(`${door} (sama dengan ${seen.get(k)})`);
      return;
    }
    seen.set(k, door);
    devices.push(d);
  });
  return { devices, collisions, blank };
}

// Kunci pencarian device dari nama door di CSV. Aturannya sama dengan kunci yang disimpan saat migrasi:
// FR -> kode Fnnn di dalam kurung, Biostar -> nama lokasi tanpa [nn], dinormalisasi.
export function lookupKey(source: "FR" | "BIOSTAR", csvDoorName: string): string {
  if (source === "FR") {
    const m = csvDoorName.match(/\((F\d{3})\)\s*$/i);
    return m ? m[1].toUpperCase() : doorKey(csvDoorName);
  }
  return doorKey(csvDoorName.trim().replace(/^\[\d+\]\s*/, ""));
}
