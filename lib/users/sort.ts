// Pengurutan tabel user (murni). Stabil, nilai kosong di akhir.
import {
  compareText,
  nextSort as nextSortGeneric,
  sortRows,
  type Comparators,
  type Sort as GenericSort,
} from "../table-sort";

export type SortKey = "email" | "name" | "role" | "status" | "createdBy" | "createdAt" | "lastLoginAt";
export type Sort = GenericSort<SortKey>;

type Row = {
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  createdByName: string | null;
  createdAt: Date | string;
  lastLoginAt: Date | string | null;
};

const ms = (d: Date | string | null) => (d === null ? null : new Date(d).getTime());
// Tanggal kosong (belum pernah login) selalu di akhir, apa pun arahnya.
function compareDate(a: Date | string | null, b: Date | string | null, dir: number): number {
  const x = ms(a), y = ms(b);
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
  return (x - y) * dir;
}

const comparators: Comparators<Row, SortKey> = {
  email: (a, b, dir) => compareText(a.email, b.email, dir),
  name: (a, b, dir) => compareText(a.name, b.name, dir),
  role: (a, b, dir) => compareText(a.role, b.role, dir),
  status: (a, b, dir) => (Number(b.isActive) - Number(a.isActive)) * dir, // asc: aktif dulu
  createdBy: (a, b, dir) => compareText(a.createdByName, b.createdByName, dir),
  createdAt: (a, b, dir) => compareDate(a.createdAt, b.createdAt, dir),
  lastLoginAt: (a, b, dir) => compareDate(a.lastLoginAt, b.lastLoginAt, dir),
};

export function sortUsers<T extends Row>(rows: readonly T[], sort: Sort): T[] {
  return sortRows(rows, sort, comparators as Comparators<T, SortKey>);
}
export const nextSort = (current: Sort, key: SortKey): Sort => nextSortGeneric(current, key);
