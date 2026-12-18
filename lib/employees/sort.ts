// Pengurutan tabel karyawan (murni, tanpa I/O). Stabil: nilai sama mempertahankan urutan awal.
import {
  compareText,
  nextSort as nextSortGeneric,
  sortRows,
  type Comparators,
  type Sort as GenericSort,
  type SortDir,
} from "../table-sort";

export type SortKey = "nik" | "nama" | "jabatan" | "unitKerja" | "status";
export type { SortDir };
export type Sort = GenericSort<SortKey>;

type Row = {
  nik: string;
  nama: string | null;
  jabatan: string | null;
  unitKerja: string | null;
  isActive: boolean;
};

// NIK berupa angka: bandingkan secara numerik (panjang dulu), bukan sebagai teks.
function compareNik(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

const comparators: Comparators<Row, SortKey> = {
  nik: (a, b, dir) => compareNik(a.nik, b.nik) * dir,
  nama: (a, b, dir) => compareText(a.nama, b.nama, dir),
  jabatan: (a, b, dir) => compareText(a.jabatan, b.jabatan, dir),
  unitKerja: (a, b, dir) => compareText(a.unitKerja, b.unitKerja, dir),
  status: (a, b, dir) => (Number(b.isActive) - Number(a.isActive)) * dir, // asc: aktif dulu
};

export function sortEmployees<T extends Row>(rows: readonly T[], sort: Sort): T[] {
  return sortRows(rows, sort, comparators as Comparators<T, SortKey>);
}

export const nextSort = (current: Sort, key: SortKey): Sort => nextSortGeneric(current, key);
