// Analisis impor massal karyawan (murni, tanpa I/O): baris file -> rencana dan laporan.
import { checkNp, employeeFieldsSchema, NP_REASON_LABEL, type EmployeeInput } from "./validation";

export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

const HEADERS: Record<string, keyof Omit<EmployeeInput, "nik" | "npAsli"> | "np"> = {
  np: "np",
  nama: "nama",
  jabatan: "jabatan",
  "kode unit": "kodeUnit",
  "unit kerja": "unitKerja",
  departemen: "departemen",
};

export class ImportFormatError extends Error {}

export type UnknownRow = { row: number; value: string; reason: string };

export type ImportReport = {
  totalRows: number;
  blank: number;
  toAdd: EmployeeInput[];
  existing: EmployeeInput[]; // NIK sudah ada di DB
  duplicates: { row: number; nik: string }[]; // NIK kembar di dalam file (baris pertama dipakai)
  unknown: UnknownRow[];
};

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

// rows[0] harus header. Kolom dikenali dari nama, bukan posisi. Nomor baris pada laporan = nomor baris di file.
export function analyzeEmployeeRows(rows: string[][], existingNiks: ReadonlySet<string>): ImportReport {
  if (rows.length === 0) throw new ImportFormatError("File kosong.");
  const colOf = new Map<string, number>();
  rows[0].forEach((h, i) => {
    const key = HEADERS[norm(h ?? "")];
    if (key && !colOf.has(key)) colOf.set(key, i);
  });
  if (!colOf.has("np"))
    throw new ImportFormatError(
      "Kolom NP tidak ditemukan di baris pertama. Header yang dikenali: NP, Nama, Jabatan, Kode Unit, Unit Kerja, Departemen.",
    );
  const body = rows.slice(1);
  if (body.length > MAX_IMPORT_ROWS)
    throw new ImportFormatError(`Terlalu banyak baris (maksimal ${MAX_IMPORT_ROWS.toLocaleString("id-ID")}).`);

  const cell = (row: string[], key: string) => {
    const i = colOf.get(key);
    return i === undefined ? undefined : (row[i] ?? "");
  };

  const report: ImportReport = { totalRows: body.length, blank: 0, toAdd: [], existing: [], duplicates: [], unknown: [] };
  const seen = new Set<string>();

  body.forEach((row, idx) => {
    const rowNo = idx + 2;
    if (row.every((c) => !(c ?? "").trim())) {
      report.blank++;
      return;
    }
    const np = checkNp(cell(row, "np"));
    if (!np.ok) {
      report.unknown.push({ row: rowNo, value: np.value, reason: NP_REASON_LABEL[np.reason] });
      return;
    }
    const f = employeeFieldsSchema.safeParse({
      nama: cell(row, "nama"),
      jabatan: cell(row, "jabatan"),
      kodeUnit: cell(row, "kodeUnit"),
      unitKerja: cell(row, "unitKerja"),
      departemen: cell(row, "departemen"),
    });
    if (!f.success) {
      report.unknown.push({ row: rowNo, value: np.npAsli, reason: f.error.issues[0]?.message ?? "Data tidak valid." });
      return;
    }
    if (seen.has(np.nik)) {
      report.duplicates.push({ row: rowNo, nik: np.nik });
      return;
    }
    seen.add(np.nik);
    const emp: EmployeeInput = { ...f.data, nik: np.nik, npAsli: np.npAsli };
    (existingNiks.has(np.nik) ? report.existing : report.toAdd).push(emp);
  });
  return report;
}
