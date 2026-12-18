// Pengurutan tabel history (murni, tanpa I/O).
import {
  compareNumber,
  compareText,
  nextSort as nextSortGeneric,
  sortRows,
  type Comparators,
  type Sort as GenericSort,
} from "../table-sort";

export type SortKey = "dataDate" | "range" | "total" | "security" | "creator" | "createdAt";
export type Sort = GenericSort<SortKey>;

export type HistoryRow = {
  dataDateFrom: string;
  startTime: string;
  endTime: string;
  totalHadir: number;
  totalSecurity: number;
  creatorName: string | null;
  createdAt: string; // ISO
};

const comparators: Comparators<HistoryRow, SortKey> = {
  dataDate: (a, b, dir) => compareText(a.dataDateFrom, b.dataDateFrom, dir),
  range: (a, b, dir) => compareText(`${a.startTime}-${a.endTime}`, `${b.startTime}-${b.endTime}`, dir),
  total: (a, b, dir) => compareNumber(a.totalHadir, b.totalHadir, dir),
  security: (a, b, dir) => compareNumber(a.totalSecurity, b.totalSecurity, dir),
  creator: (a, b, dir) => compareText(a.creatorName, b.creatorName, dir),
  createdAt: (a, b, dir) => compareText(a.createdAt, b.createdAt, dir),
};

export function sortHistory<T extends HistoryRow>(rows: readonly T[], sort: Sort): T[] {
  return sortRows(rows, sort, comparators as Comparators<T, SortKey>);
}

export const nextSort = (current: Sort, key: SortKey): Sort => nextSortGeneric(current, key);

export function formatDataDate(from: string, to: string): string {
  const f = (s: string) => s.split("-").reverse().join("/");
  return from === to ? f(from) : `${f(from)} – ${f(to)}`;
}
