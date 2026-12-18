// Pengurutan tabel karyawan (murni, tanpa I/O). Stabil: nilai sama mempertahankan urutan awal.
export type SortKey = "nik" | "nama" | "jabatan" | "unitKerja" | "status";
export type SortDir = "asc" | "desc";
export type Sort = { key: SortKey; dir: SortDir } | null;

type Row = {
  nik: string;
  nama: string | null;
  jabatan: string | null;
  unitKerja: string | null;
  isActive: boolean;
};

const collator = new Intl.Collator("id", { sensitivity: "base", numeric: true });

// NIK berupa angka: bandingkan secara numerik (panjang dulu), bukan sebagai teks.
function compareNik(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

// Nilai kosong selalu di akhir, apa pun arahnya.
function compareText(a: string | null, b: string | null, dir: number): number {
  const ea = !a?.trim();
  const eb = !b?.trim();
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
  return collator.compare(a!, b!) * dir;
}

export function sortEmployees<T extends Row>(rows: readonly T[], sort: Sort): T[] {
  if (!sort) return [...rows];
  const dir = sort.dir === "asc" ? 1 : -1;
  const idx = new Map(rows.map((r, i) => [r, i]));
  return [...rows].sort((a, b) => {
    let c: number;
    switch (sort.key) {
      case "nik":
        c = compareNik(a.nik, b.nik) * dir;
        break;
      case "status": // asc: aktif dulu
        c = (Number(b.isActive) - Number(a.isActive)) * dir;
        break;
      default:
        c = compareText(a[sort.key], b[sort.key], dir);
    }
    return c || idx.get(a)! - idx.get(b)!;
  });
}

// Klik berulang pada kolom yang sama: naik, turun, lalu kembali ke urutan awal.
export function nextSort(current: Sort, key: SortKey): Sort {
  if (current?.key !== key) return { key, dir: "asc" };
  return current.dir === "asc" ? { key, dir: "desc" } : null;
}
