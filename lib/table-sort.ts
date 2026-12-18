// Pengurutan tabel yang dipakai bersama (murni, tanpa I/O). Stabil: nilai sama mempertahankan urutan awal.
export type SortDir = "asc" | "desc";
export type Sort<K extends string = string> = { key: K; dir: SortDir } | null;

const collator = new Intl.Collator("id", { sensitivity: "base", numeric: true });

// Nilai kosong selalu di akhir, apa pun arahnya.
export function compareText(a: string | null | undefined, b: string | null | undefined, dir: number): number {
  const ea = !a?.trim();
  const eb = !b?.trim();
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
  return collator.compare(a!, b!) * dir;
}

export function compareNumber(a: number, b: number, dir: number): number {
  return (a - b) * dir;
}

export type Comparators<T, K extends string> = Record<K, (a: T, b: T, dir: number) => number>;

export function sortRows<T, K extends string>(
  rows: readonly T[],
  sort: Sort<K>,
  comparators: Comparators<T, K>,
): T[] {
  if (!sort) return [...rows];
  const dir = sort.dir === "asc" ? 1 : -1;
  const idx = new Map(rows.map((r, i) => [r, i]));
  const cmp = comparators[sort.key];
  return [...rows].sort((a, b) => cmp(a, b, dir) || idx.get(a)! - idx.get(b)!);
}

// Klik berulang pada kolom yang sama: naik, turun, lalu kembali ke urutan awal.
export function nextSort<K extends string>(current: Sort<K>, key: K): Sort<K> {
  if (current?.key !== key) return { key, dir: "asc" };
  return current.dir === "asc" ? { key, dir: "desc" } : null;
}
